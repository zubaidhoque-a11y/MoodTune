const Music = require('../models/music.model');
const storage = require('../services/storage.service');
const albumService = require('../services/album.service');
const musicService = require('../services/music.service');
const { getPagination } = require('../utils/pagination');
const { toPublicMusic, toPublicAlbum } = require('../utils/responses');

const createMusic = async (req, res) => {
    const uploaded = await storage.uploadAudio(req.file.buffer, req.file.originalname);

    try {
        const music = await Music.create({
            uri: uploaded.url,
            title: req.body.title,
            artist: req.user.id,
            imagekitFileId: uploaded.fileId,
            mimeType: req.file.mimetype,
            size: req.file.size,
            originalName: req.file.originalname,
        });

        const savedMusic = await Music.findById(music._id)
            .populate('artist', 'username email')
            .lean();

        return res.status(201).json({
            message: 'Music created successfully',
            music: toPublicMusic(savedMusic),
        });
    } catch (error) {
        try {
            await storage.deleteImageKitFile(uploaded.fileId);
        } catch (cleanupError) {
            console.error('Failed to clean up ImageKit upload after database error:', cleanupError.message);
        }
        throw error;
    }
};

const createAlbum = async (req, res) => {
    const album = await albumService.createAlbum({
        title: req.body.title,
        musics: req.body.musics.map(String),
        artistId: req.user.id,
    });

    res.status(201).json({
        message: 'Album created successfully',
        album: toPublicAlbum(album, { populateMusics: true }),
    });
};

const getMusics = async (req, res) => {
    const { page, limit } = getPagination(req.query);
    const result = await musicService.listMusics({ page, limit });

    res.status(200).json({
        message: 'Musics fetched successfully',
        musics: result.musics,
        pagination: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: result.totalPages,
        },
    });
};

const getMusicById = async (req, res) => {
    const music = await musicService.getMusicById(req.params.musicId);

    res.status(200).json({
        message: 'Music fetched successfully',
        music,
    });
};

const getAlbums = async (req, res) => {
    const { page, limit } = getPagination(req.query);
    const result = await albumService.listAlbums({ page, limit });

    res.status(200).json({
        message: 'Albums fetched successfully',
        albums: result.albums,
        pagination: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: result.totalPages,
        },
    });
};

const getAlbumById = async (req, res) => {
    const album = await albumService.getAlbumById(req.params.albumId);

    res.status(200).json({
        message: 'Album fetched successfully',
        album,
    });
};

const updateAlbum = async (req, res) => {
    const updates = {};

    if (req.body.title !== undefined) updates.title = req.body.title;
    if (req.body.musics !== undefined) updates.musics = req.body.musics.map(String);

    const album = await albumService.updateAlbum(req.params.albumId, req.user.id, updates);

    res.status(200).json({
        message: 'Album updated successfully',
        album: toPublicAlbum(album, { populateMusics: true }),
    });
};

const deleteAlbum = async (req, res) => {
    await albumService.deleteAlbum(req.params.albumId, req.user.id);

    res.status(200).json({
        message: 'Album deleted successfully',
        albumId: req.params.albumId,
    });
};

const deleteMusic = async (req, res) => {
    await musicService.deleteMusic(req.params.musicId, req.user.id);

    res.status(200).json({
        message: 'Music deleted successfully',
        musicId: req.params.musicId,
    });
};

const searchMusic = async (req, res) => {
    const { page, limit } = getPagination(req.query);
    const result = await musicService.searchMusic({
        keyword: req.query.q,
        page,
        limit,
    });

    res.status(200).json({
        message: 'Music search results fetched successfully',
        musics: result.musics,
        pagination: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: result.totalPages,
        },
    });
};

const getArtistMusic = async (req, res) => {
    const { page, limit } = getPagination(req.query);
    const result = await musicService.listArtistMusic({
        artistId: req.params.artistId,
        page,
        limit,
    });

    res.status(200).json({
        message: 'Artist music fetched successfully',
        musics: result.musics,
        pagination: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: result.totalPages,
        },
    });
};

const getArtistAlbums = async (req, res) => {
    const { page, limit } = getPagination(req.query);
    const result = await albumService.listArtistAlbums({
        artistId: req.params.artistId,
        page,
        limit,
    });

    res.status(200).json({
        message: 'Artist albums fetched successfully',
        albums: result.albums,
        pagination: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: result.totalPages,
        },
    });
};

module.exports = {
    createMusic,
    createAlbum,
    getMusics,
    getMusicById,
    getAlbums,
    getAlbumById,
    updateAlbum,
    deleteAlbum,
    deleteMusic,
    searchMusic,
    getArtistMusic,
    getArtistAlbums,
};