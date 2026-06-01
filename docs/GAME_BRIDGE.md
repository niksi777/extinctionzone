# Badlands game bridge

The portal tracks players on the **Server Map** when:

1. They have **Steam linked** on the website.
2. They are **in-game** on Badlands (your server plugin reports their position).
3. Telemetry is pushed to the portal with `GAME_API_KEY`.

## Setup

```env
GAME_API_KEY=long-random-secret
ADMIN_STEAM_IDS=76561198000000000,76561198000000001
MAP_WORLD_MIN_X=-400000
MAP_WORLD_MAX_X=400000
MAP_WORLD_MIN_Y=-400000
MAP_WORLD_MAX_Y=400000
SERVER_MAP_IMAGE_URL=https://your-cdn/gateway-map.jpg
MAP_STALE_MS=45000
```

## Telemetry (game server → portal)

`POST /api/game/telemetry`  
Header: `Authorization: Bearer <GAME_API_KEY>`

```json
{
  "players": [
    {
      "steamId": "76561198000000000",
      "name": "PlayerName",
      "species": "Utahraptor",
      "growth": 0.75,
      "health": 100,
      "x": 12000,
      "y": -45000,
      "z": 800,
      "isPrime": false,
      "primePending": false,
      "parked": false
    }
  ],
  "bodyDrops": [
    { "id": "body-uuid-1", "species": "Triceratops", "x": 5000, "y": 5000, "slain": false }
  ],
  "parkedDinos": [
    { "id": "park-1", "steamId": "76561198000000000", "species": "Utahraptor", "growth": 0.5, "x": 1000, "y": 2000 }
  ],
  "primeUpdates": [
    { "requestId": "uuid", "steamId": "76561198000000000", "status": "approved" }
  ]
}
```

Send every **2–5 seconds** while the server is running. Omit players who disconnected.

## Commands (portal → game server)

Poll: `GET /api/game/commands`  
Ack: `POST /api/game/commands/:id/ack` with `{ "ok": true }`

| Command type      | Payload                         | Your server should |
|-------------------|----------------------------------|--------------------|
| `park_dino`       | `{ species, world }`             | Park/save the player's dino |
| `slay_body`       | `{ bodyId }`                     | Remove body drop, grant rewards |
| `prime_request`   | `{ requestId }`                  | Flag pending (optional) |
| `prime_approved`  | `{ requestId }`                  | Apply prime status in-game |
| `prime_denied`    | `{ requestId }`                  | Clear pending |

## Player actions (website)

Requires Steam login + in-game presence:

- `POST /api/map/actions/park`
- `POST /api/map/actions/slay-body` `{ "bodyId": "..." }`
- `POST /api/map/actions/prime`

Admins (`ADMIN_STEAM_IDS`) approve prime on the map UI or via:

- `POST /api/map/prime/:requestId/approve`
- `POST /api/map/prime/:requestId/deny`

## Local test

```bash
# Terminal 1
npm start

# Terminal 2 — use your real Steam ID after logging in
set SIMULATE_STEAM_ID=76561198xxxxxxxx
node tools/simulate-telemetry.js
```

Open the site with Steam connected → **Server Map** → you should see **YOU** moving.

## The Isle / Unreal plugin

Your dedicated server mod should:

1. Read each player's **Steam ID** (OnlineSubsystem).
2. Every tick interval, batch positions + carcasses.
3. `POST` to `/api/game/telemetry`.
4. Poll `/api/game/commands` and execute park/slay/prime on the game thread.

Coordinate bounds must match your map — tune `MAP_WORLD_*` until markers align with `SERVER_MAP_IMAGE_URL`.
