const crypto = require('crypto');
const path = require('path');
const { ImageKit } = require('@imagekit/nodejs');
const { config } = require('../config/env');
const { HttpError } = require('../utils/httpError');

const imagekit = config.imagekit.privateKey
    ? new ImageKit({ privateKey: config.imagekit.privateKey })
    : null;

const getExtension = (originalName) => {
    const extension = path.extname(originalName || '').toLowerCase();
    return extension.length > 1 && extension.length <= 10 ? extension : '.bin';
};

const uploadAudio = async (buffer, originalName) => {
    if (!imagekit) {
        throw new HttpError(500, 'ImageKit is not configured');
    }

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new HttpError(400, 'Uploaded file is empty');
    }

    const fileName = `${crypto.randomUUID()}${getExtension(originalName)}`;

    try {
        const result = await imagekit.files.upload({
            file: buffer,
            fileName,
            folder: config.imagekit.folder,
        });

        if (!result || !result.url) {
            throw new Error('ImageKit response did not include a file URL');
        }

        return {
            url: result.url,
            fileId: result.fileId || null,
        };
    } catch (error) {
        if (error instanceof HttpError) throw error;
        throw new HttpError(502, 'Failed to upload music to storage');
    }
};

const deleteImageKitFile = async (fileId) => {
    if (!fileId) return;

    if (!imagekit) {
        throw new HttpError(500, 'ImageKit is not configured');
    }

    try {
        await imagekit.files.delete(fileId);
    } catch (error) {
        if (error && error.status === 404) return;
        throw new HttpError(502, 'Failed to delete music from storage');
    }
};

module.exports = { uploadAudio, deleteImageKitFile };