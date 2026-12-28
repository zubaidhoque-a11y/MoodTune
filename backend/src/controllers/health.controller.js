const mongoose = require('mongoose');

const getHealth = (req, res) => {
    const readyState = mongoose.connection.readyState;
    const database = readyState === 1 ? 'connected' : readyState === 2 ? 'connecting' : 'disconnected';

    if (readyState !== 1) {
        return res.status(503).json({
            status: 'degraded',
            database,
        });
    }

    return res.status(200).json({
        status: 'ok',
        database,
        uptime: Math.round(process.uptime()),
    });
};

module.exports = { getHealth };