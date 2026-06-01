const api = (path, options = {}) =>
    fetch(`/api/admin${path}`, {
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        ...options
    }).then(async (r) => {
        if (r.status === 401) {
            window.location.href = '/admin/login';
            throw new Error('Session expired');
        }
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || data.message || r.statusText);
        return data;
    });

function $(id) {
    return document.getElementById(id);
}

function toast(msg, isError) {
    const el = $('admin-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `fixed bottom-4 right-4 z-50 px-4 py-2 sharp-border font-label-mono text-xs uppercase ${isError ? 'bg-accent-blood text-white' : 'bg-accent-burnt text-surface-base'}`;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 4000);
}

function escapeHtml(t) {
    const d = document.createElement('div');
    d.textContent = t ?? '';
    return d.innerHTML;
}

function showTab(name) {
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.adminTab === name);
    });
    document.querySelectorAll('[data-admin-panel]').forEach((panel) => {
        panel.classList.toggle('hidden', panel.dataset.adminPanel !== name);
    });
}

function syncSidebarStats(data) {
    if (!data) return;
    $('side-featured').textContent = `${data.news.featuredCount}/${data.news.featuredMax}`;
    $('side-users').textContent = data.users;
    $('side-bans').textContent = data.moderation.bans;
    $('side-ip').textContent = data.moderation.ipBans;
    $('stat-featured').textContent = `${data.news.featuredCount} / ${data.news.featuredMax}`;
    $('stat-archive').textContent = data.news.archiveCount;
    $('stat-users').textContent = data.users;
    $('stat-bans').textContent = data.moderation.bans;
    $('stat-mutes').textContent = data.moderation.mutes;
    $('stat-ip').textContent = data.moderation.ipBans;
}

async function loadSession() {
    const res = await fetch('/api/admin/auth/me', { credentials: 'same-origin' });
    const data = await res.json();
    if (!data.authenticated) {
        window.location.href = '/admin/login';
        return;
    }
    $('admin-username').textContent = data.username;
    if (data.role !== 'owner') {
        document.querySelectorAll('.owner-only').forEach(el => el.style.display = 'none');
    }
}

async function loadOverview() {
    const data = await api('/overview');
    syncSidebarStats(data);
}

async function loadNews() {
    const data = await api('/news');
    $('featured-hint').textContent = `Max ${data.featuredMax} featured on homepage — a 3rd publish bumps the oldest to archive.`;

    $('news-featured-list').innerHTML = data.featured.length
        ? data.featured.map((a) => newsRow(a, true)).join('')
        : '<p class="text-xs italic text-on-surface-variant">No featured posts.</p>';

    $('news-archive-list').innerHTML = data.archive.length
        ? data.archive.map((a) => newsRow(a, false)).join('')
        : '<p class="text-xs italic text-on-surface-variant">Archive empty.</p>';

    bindNewsActions();
}

function newsRow(a, featured) {
    return `
        <div class="sharp-border p-3 bg-surface-elevated flex justify-between gap-2 items-start">
            <div>
                <div class="text-xs font-bold uppercase">${escapeHtml(a.title)}</div>
                <div class="text-[10px] text-on-surface-variant">${escapeHtml(a.tag)} · ${new Date(a.publishedAt).toLocaleString()}</div>
            </div>
            <div class="flex gap-1 shrink-0">
                ${featured ? `<button type="button" data-demote="${a.id}" class="action-btn">Archive</button>` : ''}
                <button type="button" data-del-news="${a.id}" class="action-btn text-accent-blood">Delete</button>
            </div>
        </div>`;
}

function bindNewsActions() {
    document.querySelectorAll('[data-demote]').forEach((btn) => {
        btn.onclick = async () => {
            await api(`/news/${btn.dataset.demote}/demote`, { method: 'POST' });
            toast('Moved to archive');
            loadNews();
            loadOverview();
        };
    });
    document.querySelectorAll('[data-del-news]').forEach((btn) => {
        btn.onclick = async () => {
            if (!confirm('Delete permanently?')) return;
            await api(`/news/${btn.dataset.delNews}`, { method: 'DELETE' });
            toast('Deleted');
            loadNews();
            loadOverview();
        };
    });
}

