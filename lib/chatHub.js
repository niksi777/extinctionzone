const REGIONS = ['global', 'eu', 'na', 'au'];
const MAX_HISTORY = 150;
const MAX_MESSAGE_LENGTH = 500;

const chatHistory = Object.fromEntries(REGIONS.map((r) => [r, []]));
const presence = new Map();

function sanitizeText(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .trim()
        .slice(0, MAX_MESSAGE_LENGTH);
}

function getPresenceCounts() {
    const counts = Object.fromEntries(REGIONS.map((r) => [r, 0]));
    for (const entry of presence.values()) {
        if (counts[entry.region] !== undefined) {
            counts[entry.region] += 1;
        }
    }
    counts.total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return counts;
}

function broadcastPresence(io) {
    const counts = getPresenceCounts();
    io.emit('presence:update', counts);
}

function addMessage(region, message) {
    if (!REGIONS.includes(region)) return null;
    const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        region,
        username: message.username,
        avatarUrl: message.avatarUrl || null,
        text: sanitizeText(message.text),
        createdAt: new Date().toISOString()
    };
    if (!entry.text) return null;

    const history = chatHistory[region];
    history.push(entry);
    if (history.length > MAX_HISTORY) {
        history.splice(0, history.length - MAX_HISTORY);
    }
    return entry;
}

function setupChatHub(io, getSocketUser, getChatBlock) {
    io.on('connection', (socket) => {
        const user = getSocketUser(socket);
        let currentRegion = 'global';

        presence.set(socket.id, {
            region: currentRegion,
            userId: user?.id || null,
            username: user?.username || null
        });
        broadcastPresence(io);

        socket.emit('chat:history', {
            region: currentRegion,
            messages: chatHistory[currentRegion]
        });
        socket.emit('presence:update', getPresenceCounts());

        socket.on('presence:join', ({ region } = {}) => {
            const nextRegion = REGIONS.includes(region) ? region : 'global';
            if (nextRegion === currentRegion && socket.rooms.has(`region:${currentRegion}`)) {
                return;
            }

            socket.leave(`region:${currentRegion}`);
            currentRegion = nextRegion;
            presence.set(socket.id, {
                region: currentRegion,
                userId: user?.id || null,
                username: user?.username || null
            });
            socket.join(`region:${currentRegion}`);
            socket.emit('chat:history', {
                region: currentRegion,
                messages: chatHistory[currentRegion]
            });
            broadcastPresence(io);
        });

        socket.join(`region:${currentRegion}`);

        socket.on('chat:send', ({ region, text } = {}) => {
            const targetRegion = REGIONS.includes(region) ? region : currentRegion;
            if (!user) {
                socket.emit('chat:error', { code: 'AUTH_REQUIRED', message: 'Log in to send messages.' });
                return;
            }

            if (getChatBlock) {
                const block = getChatBlock(user);
                if (!block.allowed) {
                    socket.emit('chat:error', { code: block.code, message: block.message });
                    return;
                }
            }

            const entry = addMessage(targetRegion, {
                username: user.username,
                avatarUrl: user.avatarUrl,
                text
            });

            if (!entry) {
                socket.emit('chat:error', { code: 'INVALID_MESSAGE', message: 'Message could not be sent.' });
                return;
            }

            io.to(`region:${targetRegion}`).emit('chat:message', entry);
        });

        socket.on('disconnect', () => {
            presence.delete(socket.id);
            broadcastPresence(io);
        });
    });
}

module.exports = {
    REGIONS,
    setupChatHub,
    getPresenceCounts,
    chatHistory
};
