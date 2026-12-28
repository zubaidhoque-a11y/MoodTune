const Album = require('../models/album.model');
const Music = require('../models/music.model');
const { forbidden, notFound, validationError } = require('../utils/httpError');
const { toPublicAlbum } = require('../utils/responses');

const assertMusicsBelongToArtist = async (musicIds, artistId) => {
    const ids = [...new Set(musicIds.map(String))];
    const musics = await Music.find({ _id: { $in: ids } }).select('_id artist').lean();

    if (musics.length !== ids.length) {
        throw validationError([{
            field: 'musics',
            message: 'One or more music IDs do not exist',
        }]);
    }

    const foreignMusic = musics.filter((music) => String(music.artist) !== String(artistId));

    if (foreignMusic.length > 0) {
        throw forbidden('You can only add your own music to an album');
    }
};

const removeMusicFromAlbums = async (musicId) => {
    await Album.updateMany({ musics: musicId }, { $pull: { musics: musicId } });
};

const createAlbum = async ({ title, musics, artistId }) => {
    await assertMusicsBelongToArtist(musics, artistId);

    const album = await Album.create({ title, musics, artist: artistId });

    return Album.findById(album._id)
        .populate('artist', 'username email')
        .populate('musics', 'title uri')
        .lean();
};

const updateAlbum = async (albumId, artistId, updates) => {
    const album = await Album.findById(albumId);

    if (!album) throw notFound('Album not found');
    if (String(album.artist) !== String(artistId)) throw forbidden();

    if (updates.musics) {
        await assertMusicsBelongToArtist(updates.musics, artistId);
    }

    if (updates.title !== undefined) album.title = updates.title;
    if (updates.musics !== undefined) album.musics = updates.musics;

    await album.save();

    return Album.findById(album._id)
        .populate('artist', 'username email')
        .populate('musics', 'title uri')
        .lean();
};

const deleteAlbum = async (albumId, artistId) => {
    const album = await Album.findById(albumId);

    if (!album) throw notFound('Album not found');
    if (String(album.artist) !== String(artistId)) throw forbidden();

    await Album.deleteOne({ _id: albumId });
    return album;
};

const listAlbums = async ({ filter, page, limit }) => {
    const skip = (page - 1) * limit;

    const [albums, total] = await Promise.all([
        Album.find(filter)
            .populate('artist', 'username email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Album.countDocuments(filter),
    ]);

    return {
        albums: albums.map((album) => toPublicAlbum(album)),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 0,
    };
};

const getAlbumById = async (albumId) => {
    const album = await Album.findById(albumId)
        .populate('artist', 'username email')
        .populate('musics', 'title uri')
        .lean();

    if (!album) throw notFound('Album not found');

    return toPublicAlbum(album, { populateMusics: true });
};

const listArtistAlbums = async ({ artistId, page, limit }) => listAlbums({
    filter: { artist: artistId },
    page,
    limit,
});

module.exports = {
    assertMusicsBelongToArtist,
    removeMusicFromAlbums,
    createAlbum,
    updateAlbum,
    deleteAlbum,
    listAlbums,
    getAlbumById,
    listArtistAlbums,
};