const { body } = require('express-validator');
const { HttpError } = require('../utils/httpError');

const registerRules = [
    body('username')
        .exists({ checkFalsy: true })
        .isString()
        .trim()
        .isLength({ min: 3, max: 30 })
        .matches(/^[a-zA-Z0-9_]+$/)
        .withMessage('username must be 3-30 characters using letters, numbers, or underscores'),
    body('email')
        .exists({ checkFalsy: true })
        .isString()
        .trim()
        .toLowerCase()
        .isEmail()
        .withMessage('email must be a valid email address'),
    body('password')
        .exists({ checkFalsy: true })
        .isString()
        .isLength({ min: 8, max: 72 })
        .withMessage('password must be between 8 and 72 characters'),
];

const loginRules = [
    body('username')
        .optional({ checkFalsy: true })
        .isString()
        .trim()
        .isLength({ min: 1, max: 30 })
        .withMessage('username must be between 1 and 30 characters'),
    body('email')
        .optional({ checkFalsy: true })
        .isString()
        .trim()
        .toLowerCase()
        .isEmail()
        .withMessage('email must be a valid email address'),
    body('password')
        .exists({ checkFalsy: true })
        .isString()
        .notEmpty()
        .isLength({ max: 72 })
        .withMessage('password is required'),
    (req, res, next) => {
        const hasUsername = typeof req.body.username === 'string' && req.body.username.trim().length > 0;
        const hasEmail = typeof req.body.email === 'string' && req.body.email.trim().length > 0;

        if (!hasUsername && !hasEmail) {
            return next(new HttpError(422, 'Validation failed', [{
                field: 'username',
                message: 'provide either username or email',
            }]));
        }

        return next();
    },
];

module.exports = { registerRules, loginRules };