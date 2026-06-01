const { normalizeUser } = require('./auth');
const { getStore, updateStore } = require('./persistence');

const usersById = new Map();
const steamIndex = new Map();
const discordIndex = new Map();

function hydrateFromDisk() {
    const store = getStore();
    for (const [id, user] of Object.entries(store.users || {})) {
        usersById.set(id, user);
        if (user.steamId) steamIndex.set(String(user.steamId), id);
        if (user.discordId) discordIndex.set(String(user.discordId), id);
    }
}

function persistUser(user) {
    updateStore((store) => {
        store.users[user.id] = {
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            provider: user.provider,
            steamId: user.steamId || null,
            discordId: user.discordId || null,
            lastSeenAt: new Date().toISOString()
        };
    });
}

function getSteamId(user) {
    if (!user) return null;
    if (user.steamId) return String(user.steamId);
    if (user.provider === 'steam') return String(user.id);
    return null;
}

function getDiscordId(user) {
    if (!user) return null;
    if (user.discordId) return String(user.discordId);
    if (user.provider === 'discord') return String(user.id);
    return null;
}

function saveUser(profile) {
    const normalized = normalizeUser(profile);
    const steamId = profile.steamId || (profile.provider === 'steam' ? profile.id : null);
    const discordId = profile.discordId || (profile.provider === 'discord' ? profile.id : null);

    let existing = null;
    if (steamId && steamIndex.has(String(steamId))) {
        existing = usersById.get(steamIndex.get(String(steamId)));
    }
    if (!existing && discordId && discordIndex.has(String(discordId))) {
        existing = usersById.get(discordIndex.get(String(discordId)));
    }

    const id = existing?.id || normalized.id;
    const merged = {
        ...(existing || {}),
        ...profile,
        ...normalized,
        id,
        steamId: steamId ? String(steamId) : existing?.steamId || null,
        discordId: discordId ? String(discordId) : existing?.discordId || null,
        provider: profile.provider || existing?.provider || normalized.provider
    };

    usersById.set(id, merged);
    if (merged.steamId) steamIndex.set(String(merged.steamId), id);
    if (merged.discordId) discordIndex.set(String(merged.discordId), id);

    persistUser(merged);
    return merged;
}

function linkSteamToSessionUser(sessionUser, steamProfile) {
    const steamId = String(steamProfile.id);
    const merged = saveUser({
        ...sessionUser,
        id: sessionUser.id,
        steamId,
        displayName: steamProfile.displayName || sessionUser.displayName,
        photos: steamProfile.photos || sessionUser.photos,
        provider: sessionUser.provider
    });
    return merged;
}

function getUserById(id) {
    return usersById.get(id) || null;
}

function getUserBySteamId(steamId) {
    const id = steamIndex.get(String(steamId));
    return id ? usersById.get(id) : null;
}

function listAllUsers() {
    return [...usersById.values()].map((u) => normalizeUser(u) || u);
}

hydrateFromDisk();

module.exports = {
    saveUser,
    getUserById,
    getUserBySteamId,
    getSteamId,
    getDiscordId,
    linkSteamToSessionUser,
    listAllUsers,
    hydrateFromDisk
};
