const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');

const MONGOD_PATH = process.env.MONGOD_PATH || '/Users/jubaidhoque/mongodb-macos-aarch64--9.0.8/bin/mongod';

const startMongo = async () => {
    if (!fs.existsSync(MONGOD_PATH)) {
        throw new Error(`mongod not found at ${MONGOD_PATH}. Set MONGOD_PATH to override.`);
    }

    const dbpath = path.join(os.tmpdir(), `moodtune-test-${Date.now()}`);
    fs.mkdirSync(dbpath, { recursive: true });

    const port = 27019;
    const logpath = path.join(dbpath, 'mongod.log');
    const proc = spawn(MONGOD_PATH, [
        '--dbpath', dbpath,
        '--port', String(port),
        '--bind_ip', '127.0.0.1',
        '--logpath', logpath,
    ], { stdio: 'ignore' });
    proc.unref();

    const uri = `mongodb://127.0.0.1:${port}/moodtune_test`;

    let attempts = 0;
    while (attempts < 100) {
        try {
            await mongoose.connect(uri, { serverSelectionTimeoutMS: 1000 });
            await mongoose.disconnect();
            break;
        } catch (error) {
            await new Promise((resolve) => setTimeout(resolve, 200));
            attempts += 1;
        }
    }

    if (attempts >= 100) {
        try { proc.kill('SIGTERM'); } catch (error) {}
        throw new Error('mongod did not become ready');
    }

    return {
        uri,
        stop: async () => {
            try { proc.kill('SIGTERM'); } catch (error) {}
            await new Promise((resolve) => setTimeout(resolve, 500));
        },
    };
};

module.exports = { startMongo };