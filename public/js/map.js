/* global io */

let mapSocket = null;
let mapState = null;
let currentUser = null;
let selectedBodyId = null;

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text ?? '';
    return div.innerHTML;
}

function showMapToast(message, isError) {
    const el = document.getElementById('map-toast');
    if (!el) return;
    el.textContent = message;
    el.className = `font-label-mono text-[11px] px-3 py-2 sharp-border ${isError ? 'bg-accent-blood/30 text-red-200' : 'bg-surface-elevated text-accent-burnt'}`;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 4500);
}

function updateMapStatus() {
    const status = document.getElementById('map-track-status');
    const actions = document.getElementById('map-actions-panel');
    if (!status) return;

    if (!currentUser) {
        status.innerHTML = 'Connect <a href="/api/auth/steam" class="text-accent-burnt underline">Steam</a> to track yourself on the map.';
        actions?.classList.add('hidden');
        return;
    }

    if (!currentUser.steamLinked) {
        status.innerHTML = 'Link <a href="/api/auth/steam" class="text-accent-burnt underline">Steam</a> to enable live tracking.';
        actions?.classList.add('hidden');
        return;
    }

    actions?.classList.remove('hidden');

    if (!mapState?.telemetryLive) {
        status.textContent = 'Waiting for server telemetry — join Badlands in-game after your plugin is connected.';
        return;
    }

    if (currentUser.inGame) {
        status.innerHTML = `<span class="text-green-500">■</span> In-game as <strong class="text-on-surface">${escapeHtml(currentUser.username)}</strong> — your marker is highlighted.`;
    } else {
        status.textContent = 'Steam linked. Join the Badlands server to appear on the map.';
    }
}

async function refreshMapUser() {
    try {
        const res = await fetch('/api/user');
        if (res.ok) {
            currentUser = await res.json();
            if (currentUser.steamLinked) {
                const meRes = await fetch('/api/map/me');
                if (meRes.ok) {
                    const me = await meRes.json();
                    currentUser.inGame = me.inGame;
                }
            }
        } else {
            currentUser = null;
        }
    } catch {
        currentUser = null;
    }
    updateMapStatus();
}

function renderMarkers() {
    const layer = document.getElementById('map-markers');
    if (!layer || !mapState) return;

    const mySteam = currentUser?.steamId;
    let html = '';

    for (const p of mapState.players || []) {
        const isSelf = mySteam && p.steamId === mySteam;
        html += `
            <button type="button"
                class="map-marker map-marker-player ${isSelf ? 'map-marker-self' : ''}"
                style="left:${p.x}%;top:${p.y}%"
                title="${escapeHtml(p.name)} · ${escapeHtml(p.species)}${p.isPrime ? ' · PRIME' : ''}"
                ${isSelf ? 'aria-label="You are here"' : ''}>
                <span class="map-marker-dot"></span>
                ${isSelf ? '<span class="map-marker-label">YOU</span>' : ''}
            </button>`;
    }

    for (const b of mapState.bodyDrops || []) {
        const selected = selectedBodyId === b.id;
        html += `
            <button type="button"
                class="map-marker map-marker-body ${selected ? 'ring-2 ring-accent-blood' : ''}"
                style="left:${b.x}%;top:${b.y}%"
                data-body-id="${escapeHtml(b.id)}"
                title="Body: ${escapeHtml(b.species)} — click to select">
                <span class="material-symbols-outlined text-[14px]">skull</span>
            </button>`;
    }

    for (const d of mapState.parkedDinos || []) {
        html += `
            <div class="map-marker map-marker-parked"
                style="left:${d.x}%;top:${d.y}%"
                title="Parked ${escapeHtml(d.species)}">
                <span class="material-symbols-outlined text-[14px]">local_parking</span>
            </div>`;
    }

    layer.innerHTML = html;

    layer.querySelectorAll('[data-body-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectedBodyId = btn.dataset.bodyId;
            document.getElementById('slay-body-id').value = selectedBodyId;
            renderMarkers();
            showMapToast(`Body selected: ${selectedBodyId}`);
        });
    });
}

async function mapAction(path, body) {
    const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {})
    });
    return res.json();
}

function connectMapSocket() {
    if (typeof io === 'undefined') return;
    if (mapSocket?.connected) mapSocket.disconnect();

    mapSocket = io({ withCredentials: true });
    mapSocket.on('connect', () => mapSocket.emit('map:subscribe'));
    mapSocket.on('map:state', (state) => {
        mapState = state;
        const img = document.getElementById('server-map-img');
        const placeholder = document.getElementById('server-map-placeholder');
        if (state.meta?.imageUrl && img) {
            img.src = state.meta.imageUrl;
            img.classList.remove('hidden');
            placeholder?.classList.add('hidden');
        }
        const title = document.getElementById('server-map-title');
        if (title && state.meta) {
            title.textContent = `${state.meta.serverName} · ${state.meta.mapName}`;
        }
        renderMarkers();
        refreshMapUser();
    });
}

function initMapActions() {
    document.getElementById('btn-park-dino')?.addEventListener('click', async () => {
        const data = await mapAction('/api/map/actions/park');
        showMapToast(data.message || (data.ok ? 'Park requested.' : 'Failed'), !data.ok);
        if (data.ok) refreshMapUser();
    });

    document.getElementById('btn-slay-body')?.addEventListener('click', async () => {
        const bodyId = document.getElementById('slay-body-id')?.value || selectedBodyId;
        if (!bodyId) {
            showMapToast('Select a body on the map first.', true);
            return;
        }
        const data = await mapAction('/api/map/actions/slay-body', { bodyId });
        showMapToast(data.message || (data.ok ? 'Slay requested.' : 'Failed'), !data.ok);
        if (data.ok) selectedBodyId = null;
    });

    document.getElementById('btn-prime-request')?.addEventListener('click', async () => {
        const data = await mapAction('/api/map/actions/prime');
        showMapToast(data.message || (data.ok ? 'Prime request submitted.' : 'Failed'), !data.ok);
        refreshMapUser();
    });

    document.getElementById('btn-center-self')?.addEventListener('click', () => {
        const self = document.querySelector('.map-marker-self');
        if (self) {
            self.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
            showMapToast('Centered on your dinosaur.');
        } else {
            showMapToast('You are not on the map yet — join the server.', true);
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initMapActions();
    refreshMapUser();
    connectMapSocket();
    setInterval(refreshMapUser, 8000);

    window.addEventListener('badlands:user', (e) => {
        currentUser = e.detail;
        updateMapStatus();
        renderAdminPrimeQueue();
    });
});
