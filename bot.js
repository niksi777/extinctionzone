const { Client, GatewayIntentBits } = require('discord.js');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', () => {
    console.log(`Discord bot logged in as ${client.user.tag}!`);
});

client.on('error', error => {
    console.error('Discord bot error:', error.message);
});

// Only login if token exists
if (process.env.DISCORD_TOKEN) {
    client.login(process.env.DISCORD_TOKEN).catch(err => {
        console.error('Failed to connect Discord bot:', err.message);
    });
} else {
    console.warn('DISCORD_TOKEN not set, skipping bot login');
}

module.exports = client;
