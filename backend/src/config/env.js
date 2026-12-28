const dotenv = require('dotenv');

dotenv.config({ quiet: true });

const parseDurationToMs = (value, fallback) => {
    if (!value) return fallback;

    const match = /^(\d+(?:\.\d+)?)(ms|s|m|h|d|w)?$/.exec(String(value).trim());
    if (!match) {
        throw new Error(`Invalid duration for JWT_EXPIRES_IN: ${value}`);
    }

    const multipliers = {
        ms: 1,
        s: 1000,
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000,
        w: 7 * 24 * 60 * 60 * 1000,
    };

    return Math.round(Number(match[1]) * (multipliers[match[2]] || 1));
};

const required = (name) => {
    const value = process.env[name];
    if (!value || !value.trim()) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value.trim();
};

const optional = (name, fallback) => {
    const value = process.env[name];
    return value && value.trim() ? value.trim() : fallback;
};

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';
const jwtExpiresInMs = parseDurationToMs(jwtExpiresIn, 7 * 24 * 60 * 60 * 1000);
const jwtSecret = required('JWT_SECRET');

if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
}

const corsOrigins = optional('CORS_ORIGINS', nodeEnv === 'production' ? '' : 'http://localhost:5173,http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

if (nodeEnv === 'production' && corsOrigins.length === 0) {
    throw new Error('CORS_ORIGINS must be set in production');
}

const maxUploadMb = Number(process.env.MAX_UPLOAD_SIZE_MB);
const maxUploadSizeBytes = Number.isFinite(maxUploadMb) && maxUploadMb > 0
    ? maxUploadMb * 1024 * 1024
    : 25 * 1024 * 1024;

const allowedMimeTypes = (process.env.ALLOWED_AUDIO_MIME_TYPES || [
    'audio/mpeg',
    'audio/mp4',
    'audio/x-m4a',
    'audio/aac',
    'audio/wav',
    'audio/x-wav',
    'audio/flac',
    'audio/x-flac',
    'audio/ogg',
    'audio/x-ogg',
    'audio/webm',
].join(','))
    .split(',')
    .map((type) => type.trim().toLowerCase())
    .filter(Boolean);

const config = {
    nodeEnv,
    port: Number(process.env.PORT) || 3000,
    mongoUri: required('MONGO_URI'),
    jwtSecret,
    jwtExpiresIn,
    jwtExpiresInMs,
    cookie: {
        httpOnly: true,
        secure: process.env.COOKIE_SECURE
            ? process.env.COOKIE_SECURE === 'true'
            : nodeEnv === 'production',
        sameSite: process.env.COOKIE_SAME_SITE || 'lax',
        path: '/',
        ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
    },
    corsOrigins,
    bodyLimit: process.env.BODY_LIMIT || '1mb',
    rateLimit: {
        enabled: process.env.RATE_LIMIT_ENABLED !== 'false' && nodeEnv !== 'test',
        authWindowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
        authMax: Number(process.env.AUTH_RATE_LIMIT_MAX) || 100,
        loginMax: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 20,
    },
    upload: {
        maxSizeBytes: maxUploadSizeBytes,
        allowedMimeTypes,
    },
    imagekit: {
        privateKey: process.env.IMAGEKIT_PRIVATE_KEY || '',
        folder: process.env.IMAGEKIT_FOLDER || '/music',
    },
};

module.exports = { config, parseDurationToMs };