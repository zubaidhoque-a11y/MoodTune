require('dotenv').config({ quiet: true });

const http = require('http');
const mongoose = require('mongoose');
const app = require('./src/app');
const connectDB = require('./src/db/db');
const { config } = require('./src/config/env');

const start = async () => {
    try {
        await connectDB();

        const server = http.createServer(app);

        server.on('error', (error) => {
            console.error('Server error:', error.message);
            process.exit(1);
        });

        server.listen(config.port, () => {
            console.log(`Server is running on port ${config.port}`);
        });

        const shutdown = (signal) => {
            console.log(`${signal} received. Shutting down...`);

            const forceExit = setTimeout(() => process.exit(1), 10000);
            forceExit.unref();

            server.close(async () => {
                await mongoose.connection.close();
                clearTimeout(forceExit);
                process.exit(0);
            });
        };

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
    } catch (error) {
        console.error('Failed to start server:', error.message);
        process.exit(1);
    }
};

start();