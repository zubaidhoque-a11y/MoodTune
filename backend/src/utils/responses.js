const toPublicArtist = (artist) => {
    if (!artist) return null;
    if (typeof artist === 'string') return artist;

    return {
        id: artist._id.toString(),
        username: artist.username,
        email: artist.email,
    };
};

const toPublicMusic = (music) => ({
    id: music._id.toString(),
    title: music.title,
    uri: music.uri,
    artist: toPublicArtist(music.artist),
    createdAt: music.createdAt,
    updatedAt: music.updatedAt,
});

const toPublicAlbum = (album, { populateMusics = false } = {}) => ({
    id: album._id.toString(),
    title: album.title,
    artist: toPublicArtist(album.artist),
    musics: populateMusics
        ? album.musics.map((music) => ({
            id: music._id.toString(),
            title: music.title,
            uri: music.uri,
        }))
        : album.musics.map((musicId) => musicId.toString()),
    createdAt: album.createdAt,
    updatedAt: album.updatedAt,
});

module.exports = { toPublicArtist, toPublicMusic, toPublicAlbum };