/* global io */

const REGIONS = ['global', 'eu', 'na', 'au'];
let socket = null;
let currentUser = null;
let activeRegion = 'global';

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatCount(n) {
    return Number(n || 0).toLocaleString('en-US');
}

function setOnlineCounts(counts) {
    const total = counts?.total ?? 0;
    const totalEl = document.getElementById('online-count-total');
    if (totalEl) totalEl.textContent = `${formatCount(total)} Online`;

    REGIONS.forEach((region) => {
        const el = document.getElementById(`region-count-${region}`);
        if (!el) return;
        const count = counts?.[region] ?? 0;
        el.textContent = `${region.toUpperCase()} (${formatCount(count)})`;
    });
}

function renderMessage(msg) {
    const isOwn = currentUser && msg.username === currentUser.username;
    const initial = (msg.username || '?').charAt(0).toUpperCase();
    const avatar = msg.avatarUrl
        ? `<img src="${escapeHtml(msg.avatarUrl)}" alt="" class="w-8 h-8 object-cover shrink-0 sharp-border" />`
        : `<div class="w-8 h-8 bg-surface-elevated sharp-border flex items-center justify-center text-xs font-bold text-accent-burnt shrink-0">${escapeHtml(initial)}</div>`;

    return `
        <div class="flex gap-3 chat-row ${isOwn ? 'opacity-90' : ''}">
            ${avatar}
            <div class="min-w-0">
                <div class="text-[11px] font-label-mono text-accent-burnt uppercase">${escapeHtml(msg.username)}</div>
                <div class="text-xs text-on-surface-variant leading-tight">${escapeHtml(msg.text)}</div>
            </div>
        </div>
    `;
}

function renderMessages(messages) {
    const list = document.getElementById('chat-messages');
    if (!list) return;
    if (!messages?.length) {
        list.innerHTML = '<p class="text-[11px] text-on-surface-variant/60 text-center py-6 italic">No messages yet.</p>';
        return;
    }
    list.innerHTML = messages.map(renderMessage).join('');
    list.scrollTop = list.scrollHeight;
}

function appendMessage(msg) {
    const list = document.getElementById('chat-messages');
    if (!list) return;
    const empty = list.querySelector('p.italic');
    if (empty) empty.remove();
    list.insertAdjacentHTML('beforeend', renderMessage(msg));
    list.scrollTop = list.scrollHeight;
}

function updateChatInputState() {
    const area = document.getElementById('chat-input-area');
    const input = document.getElementById('message-input');
    const hint = document.getElementById('chat-login-hint');
    if (!area || !input) return;

    if (currentUser) {
        area.classList.remove('hidden');
        if (hint) hint.classList.add('hidden');
        input.placeholder = `Message as ${currentUser.username}…`;
        input.disabled = false;
    } else {
        area.classList.add('hidden');
        if (hint) hint.classList.remove('hidden');
        input.disabled = true;
    }
}

async function fetchServerStatus() {
    try {
        const res = await fetch('/api/status');
        const data = await res.json();
        const el = document.getElementById('server-player-count');
        if (!el) return;
        if (data.players !== null && data.maxPlayers !== null) {
            el.textContent = `${data.players} / ${data.maxPlayers}`;
        } else {
            el.textContent = '— / —';
        }
    } catch {
        const el = document.getElementById('server-player-count');
        if (el) el.textContent = '— / —';
    }
}

function displayLoginButtons() {
    const auth = document.getElementById('auth-section');
    if (!auth) return;
    auth.innerHTML = `
        <a href="/api/auth/discord" class="bg-[#5865F2] text-white font-label-mono text-[10px] px-3 py-1.5 sharp-border hover:brightness-110 uppercase hidden sm:inline-block">Discord</a>
        <a href="/api/auth/steam" class="bg-surface-elevated sharp-border px-3 py-1.5 font-label-mono text-[10px] hover:text-accent-burnt uppercase">Steam</a>
        <a href="/api/auth/discord" class="bg-accent-burnt text-surface-base font-label-mono text-[11px] px-4 py-1.5 sharp-border hover:bg-accent-rust uppercase sm:hidden">Connect</a>
    `;
}

