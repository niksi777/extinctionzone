# Hosting BADLANDS

## Quick start

1. Copy `.env.example` to `.env` and configure OAuth + secrets.
2. Set `NODE_ENV=production` behind HTTPS.
3. Run `npm start`.

## Branding

The site is **BADLANDS** only — The Isle: Evrima survival server portal.

## Navigation (no Games)

Home · Map · Server Map · Ranks (high scores) · Kill Stats · Referrals · Donate

## Environment

| Variable | Purpose |
|----------|---------|
| `DISCORD_CLIENT_ID` / `SECRET` | Discord login + chat |
| `STEAM_API_KEY` | Steam login |
| `SESSION_SECRET` | Sessions |
| `SERVER_PLAYERS` / `SERVER_MAX_PLAYERS` | In-game count in header (omit for `— / —`) |
| `SERVER_CONNECT` | e.g. `play.badlands.gg:7777` |
| `DONATION_URL` | Ko-fi / PayPal / Stripe link for donate buttons |
| `COMMUNITY_MAP_IMAGE_URL` | Static territory map image |
| `SERVER_MAP_IMAGE_URL` | Live or snapshot server map image |
| `STATS_DEMO` | `true` only for local UI preview rows — **off in production** |

## Chat presence

Online counts in global chat are real Socket.IO connections per region, not inflated.

## Stats

High scores, kill stats, and referrals return empty until your game DB or telemetry API is wired into `lib/stats.js`.

## Live server map

See **[docs/GAME_BRIDGE.md](docs/GAME_BRIDGE.md)** for telemetry format, command polling, park/slay/prime actions, and local simulation with `npm run simulate:telemetry`.

## Admin panel

Separate login — not tied to Steam or Discord.

| URL | Purpose |
|-----|---------|
| `https://your-domain.com/admin` | Panel (redirects to login if needed) |
| `https://your-domain.com/admin/login` | Admin sign-in |

### Setup

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your-strong-password
```

For production, use a hash instead of plain text:

```bash
npm run hash:admin-password -- "your-strong-password"
```

Put the output in `.env` as `ADMIN_PASSWORD_HASH=...` and remove `ADMIN_PASSWORD`.

### Panel (sidebar)

- **Dashboard** — quick stats
- **News & updates** — max 2 featured; 3rd publish bumps oldest to archive
- **Users** — mute / ban / unmute / unban
- **IP bans** — site-wide IP blocks
- **Sanctions log** — active bans and mutes
- **Prime queue** — approve or deny prime requests

Data persists in `data/store.json` — back it up when deploying.
