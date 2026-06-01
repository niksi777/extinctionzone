const ADMIN_STEAM_IDS = (process.env.ADMIN_STEAM_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

function isAdmin(steamId) {
    return Boolean(steamId && ADMIN_STEAM_IDS.includes(String(steamId)));
}

module.exports = { isAdmin, ADMIN_STEAM_IDS };
