const { randomUUID } = require('crypto');
const { worldToPercent, getMapMeta } = require('./mapConfig');

const livePlayers = new Map();
const bodyDrops = new Map();
const parkedDinos = new Map();
const primeQueue = new Map();
const commandQueue = [];

let lastTelemetryAt = null;
let mapIo = null;

const { isAdmin } = require('./adminAuth');

function isStale(entry) {
    const staleMs = parseInt(process.env.MAP_STALE_MS || '45000', 10);
    return Date.now() - new Date(entry.lastSeen).getTime() > staleMs;
}

function setMapIo(io) {
    mapIo = io;
}

function broadcastMapState() {
    if (!mapIo) return;
    const payload = buildPublicMapState();
    mapIo.to('map:live').emit('map:state', payload);
}

function buildPublicMapState() {
    const meta = getMapMeta();
    const players = [];
    for (const p of livePlayers.values()) {
        if (isStale(p)) continue;
        const pos = worldToPercent(p.x, p.y);
        players.push({
            steamId: p.steamId,
            name: p.name,
            species: p.species,
            growth: p.growth,
            health: p.health,
            isPrime: !!p.isPrime,
            primePending: !!p.primePending,
            parked: !!p.parked,
            x: pos.x,
            y: pos.y
        });
    }

    const bodies = [];
    for (const b of bodyDrops.values()) {
        if (b.slain) continue;
        const pos = worldToPercent(b.x, b.y);
        bodies.push({
            id: b.id,
            species: b.species,
            x: pos.x,
            y: pos.y
        });
    }

    const parked = [];
    for (const d of parkedDinos.values()) {
        const pos = worldToPercent(d.x, d.y);
        parked.push({
            id: d.id,
            steamId: d.steamId,
            species: d.species,
            growth: d.growth,
            x: pos.x,
            y: pos.y,
            parkedAt: d.parkedAt
        });
    }

    return {
        meta,
        lastTelemetryAt,
        telemetryLive: lastTelemetryAt && Date.now() - new Date(lastTelemetryAt).getTime() < 60000,
        players,
        bodyDrops: bodies,
        parkedDinos: parked
    };
}

function getPlayerState(steamId) {
    const p = livePlayers.get(String(steamId));
    if (!p || isStale(p)) {
        return { inGame: false, steamId: String(steamId) };
    }
    const pos = worldToPercent(p.x, p.y);
    return {
        inGame: true,
        steamId: String(steamId),
        name: p.name,
        species: p.species,
        growth: p.growth,
        health: p.health,
        isPrime: !!p.isPrime,
        primePending: !!p.primePending,
        parked: !!p.parked,
        x: pos.x,
        y: pos.y,
        world: { x: p.x, y: p.y, z: p.z }
    };
}

function ingestTelemetry(payload) {
    lastTelemetryAt = new Date().toISOString();

    if (Array.isArray(payload.players)) {
        const seen = new Set();
        for (const raw of payload.players) {
            if (!raw.steamId) continue;
            const steamId = String(raw.steamId);
            seen.add(steamId);
            livePlayers.set(steamId, {
                steamId,
                name: raw.name || 'Survivor',
                species: raw.species || 'Unknown',
                growth: raw.growth ?? 0,
                health: raw.health ?? 100,
                x: raw.x ?? 0,
                y: raw.y ?? 0,
                z: raw.z ?? 0,
                isPrime: !!raw.isPrime,
                primePending: !!raw.primePending,
                parked: !!raw.parked,
                lastSeen: new Date().toISOString()
            });
        }
        for (const id of livePlayers.keys()) {
            if (!seen.has(id)) {
                const p = livePlayers.get(id);
                if (p && isStale(p)) livePlayers.delete(id);
            }
        }
    }

    if (Array.isArray(payload.bodyDrops)) {
        bodyDrops.clear();
        for (const raw of payload.bodyDrops) {
            if (!raw.id) continue;
            bodyDrops.set(String(raw.id), {
                id: String(raw.id),
                species: raw.species || 'Carcass',
                x: raw.x ?? 0,
                y: raw.y ?? 0,
                slain: !!raw.slain
            });
        }
    }

    if (Array.isArray(payload.parkedDinos)) {
        parkedDinos.clear();
        for (const raw of payload.parkedDinos) {
            const id = raw.id || `park-${raw.steamId}`;
            parkedDinos.set(String(id), {
                id: String(id),
                steamId: String(raw.steamId),
                species: raw.species || 'Unknown',
                growth: raw.growth ?? 0,
                x: raw.x ?? 0,
                y: raw.y ?? 0,
                parkedAt: raw.parkedAt || new Date().toISOString()
            });
        }
    }

    if (Array.isArray(payload.primeUpdates)) {
        for (const u of payload.primeUpdates) {
            const q = primeQueue.get(u.requestId);
            if (q) {
                q.status = u.status || q.status;
                q.resolvedAt = new Date().toISOString();
            }
            const p = livePlayers.get(String(u.steamId));
            if (p) {
                p.isPrime = u.status === 'approved';
                p.primePending = u.status === 'pending';
            }
        }
    }

    broadcastMapState();
    return { ok: true, players: livePlayers.size, bodies: bodyDrops.size };
}

function enqueueCommand(steamId, type, payload = {}) {
    const cmd = {
        id: randomUUID(),
        steamId: String(steamId),
        type,
        payload,
        status: 'pending',
        createdAt: new Date().toISOString()
    };
    commandQueue.push(cmd);
    return cmd;
}

