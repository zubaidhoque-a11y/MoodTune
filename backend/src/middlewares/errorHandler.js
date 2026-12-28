const mongoose = require('mongoose');
const { config } = require('../config/env');

const errorHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);

    let status = err.status || 500;
    let message = err.message || 'Internal server error';
    let details = err.details;

    if (err instanceof mongoose.Error.ValidationError) {
        status = 422;
        message = 'Validation failed';
        details = Object.values(err.errors).map((error) => ({
            field: error.path,
            message: error.message,
        }));
    } else if (err instanceof mongoose.Error.CastError) {
        status = 400;
        message = 'Invalid resource ID';
    } else if (err.code === 11000) {
        status = 409;
        message = 'Resource already exists';
    } else if (err.name === 'MulterError') {
        status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        message = err.code === 'LIMIT_FILE_SIZE'
            ? 'Uploaded file is too large'
            : 'Invalid file upload';
    } else if (err.code === 'LIMIT_FILE_SIZE') {
        status = 413;
        message = 'Uploaded file is too large';
    } else if (err.type === 'entity.parse.failed') {
        status = 400;
        message = 'Invalid JSON payload';
    } else if (err.type === 'entity.too.large') {
        status = 413;
        message = 'Request payload is too large';
    }

    if (status >= 500) {
        console.error(`${req.method} ${req.originalUrl} failed:`, err);
        if (config.nodeEnv === 'production') message = 'Internal server error';
    }

    return res.status(status).json({
        message,
        ...(details ? { errors: details } : {}),
    });
};

module.exports = errorHandler;