async function loadUsers() {
    const { users } = await api('/users');
    const q = ($('user-search').value || '').toLowerCase();
    const filtered = users.filter((u) =>
        (u.username || '').toLowerCase().includes(q) ||
        (u.steamId || '').includes(q) ||
        (u.discordId || '').includes(q)
    );

    $('users-table-body').innerHTML = filtered.length
        ? filtered.map((u) => `
            <tr class="border-t border-surface-stroke">
                <td class="px-3 py-2 text-xs font-semibold uppercase">${escapeHtml(u.username)}</td>
                <td class="px-3 py-2 text-[10px] font-label-mono">${escapeHtml(u.steamId || '—')}</td>
                <td class="px-3 py-2 text-[10px] font-label-mono">${escapeHtml(u.discordId || '—')}</td>
                <td class="px-3 py-2 text-[10px]">
                    ${u.banned ? '<span class="text-accent-blood">BANNED</span> ' : ''}
                    ${u.muted ? '<span class="text-amber-400">MUTED</span>' : ''}
                    ${!u.banned && !u.muted ? '<span class="text-on-surface-variant">OK</span>' : ''}
                </td>
                <td class="px-3 py-2">
                    <div class="flex flex-wrap gap-1">
                        <button type="button" data-mute="${u.id}" class="action-btn">Mute</button>
                        <button type="button" data-unmute="${u.id}" class="action-btn">Unmute</button>
                        <button type="button" data-ban="${u.id}" class="action-btn">Ban</button>
                        <button type="button" data-unban="${u.id}" class="action-btn">Unban</button>
                    </div>
                </td>
            </tr>`).join('')
        : '<tr><td colspan="5" class="px-3 py-8 text-center text-xs italic">No users yet.</td></tr>';

    const reason = () => $('mod-reason').value.trim() || 'Moderated by admin';
    const until = () => {
        const h = parseInt($('mod-hours').value, 10);
        return h > 0 ? new Date(Date.now() + h * 3600000).toISOString() : null;
    };

    document.querySelectorAll('[data-mute]').forEach((btn) => {
        btn.onclick = async () => {
            await api(`/users/${btn.dataset.mute}/mute`, { method: 'POST', body: JSON.stringify({ reason: reason(), until: until() }) });
            toast('Muted');
            loadUsers();
            loadOverview();
        };
    });
    document.querySelectorAll('[data-unmute]').forEach((btn) => {
        btn.onclick = async () => {
            await api(`/users/${btn.dataset.unmute}/unmute`, { method: 'POST' });
            toast('Unmuted');
            loadUsers();
        };
    });
    document.querySelectorAll('[data-ban]').forEach((btn) => {
        btn.onclick = async () => {
            if (!confirm('Ban this user?')) return;
            await api(`/users/${btn.dataset.ban}/ban`, { method: 'POST', body: JSON.stringify({ reason: reason(), until: until() }) });
            toast('Banned');
            loadUsers();
            loadOverview();
            loadModeration();
        };
    });
    document.querySelectorAll('[data-unban]').forEach((btn) => {
        btn.onclick = async () => {
            await api(`/users/${btn.dataset.unban}/unban`, { method: 'POST' });
            toast('Unbanned');
            loadUsers();
            loadOverview();
        };
    });
}

