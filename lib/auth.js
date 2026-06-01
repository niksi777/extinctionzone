function normalizeUser(user) {
    if (!user) return null;

    const provider = user.provider || (user.displayName ? 'steam' : 'discord');
    const id = user.id;
    const username = user.username || user.displayName || 'Player';

    let avatarUrl = null;
    if (provider === 'discord' && user.avatar) {
        avatarUrl = `https://cdn.discordapp.com/avatars/${id}/${user.avatar}.png?size=64`;
    } else if (user.photos && user.photos[0]) {
        avatarUrl = user.photos[0].value;
    }

    return {
        id,
        username,
        displayName: user.displayName || username,
        avatarUrl,
        provider
    };
}

module.exports = { normalizeUser };
