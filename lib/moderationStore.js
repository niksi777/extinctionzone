const { randomUUID } = require('crypto');
const { getStore, updateStore } = require('./persistence');
const { getSteamId, getDiscordId } = require('./accountStore');

function normalizeIp(ip) {
    if (!ip) return '';
    const s = String(ip).trim();
    if (s.startsWith('::ffff:')) return s.slice(7);
    return s;
}

function userKeys(user) {
    if (!user) return [];
    const keys = new Set();
    if (user.id) keys.add(String(user.id));
    const steam = getSteamId(user);
    const discord = getDiscordId(user);
    if (steam) keys.add(`steam:${steam}`);
    if (discord) keys.add(`discord:${discord}`);
    return [...keys];
}

function isExpired(entry) {
    if (!entry?.until) return false;
    return new Date(entry.until).getTime() < Date.now();
}

function activeEntries(list) {
    return list.filter((e) => !isExpired(e));
}

function findBanForUser(user) {
    const keys = userKeys(user);
    const bans = activeEntries(getStore().moderation.userBans);
    return bans.find((b) => keys.some((k) => b.keys?.includes(k))) || null;
}

function findMuteForUser(user) {
    const keys = userKeys(user);
    const mutes = activeEntries(getStore().moderation.userMutes);
    return mutes.find((m) => keys.some((k) => m.keys?.includes(k))) || null;
}

function isIpBanned(ip) {
    const normalized = normalizeIp(ip);
    const bans = activeEntries(getStore().moderation.ipBans);
    return bans.find((b) => b.ip === normalized) || null;
}

function isUserBanned(user) {
    return Boolean(findBanForUser(user));
}

function isUserMuted(user) {
    return Boolean(findMuteForUser(user));
}

function getChatBlock(user) {
    const ban = findBanForUser(user);
    if (ban) {
        return { allowed: false, code: 'BANNED', message: ban.reason || 'You are banned from Badlands.' };
    }
    const mute = findMuteForUser(user);
    if (mute) {
        const until = mute.until ? ` until ${new Date(mute.until).toLocaleString()}` : '';
        return { allowed: false, code: 'MUTED', message: `You are muted${until}.` };
    }
    return { allowed: true };
}

function banUser(user, { reason, until, adminSteamId, adminName }) {
    const keys = userKeys(user);
    if (!keys.length) return { ok: false, message: 'User has no linkable id.' };

    const entry = {
        id: randomUUID(),
        keys,
        username: user.username || user.displayName || 'Unknown',
        reason: String(reason || 'Banned by admin').slice(0, 500),
        until: until || null,
        createdAt: new Date().toISOString(),
        by: adminSteamId,
        byName: adminName
    };

    updateStore((store) => {
        store.moderation.userBans = [
            entry,
            ...store.moderation.userBans.filter((b) => !keys.some((k) => b.keys?.includes(k)))
        ];
        store.moderation.userMutes = store.moderation.userMutes.filter(
            (m) => !keys.some((k) => m.keys?.includes(k))
        );
    });
    return { ok: true, entry };
}

function unbanUser(user) {
    const keys = userKeys(user);
    let removed = false;
    updateStore((store) => {
        const before = store.moderation.userBans.length;
        store.moderation.userBans = store.moderation.userBans.filter(
            (b) => !keys.some((k) => b.keys?.includes(k))
        );
        removed = store.moderation.userBans.length < before;
    });
    return { ok: removed };
}

function muteUser(user, { reason, until, adminSteamId, adminName }) {
    const keys = userKeys(user);
    if (!keys.length) return { ok: false, message: 'User has no linkable id.' };

    const entry = {
        id: randomUUID(),
        keys,
        username: user.username || user.displayName || 'Unknown',
        reason: String(reason || 'Muted by admin').slice(0, 500),
        until: until || null,
        createdAt: new Date().toISOString(),
        by: adminSteamId,
        byName: adminName
    };

    updateStore((store) => {
        store.moderation.userMutes = [
            entry,
            ...store.moderation.userMutes.filter((m) => !keys.some((k) => m.keys?.includes(k)))
        ];
    });
    return { ok: true, entry };
}

function unmuteUser(user) {
    const keys = userKeys(user);
    let removed = false;
    updateStore((store) => {
        const before = store.moderation.userMutes.length;
        store.moderation.userMutes = store.moderation.userMutes.filter(
            (m) => !keys.some((k) => m.keys?.includes(k))
        );
        removed = store.moderation.userMutes.length < before;
    });
    return { ok: removed };
}

function banIp(ip, { reason, until, adminSteamId, adminName }) {
    const normalized = normalizeIp(ip);
    if (!normalized) return { ok: false, message: 'Invalid IP.' };

    const entry = {
        id: randomUUID(),
        ip: normalized,
        reason: String(reason || 'IP banned').slice(0, 500),
        until: until || null,
        createdAt: new Date().toISOString(),
        by: adminSteamId,
        byName: adminName
    };

    updateStore((store) => {
        store.moderation.ipBans = [
            entry,
            ...store.moderation.ipBans.filter((b) => b.ip !== normalized)
        ];
    });
    return { ok: true, entry };
}

function unbanIp(ip) {
    const normalized = normalizeIp(ip);
    let removed = false;
    updateStore((store) => {
        const before = store.moderation.ipBans.length;
        store.moderation.ipBans = store.moderation.ipBans.filter((b) => b.ip !== normalized);
        removed = store.moderation.ipBans.length < before;
    });
    return { ok: removed };
}

function getModerationSnapshot() {
    const store = getStore();
    return {
        userBans: activeEntries(store.moderation.userBans),
        userMutes: activeEntries(store.moderation.userMutes),
        ipBans: activeEntries(store.moderation.ipBans)
    };
}

function enrichUserWithModeration(user) {
    return {
        ...user,
        banned: isUserBanned(user),
        muted: isUserMuted(user),
        ban: findBanForUser(user),
        mute: findMuteForUser(user)
    };
}

module.exports = {
    normalizeIp,
    isIpBanned,
    isUserBanned,
    isUserMuted,
    getChatBlock,
    banUser,
    unbanUser,
    muteUser,
    unmuteUser,
    banIp,
    unbanIp,
    getModerationSnapshot,
    enrichUserWithModeration,
    findBanForUser,
    findMuteForUser
};
