const { body, param, query } = require('express-validator');
const { HttpError } = require('../utils/httpError');

const isObjectIdString = (value) => /^[0-9a-fA-F]{24}$/.test(String(value));

const objectIdParam = (field) => param(field)
    .custom((value) => isObjectIdString(value))
    .withMessage(`${field} must be a valid MongoDB ObjectId`);

const validateMusicsArray = (field, required) => {
    const chain = required ? body(field) : body(field).optional();

    return chain
        .isArray({ min: required ? 1 : 1, max: 50 })
        .withMessage(`${field} must be an array containing between ${required ? 1 : 1} and 50 music IDs`)
        .custom((value) => {
            if (!Array.isArray(value)) {
                throw new Error(`${field} must be an array`);
            }

            const ids = value.map((id) => String(id));

            if (new Set(ids).size !== ids.length) {
                throw new Error(`${field} contains duplicate music IDs`);
            }

            if (!ids.every(isObjectIdString)) {
                throw new Error(`Every item in ${field} must be a valid MongoDB ObjectId`);
            }

            return true;
        });
};

const paginationRules = [
    query('page')
        .optional()
        .isInt({ min: 1, max: 10000 })
        .withMessage('page must be a positive integer')
        .toInt(),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('limit must be between 1 and 100')
        .toInt(),
];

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

const musicUploadRules = [
    body('title')
        .exists({ checkFalsy: true })
        .isString()
        .trim()
        .isLength({ min: 1, max: 120 })
        .withMessage('music title is required and must be between 1 and 120 characters'),
];

const filePresent = (req, res, next) => {
    if (!req.file) {
        return next(new HttpError(422, 'Music file is required'));
    }

    return next();
};

const createAlbumRules = [
    body('title')
        .exists({ checkFalsy: true })
        .isString()
        .trim()
        .isLength({ min: 1, max: 120 })
        .withMessage('album title is required and must be between 1 and 120 characters'),
    validateMusicsArray('musics', true),
];

const updateAlbumRules = [
    body('title').optional()
        .isString()
        .trim()
        .isLength({ min: 1, max: 120 })
        .withMessage('album title must be between 1 and 120 characters'),
    validateMusicsArray('musics', false),
    (req, res, next) => {
        if (req.body.title === undefined && req.body.musics === undefined) {
            return next(new HttpError(422, 'Validation failed', [{
                field: 'album',
                message: 'provide at least one of title or musics',
            }]));
        }

        return next();
    },
];

const searchRules = [
    query('q')
        .exists({ checkFalsy: true })
        .isString()
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage('q is required and must be between 1 and 100 characters'),
    ...paginationRules,
];

const musicIdParam = objectIdParam('musicId');
const albumIdParam = objectIdParam('albumId');
const artistIdParam = objectIdParam('artistId');

module.exports = {
    registerRules,
    loginRules,
    musicUploadRules,
    filePresent,
    createAlbumRules,
    updateAlbumRules,
    searchRules,
    paginationRules,
    musicIdParam,
    albumIdParam,
    artistIdParam,
    isObjectIdString,
};