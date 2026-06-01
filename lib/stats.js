/**
 * Server stats — replace with DB / game telemetry when wired.
 * Set STATS_DEMO=true in .env only for local UI previews.
 */

const demoEnabled = process.env.STATS_DEMO === 'true';

const demoHighScores = [
    { rank: 1, player: 'RaptorKing', species: 'Utahraptor', score: 98420, growth: 'Adult' },
    { rank: 2, player: 'HollowScreech', species: 'Deinosuchus', score: 87210, growth: 'Sub-Adult' },
    { rank: 3, player: 'DustWalker', species: 'Triceratops', score: 76540, growth: 'Adult' },
    { rank: 4, player: 'NightHeron', species: 'Carnotaurus', score: 70120, growth: 'Adult' },
    { rank: 5, player: 'BasinGhost', species: 'Stegosaurus', score: 68890, growth: 'Adult' }
];

const demoKillStats = [
    { rank: 1, player: 'RaptorKing', kills: 142, deaths: 38, kd: '3.74', favorite: 'Utahraptor' },
    { rank: 2, player: 'MireHunter', kills: 118, deaths: 41, kd: '2.88', favorite: 'Allosaurus' },
    { rank: 3, player: 'CarrionCall', kills: 97, deaths: 29, kd: '3.34', favorite: 'Carnotaurus' },
    { rank: 4, player: 'Thornback', kills: 86, deaths: 52, kd: '1.65', favorite: 'Triceratops' },
    { rank: 5, player: 'AshVeil', kills: 79, deaths: 44, kd: '1.80', favorite: 'Deinosuchus' }
];

const demoReferrals = [
    { rank: 1, player: 'PackLeader', referrals: 48, rewardTier: 'Apex' },
    { rank: 2, player: 'BoneCaller', referrals: 36, rewardTier: 'Hunter' },
    { rank: 3, player: 'RidgeScout', referrals: 29, rewardTier: 'Hunter' },
    { rank: 4, player: 'MudPrint', referrals: 22, rewardTier: 'Scout' },
    { rank: 5, player: 'DryCreek', referrals: 18, rewardTier: 'Scout' }
];

function getHighScores() {
    if (!demoEnabled) return { source: 'live', demo: false, entries: [] };
    return { source: 'demo', demo: true, entries: demoHighScores };
}

function getKillStats() {
    if (!demoEnabled) return { source: 'live', demo: false, entries: [] };
    return { source: 'demo', demo: true, entries: demoKillStats };
}

function getReferrals() {
    if (!demoEnabled) return { source: 'live', demo: false, entries: [] };
    return { source: 'demo', demo: true, entries: demoReferrals };
}

function getServerMap() {
    return {
        serverName: process.env.SERVER_NAME || 'BADLANDS',
        mapName: process.env.SERVER_MAP_NAME || 'Gateway',
        imageUrl: process.env.SERVER_MAP_IMAGE_URL || null,
        lastUpdated: null,
        playersOnMap: null,
        note: 'Live server map syncs when telemetry is connected.'
    };
}

function getCommunityMap() {
    return {
        title: 'Badlands Territory Map',
        imageUrl: process.env.COMMUNITY_MAP_IMAGE_URL || null,
        description: 'Community landmarks, hunting grounds, and nest zones for The Isle: Evrima on Badlands.'
    };
}

module.exports = {
    getHighScores,
    getKillStats,
    getReferrals,
    getServerMap,
    getCommunityMap
};
