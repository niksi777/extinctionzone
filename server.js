const path = require('path');
const http = require('http');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const bot = require('./bot');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const session = require('express-session');
const passport = require('passport');
const DiscordStrategy = require('passport-discord');
const SteamStrategy = require('passport-steam').Strategy;
const { Server } = require('socket.io');
const { normalizeUser } = require('./lib/auth');
const { setupChatHub, getPresenceCounts, chatHistory, REGIONS } = require('./lib/chatHub');
const {
    getHighScores,
    getKillStats,
    getReferrals,
    getCommunityMap
} = require('./lib/stats');
const {
    saveUser,
    getUserById,
    getSteamId,
    linkSteamToSessionUser
} = require('./lib/accountStore');
const {
    setupMapSockets,
    ingestTelemetry,
    buildPublicMapState,
    getPlayerState,
    requestPark,
    requestSlayBody,
    requestPrime,
    approvePrime,
    denyPrime,
    listPrimeQueue,
    pullCommands,
    ackCommand,
    getMapMeta
} = require('./lib/gameBridge');
const { isAdminSession, loginAdmin, logoutAdmin } = require('./lib/adminAuthSession');
const { getPublicNews } = require('./lib/newsStore');
const { getChatBlock } = require('./lib/moderationStore');
const { requireGameApiKey } = require('./middleware/gameAuth');
const { accessControl } = require('./middleware/accessControl');
const { requireAdminPage } = require('./middleware/requireAdmin');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const sessionMiddleware = session({
    secret: process.env.SESSION_SECRET || 'change-me-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: isProduction,
        httpOnly: true,
        maxAge: 7 * 24 * 60 * 60 * 1000
    }
});

if (isProduction) {
    app.set('trust proxy', 1);
}

app.use(sessionMiddleware);
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com", "https://cdn.socket.io"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            imgSrc: ["'self'", "data:", "https://cdn.discordapp.com", "https://steamcdn-a.akamaihd.net", "https://images.unsplash.com", "https://lh3.googleusercontent.com"],
            connectSrc: ["'self'", "ws:", "wss:"]
        }
    }
}));
app.use(cors({ origin: true, credentials: true }));
app.use(morgan('dev'));
app.use(express.json());
app.use(passport.initialize());
app.use(passport.session());
app.use(accessControl);
app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin/login', (req, res) => {
    if (isAdminSession(req)) {
        return res.redirect('/admin');
    }
    res.sendFile(path.join(__dirname, 'admin-login.html'));
});

app.get('/admin', requireAdminPage, (req, res) => {
    res.sendFile(path.join(__dirname, 'admin.html'));
});

app.post('/api/admin/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    
    // Try both roles to find which one has this username
    let result = loginAdmin(req, 'owner', username, password);
    if (!result.ok) {
        result = loginAdmin(req, 'admin', username, password);
    }
    if (!result.ok) {
        return res.status(401).json(result);
    }
    req.session.save((err) => {
        if (err) {
            return res.status(500).json({ ok: false, message: 'Could not start session.' });
        }
        res.json(result);
    });
});

app.post('/api/admin/auth/logout', (req, res) => {
    logoutAdmin(req)
        .then(() => res.redirect('/admin/login'))
        .catch(() => res.redirect('/admin/login'));
});

app.get('/api/admin/auth/logout', (req, res) => {
    logoutAdmin(req)
        .then(() => res.redirect('/admin/login'))
        .catch(() => res.redirect('/admin/login'));
});

app.get('/api/admin/auth/me', (req, res) => {
    res.json({
        authenticated: isAdminSession(req),
        username: req.session?.adminPanel?.username || null,
        role: req.session?.adminPanel?.role || null
    });
});

app.use('/api/admin', adminRoutes);

app.get('/api/news', (req, res) => {
    res.json(getPublicNews());
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'code.html'));
});

app.get('/discord-success', (req, res) => {
    if (!req.isAuthenticated()) {
        return res.redirect('/');
    }
    const discordServerInvite = process.env.DISCORD_SERVER_INVITE || 'https://discord.gg/';
    res.send(`
        <!DOCTYPE html>
        <html class="dark" lang="en">
        <head>
            <meta charset="utf-8"/>
            <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
            <title>BADLANDS | Join Discord</title>
            <script src="https://cdn.tailwindcss.com"></script>
        </head>
        <body class="bg-surface-base text-on-surface">
            <div class="min-h-screen flex items-center justify-center p-4">
                <div class="max-w-md w-full bg-surface-elevated p-8 border border-surface-stroke">
                    <h1 class="text-2xl font-bold mb-4 text-center text-accent-burnt">BADLANDS</h1>
                    <p class="text-on-surface-variant mb-6 text-center text-sm">You're logged in. Join our Discord to stay in sync with the herd.</p>
                    <a href="${discordServerInvite}" target="_blank" rel="noopener" class="w-full px-6 py-3 bg-accent-burnt text-surface-base font-semibold text-center block mb-3 uppercase text-sm">
                        Join Discord Server
                    </a>
                    <a href="/" class="w-full px-6 py-3 bg-surface-container border border-surface-stroke font-semibold text-center block uppercase text-sm">
                        Back to Home
                    </a>
                </div>
            </div>
        </body>
        </html>
    `);
});

