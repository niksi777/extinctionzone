function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text ?? '';
    return div.innerHTML;
}

function tagClass(tag) {
    if (tag === 'live') return 'bg-[#4ade80] text-surface-base';
    if (tag === 'event') return 'bg-[#ea580c] text-surface-base';
    return 'bg-accent-burnt text-surface-base';
}

function formatDate(iso) {
    try {
        return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
        return '';
    }
}

function renderFeaturedCard(article) {
    return `
        <article class="group bg-surface-container-lowest sharp-border overflow-hidden hover:border-accent-burnt transition-colors">
            <div class="aspect-video overflow-hidden relative">
                <img alt="" class="w-full h-full object-cover grayscale brightness-50 group-hover:scale-105 transition-transform duration-500" src="${escapeHtml(article.imageUrl)}"/>
                <div class="absolute top-4 left-4 ${tagClass(article.tag)} font-label-mono text-[10px] px-2 py-0.5 uppercase">${escapeHtml(article.tag)}</div>
            </div>
            <div class="p-6">
                <span class="font-label-mono text-[10px] text-on-surface-variant uppercase">${formatDate(article.publishedAt)} · ${article.readMinutes} min read</span>
                <h3 class="font-headline-lg text-xl uppercase mt-2 group-hover:text-accent-burnt transition-colors">${escapeHtml(article.title)}</h3>
                <p class="text-sm text-on-surface-variant mt-2 italic line-clamp-2">${escapeHtml(article.summary)}</p>
            </div>
        </article>`;
}

function renderArchiveCard(article) {
    return `
        <div class="bg-surface-elevated sharp-border p-4 hover:border-accent-burnt transition-colors">
            <span class="font-label-mono text-[9px] uppercase ${tagClass(article.tag)} px-1.5 py-0.5 inline-block mb-2">${escapeHtml(article.tag)}</span>
            <h4 class="font-headline-lg text-sm uppercase">${escapeHtml(article.title)}</h4>
            <p class="text-[10px] font-label-mono text-on-surface-variant mt-1">${formatDate(article.publishedAt)}</p>
        </div>`;
}

async function loadNews() {
    const featuredEl = document.getElementById('news-featured');
    const archiveEl = document.getElementById('news-archive');
    const archiveCount = document.getElementById('news-archive-count');
    if (!featuredEl) return;

    try {
        const res = await fetch('/api/news');
        const data = await res.json();

        if (!data.featured?.length) {
            featuredEl.innerHTML = '<p class="text-sm text-on-surface-variant italic col-span-2">No featured updates yet.</p>';
        } else {
            featuredEl.innerHTML = data.featured.map(renderFeaturedCard).join('');
        }

        if (archiveEl) {
            archiveEl.innerHTML = data.archive?.length
                ? data.archive.map(renderArchiveCard).join('')
                : '<p class="text-sm text-on-surface-variant italic">No archived posts.</p>';
        }
        if (archiveCount) {
            archiveCount.textContent = `${data.archive?.length || 0} articles`;
        }
    } catch (err) {
        console.error('News load failed', err);
        featuredEl.innerHTML = '<p class="text-sm text-accent-blood">Could not load news.</p>';
    }
}

document.addEventListener('DOMContentLoaded', loadNews);
