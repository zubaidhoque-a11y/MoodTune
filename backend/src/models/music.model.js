const mongoose = require('mongoose');

const musicSchema = new mongoose.Schema({
    uri: {
        type: String,
        required: true,
        trim: true,
    },
    title: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 120,
    },
    artist: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'user',
        required: true,
    },
    imagekitFileId: {
        type: String,
        default: null,
    },
    mimeType: {
        type: String,
        default: null,
    },
    size: {
        type: Number,
        default: null,
    },
    originalName: {
        type: String,
        default: null,
    },
}, {
    timestamps: true,
});

musicSchema.index({ artist: 1, createdAt: -1 });
musicSchema.index({ title: 1 });

module.exports = mongoose.model('music', musicSchema);