app.get('/dashboard', (req, res) => {
    if (!req.isAuthenticated()) {
        return res.redirect('/');
    }
    const user = normalizeUser(req.user);
    res.send(`
        <!DOCTYPE html>
        <html class="dark" lang="en">
        <head>
            <meta charset="utf-8"/>
            <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
            <title>BADLANDS | Account</title>
            <script src="https://cdn.tailwindcss.com"></script>
        </head>
        <body class="bg-surface-base text-on-surface">
            <header class="p-4 bg-surface-elevated border-b border-surface-stroke flex justify-between items-center">
                <h1 class="text-xl font-bold tracking-wide text-accent-burnt">BADLANDS</h1>
                <a href="/api/logout" class="px-4 py-2 bg-accent-blood text-white text-sm uppercase">Logout</a>
            </header>
            <main class="p-8 max-w-2xl mx-auto">
                <div class="bg-surface-elevated p-8 border border-surface-stroke">
                    <h2 class="text-2xl font-bold mb-2 uppercase">${user.username}</h2>
                    <p class="text-on-surface-variant text-sm mb-4">Signed in with ${user.provider}</p>
                    <div class="flex flex-wrap gap-2 mb-6">
                        <span class="font-label-mono text-[10px] uppercase px-2 py-1 border border-surface-stroke">${user.provider === 'discord' ? 'Discord connected' : 'Link Discord: /api/auth/discord'}</span>
                        <span class="font-label-mono text-[10px] uppercase px-2 py-1 border border-surface-stroke">${user.provider === 'steam' ? 'Steam connected' : 'Link Steam: /api/auth/steam'}</span>
                    </div>
                    ${user.provider === 'discord' ? '<a href="/api/auth/steam" class="inline-block px-4 py-2 bg-surface-container border border-surface-stroke text-xs uppercase mr-2">Connect Steam</a>' : ''}
                    ${user.provider === 'steam' ? '<a href="/api/auth/discord" class="inline-block px-4 py-2 bg-surface-container border border-surface-stroke text-xs uppercase mr-2">Connect Discord</a>' : ''}
                    <a href="/" class="inline-block px-6 py-2 bg-accent-burnt text-surface-base font-semibold uppercase text-sm">Return to site</a>
                </div>
            </main>
        </body>
        </html>
    `);
});

passport.serializeUser((user, done) => {
    done(null, user.id);
});

passport.deserializeUser((id, done) => {
    done(null, getUserById(id));
});

function requireSteamLinked(req, res, next) {
    if (!req.isAuthenticated()) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    const steamId = getSteamId(req.user);
    if (!steamId) {
        return res.status(403).json({
            error: 'Steam required',
            message: 'Connect Steam to use the live map and dino actions.',
            link: '/api/auth/steam'
        });
    }
    req.steamId = steamId;
    next();
}

if (process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET) {
    passport.use(new DiscordStrategy({
        clientID: process.env.DISCORD_CLIENT_ID,
        clientSecret: process.env.DISCORD_CLIENT_SECRET,
        callbackURL: process.env.DISCORD_CALLBACK_URL || `http://localhost:${PORT}/api/auth/discord/callback`,
        scope: ['identify', 'email']
    }, (accessToken, refreshToken, profile, done) => {
        return done(null, saveUser({
            id: profile.id,
            discordId: profile.id,
            username: profile.username,
            email: profile.email,
            avatar: profile.avatar,
            provider: 'discord'
        }));
    }));
}

if (process.env.STEAM_API_KEY) {
    passport.use(new SteamStrategy({
        returnURL: process.env.STEAM_RETURN_URL || `http://localhost:${PORT}/api/auth/steam/callback`,
        realm: process.env.STEAM_REALM || `http://localhost:${PORT}/`,
        apiKey: process.env.STEAM_API_KEY
    }, (identifier, profile, done) => {
        const steamId = identifier.split('/').pop();
        const steamUser = saveUser({
            id: steamId,
            steamId,
            displayName: profile.displayName,
            photos: profile.photos,
            provider: 'steam'
        });
        return done(null, steamUser);
    }));
}

app.get('/api/auth/discord', passport.authenticate('discord'));

app.get('/api/auth/discord/callback',
    passport.authenticate('discord', { failureRedirect: '/' }),
    (req, res) => res.redirect('/')
);

app.get('/api/auth/steam', (req, res, next) => {
    if (req.isAuthenticated()) {
        req.session.linkAccountId = req.user.id;
    }
    passport.authenticate('steam')(req, res, next);
});

