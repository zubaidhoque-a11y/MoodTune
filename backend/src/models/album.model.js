const mongoose = require('mongoose');

const albumSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 120,
    },
    musics: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'music',
    }],
    artist: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'user',
        required: true,
    },
}, {
    timestamps: true,
});

albumSchema.index({ artist: 1, createdAt: -1 });
albumSchema.index({ title: 1 });

module.exports = mongoose.model('album', albumSchema);