function displayUserInfo(user) {
    const auth = document.getElementById('auth-section');
    if (!auth) return;

    const discordBadge = user.provider === 'discord'
        ? '<span class="font-label-mono text-[9px] uppercase px-1.5 py-0.5 border border-[#5865F2]/50 text-[#5865F2]">Discord</span>'
        : '<a href="/api/auth/discord" class="font-label-mono text-[9px] uppercase px-1.5 py-0.5 border border-surface-stroke hover:text-accent-burnt">+ Discord</a>';
    const steamBadge = user.provider === 'steam'
        ? '<span class="font-label-mono text-[9px] uppercase px-1.5 py-0.5 border border-on-surface-variant/40">Steam</span>'
        : '<a href="/api/auth/steam" class="font-label-mono text-[9px] uppercase px-1.5 py-0.5 border border-surface-stroke hover:text-accent-burnt">+ Steam</a>';

    const avatar = user.avatarUrl
        ? `<img src="${escapeHtml(user.avatarUrl)}" alt="" class="w-8 h-8 object-cover sharp-border" />`
        : `<div class="w-8 h-8 bg-surface-elevated sharp-border flex items-center justify-center text-xs font-bold text-accent-burnt">${escapeHtml(user.username.charAt(0))}</div>`;

    auth.innerHTML = `
        <div class="flex items-center gap-1">${discordBadge}${steamBadge}</div>
        ${avatar}
        <span class="font-label-mono text-[11px] uppercase hidden md:inline max-w-[100px] truncate">${escapeHtml(user.username)}</span>
        <a href="/api/logout" class="bg-surface-elevated sharp-border px-2 py-1 font-label-mono text-[10px] hover:text-accent-burnt uppercase">Out</a>
    `;
}

async function checkAuth() {
    try {
        const response = await fetch('/api/user');
        if (response.status === 401) {
            currentUser = null;
            displayLoginButtons();
        } else {
            currentUser = await response.json();
            displayUserInfo(currentUser);
            window.dispatchEvent(new CustomEvent('badlands:user', { detail: currentUser }));
        }
    } catch (error) {
        console.error('Auth check failed:', error);
        currentUser = null;
        displayLoginButtons();
    }
    updateChatInputState();
    connectSocket();
    updateLiveDinoPill();
}

async function updateLiveDinoPill() {
    const el = document.getElementById('live-dino-status');
    if (!el) return;
    if (!currentUser?.steamLinked) {
        el.textContent = 'STEAM NOT LINKED';
        return;
    }
    try {
        const res = await fetch('/api/map/me');
        if (res.ok) {
            const data = await res.json();
            el.textContent = data.inGame ? 'IN GAME' : 'OFFLINE';
            el.classList.toggle('text-green-500', data.inGame);
        }
    } catch {
        el.textContent = '—';
    }
}

function connectSocket() {
    if (socket?.connected) socket.disconnect();
    socket = io({ withCredentials: true });

    socket.on('connect', () => {
        socket.emit('presence:join', { region: activeRegion });
    });
    socket.on('presence:update', setOnlineCounts);
    socket.on('chat:history', ({ region, messages }) => {
        if (region === activeRegion) renderMessages(messages);
    });
    socket.on('chat:message', (msg) => {
        if (msg.region === activeRegion) appendMessage(msg);
    });
    socket.on('chat:error', ({ message }) => {
        const toast = document.getElementById('chat-toast');
        if (!toast) return;
        toast.textContent = message;
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 4000);
    });
}

function switchRegion(region) {
    if (!REGIONS.includes(region)) return;
    activeRegion = region;
    document.querySelectorAll('.region-tab').forEach((tab) => {
        const active = tab.dataset.region === region;
        tab.classList.toggle('bg-surface-elevated', active);
        tab.classList.toggle('border-accent-burnt/30', active);
        tab.classList.toggle('bg-surface-base', !active);
    });
    if (socket?.connected) socket.emit('presence:join', { region });
}

function initUi() {
    document.querySelectorAll('.region-tab').forEach((tab) => {
        tab.addEventListener('click', () => switchRegion(tab.dataset.region));
    });

    document.getElementById('message-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!currentUser || !socket) return;
        const input = document.getElementById('message-input');
        const text = input?.value.trim();
        if (!text) return;
        socket.emit('chat:send', { region: activeRegion, text });
        input.value = '';
    });

    document.querySelectorAll('a[href^="#"]').forEach((link) => {
        link.addEventListener('click', (e) => {
            const id = link.getAttribute('href');
            if (!id || id === '#') return;
            const target = document.querySelector(id);
            if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initUi();
    checkAuth();
    fetchServerStatus();
    setInterval(fetchServerStatus, 30000);
});
