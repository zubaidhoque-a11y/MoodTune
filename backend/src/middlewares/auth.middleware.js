const jwt = require('jsonwebtoken');

async function authArtist(req, res, next) {
    const token = req.cookies.token;

    if (!token) {
        return res.status(401).json({ message: 'Unauthorized' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        if (decoded.role !== 'artist') {
            return res.status(403).json({ message: 'You dont have permission to access this resource' });
        }

        req.user = decoded;

        next();
    } 
    catch (error) {
        console.error(error);
        return res.status(401).json({message: 'Error verifying token'})

    }
}


async function authUser(req, res, next) {
    const token = req.cookies.token;

    if (!token) {
        return res.status(401).json({ message: 'Unauthorized' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        if (decoded.role !== 'user') {
            return res.status(403).json({ message: 'You dont have access'});
        }

        req.user = decoded;
        next();
    } 
    catch (error) {
        console.error(error);
        return res.status(401).json({message: 'Error verifying token'})

    }
}



module.exports = {authArtist, authUser};