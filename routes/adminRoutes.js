const express = require('express');
const { requireAdmin, requireOwner } = require('../middleware/requireAdmin');
const {
    getAdminNews,
    publishFeatured,
    addToArchive,
    deleteArticle,
    demoteFeaturedToArchive,
    FEATURED_MAX
} = require('../lib/newsStore');
const {
    listAllUsers,
    getUserById
} = require('../lib/accountStore');
const {
    banUser,
    unbanUser,
    muteUser,
    unmuteUser,
    banIp,
    unbanIp,
    getModerationSnapshot,
    enrichUserWithModeration
} = require('../lib/moderationStore');
const {
    listPrimeQueue,
    approvePrime,
    denyPrime
} = require('../lib/gameBridge');

const router = express.Router();

// News and updates restricted to Owners
router.post('/news/featured', requireOwner, (req, res) => {
    res.json(publishFeatured(req.body || {}));
});

router.post('/news/archive', requireOwner, (req, res) => {
    res.json(addToArchive(req.body || {}));
});

router.post('/news/:id/demote', requireOwner, (req, res) => {
    res.json(demoteFeaturedToArchive(req.params.id));
});

router.delete('/news/:id', requireOwner, (req, res) => {
    res.json(deleteArticle(req.params.id));
});

// Community handling for Admins
router.use(requireAdmin);

router.get('/overview', (req, res) => {
    const news = getAdminNews();
    const mod = getModerationSnapshot();
    res.json({
        news: {
            featuredCount: news.featured.length,
            featuredMax: FEATURED_MAX,
            archiveCount: news.archive.length
        },
        moderation: {
            bans: mod.userBans.length,
            mutes: mod.userMutes.length,
            ipBans: mod.ipBans.length
        },
        users: listAllUsers().length
    });
});

router.get('/news', (req, res) => {
    res.json(getAdminNews());
});

router.get('/users', (req, res) => {
    const users = listAllUsers()
        .map((u) => enrichUserWithModeration(u))
        .sort((a, b) => (a.username || '').localeCompare(b.username || ''));
    res.json({ users });
});
router.get('/users/:id', (req, res) => {
    const user = getUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(enrichUserWithModeration(user));
});

function resolveUser(req, res) {
    const user = getUserById(req.params.id);
    if (!user) {
        res.status(404).json({ error: 'User not found' });
        return null;
    }
    return user;
}

router.post('/users/:id/ban', (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { reason, until } = req.body || {};
    res.json(banUser(user, {
        reason,
        until: until || null,
        adminSteamId: req.adminUsername,
        adminName: req.adminName
    }));
});

router.post('/users/:id/unban', (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    res.json(unbanUser(user));
});

router.post('/users/:id/mute', (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { reason, until } = req.body || {};
    res.json(muteUser(user, {
        reason,
        until: until || null,
        adminSteamId: req.adminUsername,
        adminName: req.adminName
    }));
});

router.post('/users/:id/unmute', (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    res.json(unmuteUser(user));
});

router.get('/moderation', (req, res) => {
    res.json(getModerationSnapshot());
});

router.post('/ip-ban', (req, res) => {
    const { ip, reason, until } = req.body || {};
    res.json(banIp(ip, {
        reason,
        until: until || null,
        adminSteamId: req.adminUsername,
        adminName: req.adminName
    }));
});

router.post('/ip-ban/remove', (req, res) => {
    const { ip } = req.body || {};
    res.json(unbanIp(ip));
});

router.get('/prime/queue', (req, res) => {
    res.json({ entries: listPrimeQueue() });
});

router.post('/prime/:requestId/approve', (req, res) => {
    res.json(approvePrime(req.params.requestId, req.adminUsername));
});

router.post('/prime/:requestId/deny', (req, res) => {
    res.json(denyPrime(req.params.requestId, req.adminUsername));
});

module.exports = router;
