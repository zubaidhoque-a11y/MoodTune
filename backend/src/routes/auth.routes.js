const express = require('express');
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const { runValidation } = require('../middlewares/validate');
const { loginLimiter } = require('../middlewares/rateLimit');
const { registerRules, loginRules } = require('../validators/auth.validators');

const router = express.Router();

router.post('/register', runValidation(registerRules), authController.registerUser);
router.post('/login', loginLimiter, runValidation(loginRules), authController.loginUser);
router.post('/logout', authController.logoutUser);
router.get('/me', authenticate, authController.getCurrentUser);

module.exports = router;