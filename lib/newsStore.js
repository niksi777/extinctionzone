const { randomUUID } = require('crypto');
const { getStore, updateStore } = require('./persistence');

const FEATURED_MAX = 2;
const DEFAULT_IMAGE =
    'https://lh3.googleusercontent.com/aida-public/AB6AXuBHUuN4GJ7hcZt0mQiDNbGPLAA1vDaOW7FrGfDpcSt3Mruh0vXVSSfi4269MligDzVeXvG_rv1Vwq7w8BUBRiGQBR0umUnaE56hQtxbEpj3bJ3e6YHFHlpG-UN91Ob3bW_XU91XRASS4lfeARjgKKSg6XUCx5loX_7TWkPlzuvUA3hdovAvbVVV7ipSpVf2OAUtAB8eFn0iZEAV3vWngga5Dr_IW-uwZ01RqH5F2NmtBKx3XID81jlHCyg8H9lL77SkGENRbuNcai0';

function seedIfEmpty() {
    const store = getStore();
    if (store.news.featured.length > 0 || store.news.archive.length > 0) return;

    store.news.featured = [
        {
            id: randomUUID(),
            title: 'Scheduled Maintenance & Optimization',
            summary: 'Improving stability and performance for Badlands Evrima clusters.',
            tag: 'update',
            imageUrl: DEFAULT_IMAGE,
            publishedAt: '2026-05-23T12:00:00.000Z',
            readMinutes: 2
        },
        {
            id: randomUUID(),
            title: 'Gateway Map Evolution',
            summary: 'New nesting grounds and territory mechanics on Badlands.',
            tag: 'live',
            imageUrl: DEFAULT_IMAGE,
            publishedAt: '2026-05-20T12:00:00.000Z',
            readMinutes: 5
        }
    ];
    store.news.archive = [
        {
            id: randomUUID(),
            title: 'Server Rules V3.2',
            summary: 'Updated mix-packing and body-down enforcement.',
            tag: 'update',
            imageUrl: DEFAULT_IMAGE,
            publishedAt: '2026-05-15T12:00:00.000Z',
            readMinutes: 3
        },
        {
            id: randomUUID(),
            title: 'Nutrient Mutation Tweaks',
            summary: 'Balance pass on herbivore nutrient rates.',
            tag: 'update',
            imageUrl: DEFAULT_IMAGE,
            publishedAt: '2026-05-12T12:00:00.000Z',
            readMinutes: 2
        }
    ];
    const { saveStore } = require('./persistence');
    saveStore();
}

function normalizeArticle(input) {
    const tag = ['update', 'live', 'event'].includes(input.tag) ? input.tag : 'update';
    return {
        id: input.id || randomUUID(),
        title: String(input.title || '').trim().slice(0, 200),
        summary: String(input.summary || '').trim().slice(0, 500),
        tag,
        imageUrl: String(input.imageUrl || DEFAULT_IMAGE).trim(),
        publishedAt: input.publishedAt || new Date().toISOString(),
        readMinutes: Math.min(60, Math.max(1, parseInt(input.readMinutes, 10) || 2))
    };
}

function sortByDateDesc(list) {
    return [...list].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
}

function getPublicNews() {
    seedIfEmpty();
    const { news } = getStore();
    return {
        featured: sortByDateDesc(news.featured).slice(0, FEATURED_MAX),
        archive: sortByDateDesc(news.archive),
        featuredMax: FEATURED_MAX
    };
}

function getAdminNews() {
    seedIfEmpty();
    const { news } = getStore();
    return {
        featured: sortByDateDesc(news.featured),
        archive: sortByDateDesc(news.archive),
        featuredMax: FEATURED_MAX
    };
}

/**
 * Publish to featured slot. If 2 already featured, oldest featured moves to archive.
 */
function publishFeatured(input) {
    const article = normalizeArticle(input);
    if (!article.title) {
        return { ok: false, message: 'Title is required.' };
    }

    let bumped = null;
    updateStore((store) => {
        store.news.featured = sortByDateDesc(store.news.featured);
        if (store.news.featured.length >= FEATURED_MAX) {
            bumped = store.news.featured.pop();
            store.news.archive.unshift(bumped);
        }
        store.news.featured.unshift(article);
        store.news.featured = sortByDateDesc(store.news.featured).slice(0, FEATURED_MAX);
    });

    return { ok: true, article, bumped, message: bumped ? 'Oldest featured post moved to archive.' : 'Published to featured.' };
}

function addToArchive(input) {
    const article = normalizeArticle(input);
    if (!article.title) return { ok: false, message: 'Title is required.' };

    updateStore((store) => {
        store.news.featured = store.news.featured.filter((a) => a.id !== article.id);
        store.news.archive = [article, ...store.news.archive.filter((a) => a.id !== article.id)];
    });
    return { ok: true, article };
}

function deleteArticle(id) {
    let found = false;
    updateStore((store) => {
        const f = store.news.featured.length;
        const a = store.news.archive.length;
        store.news.featured = store.news.featured.filter((x) => x.id !== id);
        store.news.archive = store.news.archive.filter((x) => x.id !== id);
        found = store.news.featured.length < f || store.news.archive.length < a;
    });
    return { ok: found, message: found ? 'Article removed.' : 'Article not found.' };
}

function demoteFeaturedToArchive(id) {
    let article = null;
    updateStore((store) => {
        const idx = store.news.featured.findIndex((x) => x.id === id);
        if (idx === -1) return;
        [article] = store.news.featured.splice(idx, 1);
        store.news.archive.unshift(article);
    });
    return { ok: !!article, article };
}

module.exports = {
    getPublicNews,
    getAdminNews,
    publishFeatured,
    addToArchive,
    deleteArticle,
    demoteFeaturedToArchive,
    FEATURED_MAX
};
