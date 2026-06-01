const { isIpBanned, findBanForUser } = require('../lib/moderationStore');

function isAdminArea(path) {
    return path.startsWith('/admin') || path.startsWith('/api/admin');
}

function accessControl(req, res, next) {
    if (req.path.startsWith('/api/game/') || isAdminArea(req.path)) {
        return next();
    }

    const ipBan = isIpBanned(req.ip);
    if (ipBan) {
        if (req.path.startsWith('/api/')) {
            return res.status(403).json({
                error: 'ip_banned',
                message: ipBan.reason || 'Your IP is banned from Badlands.'
            });
        }
        return res.status(403).send('Your IP is banned from Badlands.');
    }

    if (req.isAuthenticated && req.isAuthenticated()) {
        const ban = findBanForUser(req.user);
        if (ban) {
            if (req.path.startsWith('/api/')) {
                return res.status(403).json({
                    error: 'user_banned',
                    message: ban.reason || 'Your account is banned.'
                });
            }
            if (req.path !== '/api/logout') {
                return res.status(403).send('Your account is banned from Badlands.');
            }
        }
    }

    next();
}

module.exports = { accessControl };