app.get('/api/auth/steam/callback',
    passport.authenticate('steam', { failureRedirect: '/' }),
    (req, res) => {
        const finish = () => res.redirect('/#server-map');
        if (req.session.linkAccountId) {
            const base = getUserById(req.session.linkAccountId);
            delete req.session.linkAccountId;
            if (base) {
                const merged = linkSteamToSessionUser(base, {
                    id: getSteamId(req.user),
                    displayName: req.user.displayName,
                    photos: req.user.photos
                });
                return req.login(merged, (err) => {
                    if (err) console.error('Account link failed:', err);
                    finish();
                });
            }
        }
        finish();
    }
);

app.get('/api/user', (req, res) => {
    if (!req.isAuthenticated()) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    const user = normalizeUser(req.user);
    const steamId = getSteamId(req.user);
    const inGame = steamId ? getPlayerState(steamId).inGame : false;
    res.json({
        ...user,
        steamId,
        steamLinked: !!steamId,
        inGame,
        isAdmin: false
    });
});

app.get('/api/logout', (req, res) => {
    req.logout((err) => {
        if (err) return res.status(500).json({ error: 'Logout failed' });
        res.redirect('/');
    });
});

app.get('/api/presence', (req, res) => {
    res.json(getPresenceCounts());
});

app.get('/api/chat/history', (req, res) => {
    const region = REGIONS.includes(req.query.region) ? req.query.region : 'global';
    res.json({ region, messages: chatHistory[region] });
});

app.get('/api/status', (req, res) => {
    const players = process.env.SERVER_PLAYERS ? parseInt(process.env.SERVER_PLAYERS, 10) : null;
    const maxPlayers = process.env.SERVER_MAX_PLAYERS ? parseInt(process.env.SERVER_MAX_PLAYERS, 10) : null;
    res.json({
        serverName: process.env.SERVER_NAME || 'BADLANDS',
        players,
        maxPlayers,
        online: players !== null && maxPlayers !== null,
        connect: process.env.SERVER_CONNECT || null
    });
});

app.get('/api/stats/high-scores', (req, res) => res.json(getHighScores()));
app.get('/api/stats/kills', (req, res) => res.json(getKillStats()));
app.get('/api/stats/referrals', (req, res) => res.json(getReferrals()));
app.get('/api/map/live', (req, res) => res.json(buildPublicMapState()));
app.get('/api/map/community', (req, res) => res.json(getCommunityMap()));

app.get('/api/map/me', requireSteamLinked, (req, res) => {
    res.json(getPlayerState(req.steamId));
});

app.post('/api/map/actions/park', requireSteamLinked, (req, res) => {
    res.json(requestPark(req.steamId));
});

app.post('/api/map/actions/slay-body', requireSteamLinked, (req, res) => {
    const bodyId = req.body?.bodyId;
    if (!bodyId) return res.status(400).json({ ok: false, message: 'bodyId required' });
    res.json(requestSlayBody(req.steamId, bodyId));
});

app.post('/api/map/actions/prime', requireSteamLinked, (req, res) => {
    res.json(requestPrime(req.steamId, req.user.username || req.user.displayName));
});


app.post('/api/game/telemetry', requireGameApiKey, (req, res) => {
    res.json(ingestTelemetry(req.body || {}));
});

app.get('/api/game/commands', requireGameApiKey, (req, res) => {
    res.json({ commands: pullCommands(100) });
});

app.post('/api/game/commands/:id/ack', requireGameApiKey, (req, res) => {
    const cmd = ackCommand(req.params.id, req.body || {});
    if (!cmd) return res.status(404).json({ error: 'Command not found' });
    res.json({ ok: true, command: cmd });
});

app.get('/api/config', (req, res) => {
    res.json({
        donateUrl: process.env.DONATION_URL || null,
        serverConnect: process.env.SERVER_CONNECT || null,
        serverName: process.env.SERVER_NAME || 'BADLANDS'
    });
});

app.get('/api/auth/links', (req, res) => {
    if (!req.isAuthenticated()) {
        return res.json({ discord: false, steam: false, authenticated: false });
    }
    const provider = req.user.provider || (req.user.displayName ? 'steam' : 'discord');
    res.json({
        authenticated: true,
        discord: provider === 'discord',
        steam: provider === 'steam',
        provider
    });
});

const io = new Server(server, {
    cors: { origin: true, credentials: true }
});

io.engine.use((req, res, next) => {
    sessionMiddleware(req, res, next);
});

io.engine.use((req, res, next) => {
    passport.initialize()(req, res, () => {
        passport.session()(req, res, next);
    });
});

setupChatHub(
    io,
    (socket) => {
        const req = socket.request;
        if (req.user) {
            return req.user;
        }
        return null;
    },
    (user) => getChatBlock(user)
);

setupMapSockets(io);

server.listen(PORT, () => {
    getPublicNews();
    console.log(`BADLANDS running at http://localhost:${PORT}`);
    console.log(`Admin panel: http://localhost:${PORT}/admin`);
    if (!process.env.GAME_API_KEY) {
        console.warn('GAME_API_KEY not set — game server cannot push map telemetry.');
    }
    if (!process.env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD_HASH) {
        console.warn('Set ADMIN_PASSWORD or ADMIN_PASSWORD_HASH for /admin login.');
    }
});
