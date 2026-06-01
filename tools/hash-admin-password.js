/**
 * Generate ADMIN_PASSWORD_HASH for .env
 * Usage: node tools/hash-admin-password.js "your-secure-password"
 */
const { hashPasswordForEnv } = require('../lib/adminAuthSession');

const password = process.argv[2];
if (!password) {
    console.error('Usage: node tools/hash-admin-password.js "your-password"');
    process.exit(1);
}

console.log('Add to .env (remove ADMIN_PASSWORD if you use this):');
console.log(`ADMIN_PASSWORD_HASH=${hashPasswordForEnv(password)}`);