async function loadModeration() {
    const data = await api('/moderation');

    $('ip-ban-list').innerHTML = data.ipBans.length
        ? data.ipBans.map((b) => `
            <div class="flex justify-between items-center py-2 border-t border-surface-stroke text-xs">
                <div>
                    <span class="font-label-mono">${escapeHtml(b.ip)}</span>
                    <span class="text-on-surface-variant block text-[10px]">${escapeHtml(b.reason)}</span>
                </div>
                <button type="button" data-unban-ip="${escapeHtml(b.ip)}" class="action-btn">Remove</button>
            </div>`).join('')
        : '<p class="text-xs italic py-2">No IP bans.</p>';

    document.querySelectorAll('[data-unban-ip]').forEach((btn) => {
        btn.onclick = async () => {
            await api('/ip-ban/remove', { method: 'POST', body: JSON.stringify({ ip: btn.dataset.unbanIp }) });
            toast('IP unbanned');
            loadModeration();
            loadOverview();
        };
    });

    const rows = [
        ...data.userBans.map((e) => ({ ...e, type: 'BAN' })),
        ...data.userMutes.map((e) => ({ ...e, type: 'MUTE' }))
    ];
    $('mod-log').innerHTML = rows.length
        ? rows.map((e) => `
            <div class="py-2 border-b border-surface-stroke">
                <span class="text-accent-burnt">${e.type}</span> · ${escapeHtml(e.username || e.ip)} · ${escapeHtml(e.reason)}
                ${e.until ? `<span class="text-on-surface-variant"> until ${new Date(e.until).toLocaleString()}</span>` : ''}
            </div>`).join('')
        : '<p class="text-xs italic">No active sanctions.</p>';
}

async function loadPrime() {
    const data = await api('/prime/queue');
    const list = $('prime-admin-list');
    if (!data.entries?.length) {
        list.innerHTML = '<p class="text-xs italic text-on-surface-variant">No pending prime requests.</p>';
        return;
    }
    list.innerHTML = data.entries.map((e) => `
        <div class="flex flex-wrap justify-between gap-2 py-3 border-t border-surface-stroke first:border-0">
            <div>
                <div class="text-sm font-semibold uppercase">${escapeHtml(e.username)}</div>
                <div class="text-[10px] font-label-mono text-on-surface-variant">${escapeHtml(e.species)} · ${escapeHtml(e.steamId)}</div>
            </div>
            <div class="flex gap-1">
                <button type="button" data-approve="${escapeHtml(e.requestId)}" class="px-2 py-1 bg-accent-burnt text-surface-base text-[10px] font-label-mono uppercase">Approve</button>
                <button type="button" data-deny="${escapeHtml(e.requestId)}" class="px-2 py-1 sharp-border text-[10px] font-label-mono uppercase">Deny</button>
            </div>
        </div>`).join('');

    list.querySelectorAll('[data-approve]').forEach((btn) => {
        btn.onclick = async () => {
            await api(`/prime/${btn.dataset.approve}/approve`, { method: 'POST' });
            toast('Approved');
            loadPrime();
        };
    });
    list.querySelectorAll('[data-deny]').forEach((btn) => {
        btn.onclick = async () => {
            await api(`/prime/${btn.dataset.deny}/deny`, { method: 'POST' });
            toast('Denied');
            loadPrime();
        };
    });
}

function initForms() {
    $('news-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = Object.fromEntries(fd.entries());
        const target = payload.publishTarget;
        delete payload.publishTarget;
        const result = target === 'archive'
            ? await api('/news/archive', { method: 'POST', body: JSON.stringify(payload) })
            : await api('/news/featured', { method: 'POST', body: JSON.stringify(payload) });
        toast(result.message || 'Published');
        e.target.reset();
        loadNews();
        loadOverview();
    });

    $('ip-ban-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const h = parseInt($('mod-hours').value, 10);
        await api('/ip-ban', {
            method: 'POST',
            body: JSON.stringify({
                ip: $('ip-ban-input').value.trim(),
                reason: $('mod-reason').value.trim() || 'IP banned',
                until: h > 0 ? new Date(Date.now() + h * 3600000).toISOString() : null
            })
        });
        toast('IP banned');
        $('ip-ban-input').value = '';
        loadModeration();
        loadOverview();
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            showTab(btn.dataset.adminTab);
            if (btn.dataset.adminTab === 'prime') loadPrime();
        });
    });
    $('user-search')?.addEventListener('input', loadUsers);
    initForms();
    showTab('dashboard');

    try {
        await loadSession();
        await Promise.all([loadOverview(), loadNews(), loadUsers(), loadModeration()]);
    } catch (err) {
        if (!err.message.includes('Session')) toast(err.message, true);
    }
});
