function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text ?? '';
    return div.innerHTML;
}

function emptyRow(colspan, message) {
    return `<tr><td colspan="${colspan}" class="px-4 py-8 text-center text-xs text-on-surface-variant italic">${escapeHtml(message)}</td></tr>`;
}

async function loadLeaderboard(endpoint, bodyId, renderRow, emptyMessage, colspan) {
    const body = document.getElementById(bodyId);
    const note = document.getElementById(`${bodyId}-note`);
    if (!body) return;

    try {
        const res = await fetch(endpoint);
        const data = await res.json();
        if (note) {
            note.textContent = data.demo
                ? 'Preview data — set STATS_DEMO=false for live stats only.'
                : 'Live rankings update when server telemetry is connected.';
            note.classList.toggle('text-accent-burnt', data.demo);
        }
        if (!data.entries?.length) {
            body.innerHTML = emptyRow(colspan, emptyMessage);
            return;
        }
        body.innerHTML = data.entries.map(renderRow).join('');
    } catch (err) {
        console.error(`Failed to load ${endpoint}`, err);
        body.innerHTML = emptyRow(colspan, 'Unable to load stats.');
    }
}

function initStats() {
    loadLeaderboard(
        '/api/stats/high-scores',
        'high-scores-body',
        (e) => `
            <tr class="border-t border-surface-stroke hover:bg-surface-elevated/50">
                <td class="px-4 py-3 font-label-mono text-accent-burnt">#${e.rank}</td>
                <td class="px-4 py-3 font-semibold uppercase text-sm">${escapeHtml(e.player)}</td>
                <td class="px-4 py-3 text-on-surface-variant text-xs">${escapeHtml(e.species)}</td>
                <td class="px-4 py-3 text-on-surface-variant text-xs">${escapeHtml(e.growth)}</td>
                <td class="px-4 py-3 font-label-mono text-right">${Number(e.score).toLocaleString()}</td>
            </tr>`,
        'No high scores recorded yet.',
        5
    );

    loadLeaderboard(
        '/api/stats/kills',
        'kill-stats-body',
        (e) => `
            <tr class="border-t border-surface-stroke hover:bg-surface-elevated/50">
                <td class="px-4 py-3 font-label-mono text-accent-burnt">#${e.rank}</td>
                <td class="px-4 py-3 font-semibold uppercase text-sm">${escapeHtml(e.player)}</td>
                <td class="px-4 py-3 font-label-mono text-center">${e.kills}</td>
                <td class="px-4 py-3 font-label-mono text-center text-on-surface-variant">${e.deaths}</td>
                <td class="px-4 py-3 font-label-mono text-center">${escapeHtml(e.kd)}</td>
                <td class="px-4 py-3 text-on-surface-variant text-xs">${escapeHtml(e.favorite)}</td>
            </tr>`,
        'No kill stats recorded yet.',
        6
    );

    loadLeaderboard(
        '/api/stats/referrals',
        'referrals-body',
        (e) => `
            <tr class="border-t border-surface-stroke hover:bg-surface-elevated/50">
                <td class="px-4 py-3 font-label-mono text-accent-burnt">#${e.rank}</td>
                <td class="px-4 py-3 font-semibold uppercase text-sm">${escapeHtml(e.player)}</td>
                <td class="px-4 py-3 font-label-mono text-center">${e.referrals}</td>
                <td class="px-4 py-3 text-xs uppercase text-on-surface-variant">${escapeHtml(e.rewardTier)}</td>
            </tr>`,
        'No referrals recorded yet.',
        4
    );

    fetch('/api/map/community')
        .then((r) => r.json())
        .then((data) => {
            const img = document.getElementById('community-map-img');
            const placeholder = document.getElementById('community-map-placeholder');
            if (data.imageUrl && img) {
                img.src = data.imageUrl;
                img.classList.remove('hidden');
                placeholder?.classList.add('hidden');
            }
        })
        .catch(() => {});

}

document.addEventListener('DOMContentLoaded', initStats);
