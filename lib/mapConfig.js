/**
 * World coordinates → map overlay (0–100%).
 * Tune per map in .env when your plugin reports raw UE coords.
 */
function num(name, fallback) {
    const v = parseFloat(process.env[name]);
    return Number.isFinite(v) ? v : fallback;
}

const bounds = {
    minX: num('MAP_WORLD_MIN_X', -400000),
    maxX: num('MAP_WORLD_MAX_X', 400000),
    minY: num('MAP_WORLD_MIN_Y', -400000),
    maxY: num('MAP_WORLD_MAX_Y', 400000)
};

function worldToPercent(x, y) {
    const px = Math.max(0, Math.min(100, ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * 100));
    const py = Math.max(0, Math.min(100, (1 - (y - bounds.minY) / (bounds.maxY - bounds.minY)) * 100));
    return { x: Math.round(px * 10) / 10, y: Math.round(py * 10) / 10 };
}

function getMapMeta() {
    return {
        mapName: process.env.SERVER_MAP_NAME || 'Gateway',
        serverName: process.env.SERVER_NAME || 'BADLANDS',
        imageUrl: process.env.SERVER_MAP_IMAGE_URL || null,
        bounds,
        staleAfterMs: parseInt(process.env.MAP_STALE_MS || '45000', 10)
    };
}

module.exports = { worldToPercent, getMapMeta, bounds };
