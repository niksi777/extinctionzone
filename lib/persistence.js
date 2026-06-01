const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const DEFAULT_STORE = {
    news: { featured: [], archive: [] },
    moderation: {
        userBans: [],
        userMutes: [],
        ipBans: []
    },
    users: {}
};

let cache = null;

function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
}

function loadStore() {
    if (cache) return cache;
    ensureDataDir();
    if (!fs.existsSync(STORE_FILE)) {
        cache = structuredClone(DEFAULT_STORE);
        saveStore();
        return cache;
    }
    try {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        cache = { ...structuredClone(DEFAULT_STORE), ...JSON.parse(raw) };
        cache.news = { ...DEFAULT_STORE.news, ...cache.news };
        cache.moderation = { ...DEFAULT_STORE.moderation, ...cache.moderation };
        cache.users = cache.users || {};
    } catch (err) {
        console.error('Failed to load store.json, resetting:', err.message);
        cache = structuredClone(DEFAULT_STORE);
    }
    return cache;
}

function saveStore() {
    ensureDataDir();
    fs.writeFileSync(STORE_FILE, JSON.stringify(cache, null, 2), 'utf8');
}

function getStore() {
    return loadStore();
}

function updateStore(mutator) {
    const store = loadStore();
    mutator(store);
    saveStore();
    return store;
}

module.exports = {
    getStore,
    updateStore,
    saveStore,
    loadStore,
    DEFAULT_STORE
};
