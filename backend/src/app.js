const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { config } = require('./config/env');
const { authLimiter } = require('./middlewares/rateLimit');
const authRoutes = require('./routes/auth.routes');
const musicRoutes = require('./routes/music.routes');
const healthRoutes = require('./routes/health.routes');
const notFound = require('./middlewares/notFound');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (config.corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
    },
    credentials: true,
}));
app.use(express.json({ limit: config.bodyLimit }));
app.use(cookieParser());

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/music', musicRoutes);
app.use('/api/health', healthRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;