const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const { config } = require('../config/env');
const { toPublicUser } = require('../utils/user');
const { HttpError, unauthorized } = require('../utils/httpError');
const { escapeRegex } = require('../utils/strings');

const signToken = (user) => {
    const token = jwt.sign(
        { id: user._id.toString(), role: user.role },
        config.jwtSecret,
        { expiresIn: config.jwtExpiresIn, algorithm: 'HS256' },
    );

    return { token, cookieOptions: { ...config.cookie, maxAge: config.jwtExpiresInMs } };
};

const registerUser = async (req, res) => {
    const { username, email, password } = req.body;

    const existingUser = await User.findOne({
        $or: [
            { username },
            { email: new RegExp(`^${escapeRegex(email)}$`, 'i') },
        ],
    }).select('_id');

    if (existingUser) {
        throw new HttpError(409, 'Username or email already exists');
    }

    let user;
    try {
        user = await User.create({
            username,
            email,
            password: await bcrypt.hash(password, 12),
            role: 'user',
        });
    } catch (error) {
        if (error.code === 11000) {
            throw new HttpError(409, 'Username or email already exists');
        }
        throw error;
    }

    const { token, cookieOptions } = signToken(user);
    res.cookie('token', token, cookieOptions);

    res.status(201).json({
        message: 'User registered successfully',
        user: toPublicUser(user),
    });
};

const loginUser = async (req, res) => {
    const { username, email, password } = req.body;
    const query = [];

    if (username) query.push({ username });
    if (email) query.push({ email: new RegExp(`^${escapeRegex(email.toLowerCase())}$`, 'i') });

    const user = await User.findOne({ $or: query }).select('+password');

    if (!user) {
        throw unauthorized('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
        throw unauthorized('Invalid credentials');
    }

    const { token, cookieOptions } = signToken(user);
    res.cookie('token', token, cookieOptions);

    res.status(200).json({
        message: 'User logged in successfully',
        user: toPublicUser(user),
    });
};

const logoutUser = (req, res) => {
    res.clearCookie('token', config.cookie);
    res.status(200).json({ message: 'User logged out successfully' });
};

const getCurrentUser = async (req, res) => {
    const user = await User.findById(req.user.id).select('-password').lean();

    if (!user) {
        throw unauthorized('User no longer exists');
    }

    res.status(200).json({
        message: 'User fetched successfully',
        user: toPublicUser(user),
    });
};

module.exports = { registerUser, loginUser, logoutUser, getCurrentUser };