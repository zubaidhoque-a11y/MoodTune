const musicModel = require('../models/music.model');
const albumModel = require('../models/album.model');
const { uploadImage } = require('../services/storage.service');
const jwt = require('jsonwebtoken');

async function createModel(req, res) {
        const token = req.cookies.token;
        const { title } = req.body;
        const file = req.file;

        if (!file) {
            return res.status(400).json({
                message: 'Music file is required'
            });
        }

        const result = await uploadImage(
            file.buffer.toString('base64')
        );

        const music = await musicModel.create({
            uri: result.url,
            title,
            artist: req.user.id
        });

        return res.status(201).json({
            message: 'Music created successfully',
            music: {
                id: music.id,
                uri: music.uri,
                title: music.title,
                artist: music.artist
            }
        });

}

async function createAlbum(req, res) {
        const token = req.cookies.token;

        const { title, musics } = req.body;

        const album = await albumModel.create({
            title,
            musics: musics,
            artist: req.user.id
        });

        return res.status(201).json({
            message: 'Album created successfully',
            album: {
                id: album.id,
                title: album.title,
                musics: album.musics,
                artist: album.artist
            }
        });
}


async function getAllMusics(req, res) {
    const musics = await musicModel.find().populate('artist', 'username email');
    res.status(200).json({
        message: 'Musics fetched successfully',
        musics: musics
    })
}
async function getAllAlbums(req, res) {
    const albums = await albumModel
    .find()
    .limit(2)
    .select('title artist').populate ('artist', 'username email');
    res.status(200).json({
        message: 'Albums fetched successfully',
        albums: albums
    })
}

async function getAlbumById(req, res) {
    const albumId = req.params.albumId;

    const album = await albumModel.findById(albumId).populate('musics', 'title uri').populate('artist', 'username email');

    if (!album) {
        return res.status(404).json({
            message: 'Album not found'
        });
    }

    res.status(200).json({
        message: 'Album fetched successfully',
        album: album
    });
}


module.exports = { createModel, createAlbum, getAllMusics, getAllAlbums ,getAlbumById};
