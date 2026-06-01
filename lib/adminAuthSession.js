const crypto = require('crypto');

function getConfiguredAdminUsers() {
    try {
        return JSON.parse(process.env.ADMIN_USERS || '{}');
    } catch (e) {
        console.error('Failed to parse ADMIN_USERS env', e);
        return {};
    }
}

function verifyPassword(role, password) {
    const adminUsers = getConfiguredAdminUsers();
    const userConfig = adminUsers[role];
    if (!userConfig || !userConfig.password) return false;

    const storedHash = userConfig.password;
    
    if (storedHash.includes(':')) {
        const [salt, hash] = storedHash.split(':');
        const derived = crypto.scryptSync(password, salt, 64).toString('hex');
        try {
            return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
        } catch {
            return false;
        }
    }

    return storedHash === password;
}

function isAdminSession(req, requiredRole = null) {
    if (!req.session?.adminPanel?.username) return false;
    
    if (requiredRole && req.session.adminPanel.role !== requiredRole) {
        if (requiredRole === 'admin' && req.session.adminPanel.role === 'owner') return true;
        return false;
    }
    
    return true;
}

function loginAdmin(req, role, username, password) {
    const adminUsers = getConfiguredAdminUsers();
    const userConfig = adminUsers[role];
    
    if (!userConfig || userConfig.username !== username) {
        return { ok: false, message: 'Invalid username or password.' };
    }
    if (!verifyPassword(role, password)) {
        return { ok: false, message: 'Invalid username or password.' };
    }

    req.session.adminPanel = {
        username: userConfig.username,
        role: role,
        loggedInAt: new Date().toISOString()
    };
    return { ok: true, username: userConfig.username, role: role };
}

function logoutAdmin(req) {
    return new Promise((resolve, reject) => {
        if (!req.session) return resolve();
        delete req.session.adminPanel;
        req.session.save((err) => (err ? reject(err) : resolve()));
    });
}

function hashPasswordForEnv(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
}

module.exports = {
    getConfiguredAdminUsers,
    isAdminSession,
    loginAdmin,
    logoutAdmin,
    hashPasswordForEnv
};
