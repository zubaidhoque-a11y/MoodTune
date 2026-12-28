const { rateLimit } = require('express-rate-limit');
const { config } = require('../config/env');

const handler = (req, res) => {
    res.status(429).json({
        message: 'Too many requests. Please try again later.',
    });
};

const createLimiter = (max, windowMs) => rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler,
});

const authLimiter = config.rateLimit.enabled
    ? createLimiter(config.rateLimit.authMax, config.rateLimit.authWindowMs)
    : (req, res, next) => next();

const loginLimiter = config.rateLimit.enabled
    ? createLimiter(config.rateLimit.loginMax, config.rateLimit.authWindowMs)
    : (req, res, next) => next();

module.exports = { authLimiter, loginLimiter };