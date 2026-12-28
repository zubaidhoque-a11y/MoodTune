const path = require('path');
const express = require('express');
const multer = require('multer');
const musicController = require('../controllers/music.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { runValidation } = require('../middlewares/validate');
const { config } = require('../config/env');
const { HttpError } = require('../utils/httpError');
const {
    musicUploadRules,
    filePresent,
    createAlbumRules,
    updateAlbumRules,
    searchRules,
    paginationRules,
    musicIdParam,
    albumIdParam,
    artistIdParam,
} = require('../validators/music.validators');

const allowedExtensions = new Set(['.mp3', '.m4a', '.aac', '.wav', '.flac', '.ogg', '.oga', '.webm']);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: config.upload.maxSizeBytes,
        files: 1,
    },
    fileFilter: (req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const mimeType = file.mimetype.toLowerCase();

        if (!config.upload.allowedMimeTypes.includes(mimeType) || !allowedExtensions.has(extension)) {
            return callback(new HttpError(415, 'Unsupported audio format. Allowed formats: MP3, M4A, AAC, WAV, FLAC, OGG, WebM'));
        }

        return callback(null, true);
    },
});

const router = express.Router();

router.post('/upload',
    authenticate,
    authorize('artist'),
    upload.single('music'),
    runValidation([...musicUploadRules, filePresent]),
    musicController.createMusic);

router.post('/album',
    authenticate,
    authorize('artist'),
    runValidation(createAlbumRules),
    musicController.createAlbum);

router.get('/search',
    authenticate,
    runValidation(searchRules),
    musicController.searchMusic);

router.get('/artist/:artistId/albums',
    authenticate,
    runValidation([artistIdParam, ...paginationRules]),
    musicController.getArtistAlbums);

router.get('/artist/:artistId',
    authenticate,
    runValidation([artistIdParam, ...paginationRules]),
    musicController.getArtistMusic);

router.get('/albums',
    authenticate,
    runValidation(paginationRules),
    musicController.getAlbums);

router.get('/albums/:albumId',
    authenticate,
    runValidation([albumIdParam]),
    musicController.getAlbumById);

router.put('/albums/:albumId',
    authenticate,
    authorize('artist'),
    runValidation([albumIdParam, ...updateAlbumRules]),
    musicController.updateAlbum);

router.delete('/albums/:albumId',
    authenticate,
    authorize('artist'),
    runValidation([albumIdParam]),
    musicController.deleteAlbum);

router.get('/',
    authenticate,
    runValidation(paginationRules),
    musicController.getMusics);

router.get('/:musicId',
    authenticate,
    runValidation([musicIdParam]),
    musicController.getMusicById);

router.delete('/:musicId',
    authenticate,
    authorize('artist'),
    runValidation([musicIdParam]),
    musicController.deleteMusic);

module.exports = router;