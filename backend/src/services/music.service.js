const Music = require('../models/music.model');
const { HttpError, forbidden, notFound } = require('../utils/httpError');
const { toPublicMusic } = require('../utils/responses');
const storage = require('./storage.service');
const { removeMusicFromAlbums } = require('./album.service');

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const listMusics = async ({ filter = {}, page, limit }) => {
    const skip = (page - 1) * limit;

    const [musics, total] = await Promise.all([
        Music.find(filter)
            .populate('artist', 'username email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Music.countDocuments(filter),
    ]);

    return {
        musics: musics.map(toPublicMusic),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 0,
    };
};

const getMusicById = async (musicId) => {
    const music = await Music.findById(musicId)
        .populate('artist', 'username email')
        .lean();

    if (!music) throw notFound('Music not found');

    return toPublicMusic(music);
};

const searchMusic = async ({ keyword, page, limit }) => listMusics({
    filter: { title: { $regex: escapeRegExp(keyword), $options: 'i' } },
    page,
    limit,
});

const listArtistMusic = async ({ artistId, page, limit }) => listMusics({
    filter: { artist: artistId },
    page,
    limit,
});

const deleteMusic = async (musicId, artistId) => {
    const music = await Music.findById(musicId).lean();

    if (!music) throw notFound('Music not found');
    if (String(music.artist) !== String(artistId)) {
        throw forbidden('You can only delete your own music');
    }

    if (music.imagekitFileId) {
        try {
            await storage.deleteImageKitFile(music.imagekitFileId);
        } catch (error) {
            throw new HttpError(502, 'Failed to delete music from storage; the music record was not deleted');
        }
    }

    await removeMusicFromAlbums(music._id);
    await Music.deleteOne({ _id: music._id });

    return music;
};

module.exports = {
    listMusics,
    getMusicById,
    searchMusic,
    listArtistMusic,
    deleteMusic,
};