function pullCommands(limit = 50) {
    const pending = commandQueue.filter((c) => c.status === 'pending').slice(0, limit);
    return pending;
}

function ackCommand(commandId, result = {}) {
    const cmd = commandQueue.find((c) => c.id === commandId);
    if (!cmd) return null;
    cmd.status = result.ok === false ? 'failed' : 'acked';
    cmd.ackedAt = new Date().toISOString();
    cmd.result = result;
    return cmd;
}

function requestPark(steamId) {
    const state = getPlayerState(steamId);
    if (!state.inGame) {
        return { ok: false, code: 'NOT_IN_GAME', message: 'Join the Badlands server to park your dinosaur.' };
    }
    if (state.parked) {
        return { ok: false, code: 'ALREADY_PARKED', message: 'Your dinosaur is already parked.' };
    }
    const cmd = enqueueCommand(steamId, 'park_dino', {
        species: state.species,
        world: state.world
    });
    return { ok: true, commandId: cmd.id, message: 'Park request sent to server.' };
}

function requestSlayBody(steamId, bodyId) {
    const body = bodyDrops.get(String(bodyId));
    if (!body || body.slain) {
        return { ok: false, code: 'BODY_NOT_FOUND', message: 'Body drop not found.' };
    }
    const state = getPlayerState(steamId);
    if (!state.inGame) {
        return { ok: false, code: 'NOT_IN_GAME', message: 'You must be in-game to slay a body drop.' };
    }
    const cmd = enqueueCommand(steamId, 'slay_body', { bodyId: body.id });
    return { ok: true, commandId: cmd.id, message: 'Slay request sent to server.' };
}

function requestPrime(steamId, username) {
    const state = getPlayerState(steamId);
    if (!state.inGame) {
        return { ok: false, code: 'NOT_IN_GAME', message: 'Join the server to request prime status.' };
    }
    if (state.isPrime) {
        return { ok: false, code: 'ALREADY_PRIME', message: 'You already have prime status.' };
    }
    for (const q of primeQueue.values()) {
        if (q.steamId === String(steamId) && q.status === 'pending') {
            return { ok: false, code: 'ALREADY_PENDING', message: 'Prime approval already pending.' };
        }
    }

    const requestId = randomUUID();
    const entry = {
        requestId,
        steamId: String(steamId),
        username: username || state.name,
        species: state.species,
        status: 'pending',
        requestedAt: new Date().toISOString()
    };
    primeQueue.set(requestId, entry);

    const p = livePlayers.get(String(steamId));
    if (p) p.primePending = true;

    enqueueCommand(steamId, 'prime_request', { requestId });
    broadcastMapState();

    return { ok: true, requestId, message: 'Prime status submitted for approval.' };
}

function approvePrime(requestId, adminSteamId) {
    const entry = primeQueue.get(requestId);
    if (!entry || entry.status !== 'pending') {
        return { ok: false, message: 'Request not found or already resolved.' };
    }
    entry.status = 'approved';
    entry.resolvedAt = new Date().toISOString();
    entry.resolvedBy = adminSteamId;

    const p = livePlayers.get(entry.steamId);
    if (p) {
        p.isPrime = true;
        p.primePending = false;
    }

    enqueueCommand(entry.steamId, 'prime_approved', { requestId });
    broadcastMapState();
    return { ok: true, entry };
}

function denyPrime(requestId, adminSteamId) {
    const entry = primeQueue.get(requestId);
    if (!entry || entry.status !== 'pending') {
        return { ok: false, message: 'Request not found or already resolved.' };
    }
    entry.status = 'denied';
    entry.resolvedAt = new Date().toISOString();
    entry.resolvedBy = adminSteamId;

    const p = livePlayers.get(entry.steamId);
    if (p) p.primePending = false;

    enqueueCommand(entry.steamId, 'prime_denied', { requestId });
    broadcastMapState();
    return { ok: true, entry };
}

function listPrimeQueue() {
    return [...primeQueue.values()]
        .filter((q) => q.status === 'pending')
        .sort((a, b) => new Date(a.requestedAt) - new Date(b.requestedAt));
}

/** Dev-only: simulate player movement for connected Steam users */
function injectDemoPlayer(steamId, name) {
    const t = Date.now() / 8000;
    const x = Math.sin(t) * 200000;
    const y = Math.cos(t) * 200000;
    livePlayers.set(String(steamId), {
        steamId: String(steamId),
        name: name || 'Demo Hunter',
        species: 'Utahraptor',
        growth: 0.85,
        health: 92,
        x,
        y,
        z: 0,
        isPrime: false,
        primePending: false,
        parked: false,
        lastSeen: new Date().toISOString()
    });
    lastTelemetryAt = new Date().toISOString();
    broadcastMapState();
}

function setupMapSockets(io) {
    setMapIo(io);
    io.on('connection', (socket) => {
        socket.on('map:subscribe', () => {
            socket.join('map:live');
            socket.emit('map:state', buildPublicMapState());
        });
    });
}

module.exports = {
    setupMapSockets,
    ingestTelemetry,
    buildPublicMapState,
    getPlayerState,
    requestPark,
    requestSlayBody,
    requestPrime,
    approvePrime,
    denyPrime,
    listPrimeQueue,
    pullCommands,
    ackCommand,
    isAdmin,
    injectDemoPlayer,
    getMapMeta
};
