/**
 * Dev helper: push fake telemetry to the portal.
 * Usage: GAME_API_KEY=secret node tools/simulate-telemetry.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const base = process.env.SIMULATE_URL || `http://localhost:${process.env.PORT || 3000}`;
const key = process.env.GAME_API_KEY;

if (!key) {
    console.error('Set GAME_API_KEY in .env');
    process.exit(1);
}

const steamId = process.env.SIMULATE_STEAM_ID || '76561198000000001';
let t = 0;

async function tick() {
    t += 1;
    const x = Math.sin(t / 10) * 250000;
    const y = Math.cos(t / 10) * 250000;

    const payload = {
        players: [{
            steamId,
            name: 'TestSurvivor',
            species: 'Utahraptor',
            growth: 0.78,
            health: 88,
            x,
            y,
            z: 1200,
            isPrime: false,
            primePending: false,
            parked: false
        }],
        bodyDrops: [
            { id: 'body-demo-1', species: 'Triceratops', x: x * 0.3, y: y * 0.3, slain: false }
        ],
        parkedDinos: []
    };

    const res = await fetch(`${base}/api/game/telemetry`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`
        },
        body: JSON.stringify(payload)
    });

    const data = await res.json();
    console.log(res.status, data);
}

console.log(`Simulating telemetry for Steam ${steamId} → ${base}`);
setInterval(tick, 2000);
tick();
