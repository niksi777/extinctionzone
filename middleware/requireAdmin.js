const { isAdminSession } = require('../lib/adminAuthSession');

function requireAdmin(req, res, next) {
    if (!isAdminSession(req, 'admin')) {
        return res.status(401).json({ error: 'Admin login required', login: '/admin/login' });
    }
    req.adminUsername = req.session.adminPanel.username;
    req.adminName = req.session.adminPanel.username;
    next();
}

function requireOwner(req, res, next) {
    if (!isAdminSession(req, 'owner')) {
        return res.status(403).json({ error: 'Owner access required' });
    }
    req.adminUsername = req.session.adminPanel.username;
    req.adminName = req.session.adminPanel.username;
    next();
}

function requireAdminPage(req, res, next) {
    if (!isAdminSession(req, 'admin')) {
        return res.redirect('/admin/login');
    }
    next();
}

module.exports = { requireAdmin, requireOwner, requireAdminPage };
