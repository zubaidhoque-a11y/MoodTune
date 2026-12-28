const { validationResult } = require('express-validator');
const { HttpError } = require('../utils/httpError');

const runValidation = (validations) => async (req, res, next) => {
    for (const validation of validations) {
        await new Promise((resolve, reject) => {
            validation(req, res, (error) => {
                if (error) reject(error);
                else resolve();
            });
        });
    }

    const result = validationResult(req);
    if (!result.isEmpty()) {
        return next(new HttpError(422, 'Validation failed', result.array().map((error) => ({
            field: error.path,
            message: error.msg,
        }))));
    }

    return next();
};

module.exports = { runValidation };