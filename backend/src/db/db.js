const mongoose = require('mongoose');
const { config } = require('../config/env');

async function connectDB() {
    await mongoose.connect(config.mongoUri, {
        serverSelectionTimeoutMS: 10000,
    });
    console.log('MongoDB connected successfully');
}

module.exports = connectDB;