function requireGameApiKey(req, res, next) {
    const key = process.env.GAME_API_KEY;
    if (!key) {
        return res.status(503).json({ error: 'GAME_API_KEY not configured on portal.' });
    }
    const header = req.headers.authorization;
    const provided = header?.startsWith('Bearer ')
        ? header.slice(7)
        : req.headers['x-game-api-key'];
    if (provided !== key) {
        return res.status(401).json({ error: 'Invalid game API key.' });
    }
    next();
}

module.exports = { requireGameApiKey };
