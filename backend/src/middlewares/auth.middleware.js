const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const { unauthorized, forbidden } = require('../utils/httpError');

const extractToken = (req) => {
    if (req.cookies && req.cookies.token) {
        return req.cookies.token;
    }

    const header = req.headers.authorization;
    if (header && /^Bearer\s+/i.test(header)) {
        return header.replace(/^Bearer\s+/i, '').trim();
    }

    return null;
};

const authenticate = (req, res, next) => {
    const token = extractToken(req);

    if (!token) {
        return next(unauthorized('Authentication required'));
    }

    try {
        const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });

        if (!payload || !payload.id || !payload.role) {
            throw new Error('Invalid token payload');
        }

        req.user = { id: String(payload.id), role: payload.role };
        return next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return next(unauthorized('Authentication token expired'));
        }
        if (error.name === 'JsonWebTokenError' || error.name === 'NotSupportedError') {
            return next(unauthorized('Invalid authentication token'));
        }
        return next(error);
    }
};

const authorize = (...roles) => (req, res, next) => {
    if (!req.user) {
        return next(unauthorized());
    }

    if (!roles.includes(req.user.role)) {
        return next(forbidden());
    }

    return next();
};

// Kept for backwards compatibility with the previous route names.
// authUser accepts any authenticated user because artists must be able to browse music.
const authUser = authenticate;
const authArtist = [authenticate, authorize('artist')];

module.exports = { authenticate, authorize, authUser, authArtist };