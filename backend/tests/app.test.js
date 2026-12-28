process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN = '1h';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.IMAGEKIT_PRIVATE_KEY = 'private_test_key';
process.env.MAX_UPLOAD_SIZE_MB = '1';

const assert = require('node:assert/strict');
const { test, suite, before, after, beforeEach } = require('node:test');

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Mock storage before app is loaded.
const storage = require('../src/services/storage.service');
storage.uploadAudio = async () => ({ url: 'https://cdn.example.com/audio.mp3', fileId: 'ik_test_file' });
storage.deleteImageKitFile = async () => {};

const User = require('../src/models/user.model');
const Music = require('../src/models/music.model');
const Album = require('../src/models/album.model');

const { startMongo } = require('./helpers/mongoServer');
const request = require('supertest');

let app;
let mongo;

const PASSWORD = 'Password123';

const unique = (prefix) => `${prefix}${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

const registerPayload = () => ({
    username: unique('user'),
    email: `${unique('mail')}@example.com`,
    password: PASSWORD,
});

const createUser = async ({ role = 'user', username, email, password = PASSWORD } = {}) => {
    const name = username || unique('user');
    const mail = email || `${name}@example.com`;
    return User.create({
        username: name,
        email: mail,
        password: await bcrypt.hash(password, 10),
        role,
    });
};

const register = async (agent, overrides = {}) => agent.post('/api/auth/register').send({
    ...registerPayload(),
    ...overrides,
});

const loginAgent = async (user, password = PASSWORD) => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({
        username: user.username,
        password,
    });
    return { agent, res };
};

const createArtist = async (overrides = {}) => {
    const user = await createUser({ role: 'artist', ...overrides });
    const { agent, res } = await loginAgent(user);
    assert.equal(res.status, 200);
    return { user, agent };
};

const uploadMusic = (agent, overrides = {}) => agent
    .post('/api/music/upload')
    .field('title', overrides.title !== undefined ? overrides.title : 'Song')
    .attach('music', Buffer.from(overrides.content || 'fake audio data'), {
        filename: overrides.filename || 'song.mp3',
        contentType: overrides.mimetype || 'audio/mpeg',
    });

const createMusic = async (agent, title = 'Song') => {
    const res = await uploadMusic(agent, { title });
    assert.equal(res.status, 201);
    return res.body.music;
};

const createAlbum = (agent, title, musicIds) => agent
    .post('/api/music/album')
    .send({ title, musics: musicIds });

before(async () => {
    mongo = await startMongo();
    process.env.MONGO_URI = mongo.uri;
    app = require('../src/app');
    await mongoose.connect(process.env.MONGO_URI);
    storage.uploadAudio = async () => ({ url: 'https://cdn.example.com/audio.mp3', fileId: 'ik_test_file' });
    storage.deleteImageKitFile = async () => {};
});

after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();
    storage.uploadAudio = async () => ({ url: 'https://cdn.example.com/audio.mp3', fileId: 'ik_test_file' });
    storage.deleteImageKitFile = async () => {};
});

suite('Application', () => {
    test('returns health status with database connectivity', async () => {
        const res = await request(app).get('/api/health');
        assert.equal(res.status, 200);
        assert.equal(res.body.status, 'ok');
        assert.equal(res.body.database, 'connected');
        assert.equal(res.body.mongoUri, undefined);
    });

    test('returns a JSON 404 for unknown routes', async () => {
        const res = await request(app).get('/api/does-not-exist');
        assert.equal(res.status, 404);
        assert.equal(res.body.message, 'Route not found');
    });

    test('returns 400 for malformed JSON', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .set('Content-Type', 'application/json')
            .send('{"bad":');
        assert.equal(res.status, 400);
        assert.equal(res.body.message, 'Invalid JSON payload');
    });

    test('allows configured CORS origins with credentials and blocks others', async () => {
        const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
        assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5173');
        assert.equal(allowed.headers['access-control-allow-credentials'], 'true');

        const blocked = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
        assert.equal(blocked.headers['access-control-allow-origin'], undefined);
    });
});

suite('Authentication', () => {
    test('registers a user with an HttpOnly cookie and never returns the password', async () => {
        const agent = request.agent(app);
        const payload = registerPayload();
        const res = await register(agent, payload);
        assert.equal(res.status, 201);
        assert.equal(res.body.message, 'User registered successfully');
        assert.equal(res.body.user.username, payload.username);
        assert.equal(res.body.user.email, payload.email);
        assert.equal(res.body.user.role, 'user');
        assert.equal(res.body.user.password, undefined);
        assert.ok(res.headers['set-cookie']);

        const dbUser = await User.findOne({ email: payload.email }).select('+password').lean();
        assert.notEqual(dbUser.password, PASSWORD);
        assert.ok(dbUser.password.startsWith('$2'));
    });

    test('trims usernames and lowercases emails on registration', async () => {
        const res = await request(app).post('/api/auth/register').send({
            username: '  trimmed_user  ',
            email: '  Mixed@Example.COM  ',
            password: PASSWORD,
        });
        assert.equal(res.status, 201);
        assert.equal(res.body.user.username, 'trimmed_user');
        assert.equal(res.body.user.email, 'mixed@example.com');
    });

    test('returns 409 for duplicate usernames and emails (case-insensitive email)', async () => {
        const first = await register(request.agent(app));
        const duplicateUsername = await register(request.agent(app), {
            username: first.body.user.username,
            email: `${unique('other')}@example.com`,
        });
        assert.equal(duplicateUsername.status, 409);
        const duplicateEmail = await register(request.agent(app), {
            username: unique('user'),
            email: first.body.user.email.toUpperCase(),
        });
        assert.equal(duplicateEmail.status, 409);
    });

    test('forces new registrations to the user role', async () => {
        const res = await register(request.agent(app), { role: 'artist' });
        assert.equal(res.status, 201);
        assert.equal(res.body.user.role, 'user');
        const dbUser = await User.findOne({ _id: res.body.user.id }).lean();
        assert.equal(dbUser.role, 'user');
    });

    test('rejects invalid registration inputs', async () => {
        const agent = request.agent(app);
        const shortUsername = await register(agent, { username: 'ab' });
        assert.equal(shortUsername.status, 422);
        const invalidUsername = await register(agent, { username: 'bad name!' });
        assert.equal(invalidUsername.status, 422);
        const invalidEmail = await register(agent, { email: 'not-an-email' });
        assert.equal(invalidEmail.status, 422);
        const shortPassword = await register(agent, { password: 'short' });
        assert.equal(shortPassword.status, 422);
        for (const r of [shortUsername, invalidEmail, shortPassword]) {
            assert.ok(r.body.errors.length > 0);
        }
    });

    test('logs in with a username and with an email, and rejects bad credentials', async () => {
        const registered = await register(request.agent(app));
        const user = registered.body.user;
        const byUsername = await request(app).post('/api/auth/login').send({ username: user.username, password: PASSWORD });
        assert.equal(byUsername.status, 200);
        const byEmail = await request(app).post('/api/auth/login').send({ email: user.email.toUpperCase(), password: PASSWORD });
        assert.equal(byEmail.status, 200);
        const wrongPassword = await request(app).post('/api/auth/login').send({ username: user.username, password: 'WrongPassword123' });
        assert.equal(wrongPassword.status, 401);
        assert.equal(wrongPassword.body.message, 'Invalid credentials');
        const unknown = await request(app).post('/api/auth/login').send({ username: 'no-such-user', password: PASSWORD });
        assert.equal(unknown.status, 401);
        const noIdentifier = await request(app).post('/api/auth/login').send({ password: PASSWORD });
        assert.equal(noIdentifier.status, 422);
    });

    test('logs out and clears the authentication cookie', async () => {
        const user = await createUser();
        const { agent } = await loginAgent(user);
        assert.equal((await agent.get('/api/auth/me')).status, 200);
        const logout = await agent.post('/api/auth/logout');
        assert.equal(logout.status, 200);
        assert.equal(logout.body.message, 'User logged out successfully');
        assert.equal((await agent.get('/api/auth/me')).status, 401);
    });

    test('returns public current-user data without the password', async () => {
        const user = await createUser();
        const { agent } = await loginAgent(user);
        const res = await agent.get('/api/auth/me');
        assert.equal(res.status, 200);
        assert.equal(res.body.user.id, user._id.toString());
        assert.equal(res.body.user.username, user.username);
        assert.equal(res.body.user.email, user.email);
        assert.equal(res.body.user.role, 'user');
        assert.equal(res.body.user.password, undefined);
    });

    test('rejects missing, malformed, expired, and invalid tokens', async () => {
        const user = await createUser();
        assert.equal((await request(app).get('/api/auth/me')).status, 401);
        assert.equal((await request(app).get('/api/auth/me').set('Authorization', 'Bearer not-a-jwt')).status, 401);

        const expired = jwt.sign(
            { id: user._id.toString(), role: 'user', exp: Math.floor(Date.now() / 1000) - 10 },
            process.env.JWT_SECRET,
            { algorithm: 'HS256' },
        );
        assert.equal((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`)).status, 401);

        const wrongSecret = jwt.sign(
            { id: user._id.toString(), role: 'user' },
            'another-secret-that-is-at-least-32-characters',
            { algorithm: 'HS256' },
        );
        assert.equal((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${wrongSecret}`)).status, 401);
    });

    test('allows browsing to users and artists but restricts uploads to artists', async () => {
        const user = await createUser({ role: 'user' });
        const artist = await createUser({ role: 'artist' });
        const userAgent = request.agent(app);
        const artistAgent = request.agent(app);
        assert.equal((await userAgent.post('/api/auth/login').send({ username: user.username, password: PASSWORD })).status, 200);
        assert.equal((await artistAgent.post('/api/auth/login').send({ username: artist.username, password: PASSWORD })).status, 200);

        assert.equal((await userAgent.get('/api/music')).status, 200);
        assert.equal((await artistAgent.get('/api/music')).status, 200);
        const userUpload = await userAgent.post('/api/music/upload')
            .field('title', 'Not an artist')
            .attach('music', Buffer.from('audio'), { filename: 'song.mp3', contentType: 'audio/mpeg' });
        assert.equal(userUpload.status, 403);
        const artistUpload = await artistAgent.post('/api/music/upload')
            .field('title', 'Artist track')
            .attach('music', Buffer.from('audio'), { filename: 'song.mp3', contentType: 'audio/mpeg' });
        assert.equal(artistUpload.status, 201);
    });
});

suite('Music', () => {
    test('uploads audio through ImageKit and stores metadata', async () => {
        const { user, agent } = await createArtist();
        const res = await uploadMusic(agent, { title: 'Night Drive' });
        assert.equal(res.status, 201);
        assert.equal(res.body.music.title, 'Night Drive');
        assert.equal(res.body.music.uri, 'https://cdn.example.com/audio.mp3');
        assert.equal(res.body.music.artist.id, user._id.toString());
        assert.equal(res.body.music.artist.username, user.username);

        const dbMusic = await Music.findById(res.body.music.id).lean();
        assert.equal(dbMusic.uri, 'https://cdn.example.com/audio.mp3');
        assert.equal(dbMusic.imagekitFileId, 'ik_test_file');
        assert.equal(dbMusic.artist.toString(), user._id.toString());
    });

    test('rejects an upload without a file', async () => {
        const { agent } = await createArtist();
        const res = await agent.post('/api/music/upload').field('title', 'No File');
        assert.equal(res.status, 422);
    });

    test('rejects unsupported audio formats', async () => {
        const { agent } = await createArtist();
        const res = await uploadMusic(agent, {
            filename: 'song.exe',
            mimetype: 'application/octet-stream',
            content: 'not audio',
        });
        assert.equal(res.status, 415);
    });

    test('rejects invalid music titles', async () => {
        const { agent } = await createArtist();
        const res = await uploadMusic(agent, { title: '' });
        assert.equal(res.status, 422);
    });

    test('returns 502 and stores nothing when ImageKit upload fails', async () => {
        const { agent } = await createArtist();
        storage.uploadAudio = async () => { const e = new Error('ImageKit unavailable'); e.status = 502; throw e; };
        const res = await uploadMusic(agent);
        assert.equal(res.status, 502);
        assert.equal(await Music.countDocuments(), 0);
        storage.uploadAudio = async () => ({ url: 'https://cdn.example.com/audio.mp3', fileId: 'ik_test_file' });
    });

    test('rejects uploads over the configured size limit', async () => {
        const { agent } = await createArtist();
        const res = await agent.post('/api/music/upload')
            .field('title', 'Large File')
            .attach('music', Buffer.alloc(2 * 1024 * 1024), {
                filename: 'large.mp3',
                contentType: 'audio/mpeg',
            });
        assert.equal(res.status, 413);
    });

    test('paginates music, populates artists, and validates pagination', async () => {
        const { agent } = await createArtist();
        const other = await createUser({ role: 'artist' });
        const otherAgent = request.agent(app);
        await otherAgent.post('/api/auth/login').send({ username: other.username, password: PASSWORD });

        await createMusic(agent, 'Song 1');
        await createMusic(agent, 'Song 2');
        await uploadMusic(otherAgent, { title: 'Song 3' });

        const res = await agent.get('/api/music?page=1&limit=2');
        assert.equal(res.status, 200);
        assert.equal(res.body.musics.length, 2);
        assert.equal(res.body.pagination.page, 1);
        assert.equal(res.body.pagination.limit, 2);
        assert.equal(res.body.pagination.total, 3);
        assert.equal(res.body.pagination.totalPages, 2);
        for (const music of res.body.musics) {
            assert.ok(music.artist.id);
        }
        assert.equal(JSON.stringify(res.body).includes('password'), false);

        assert.equal((await agent.get('/api/music?page=0')).status, 422);
        assert.equal((await agent.get('/api/music?limit=1000')).status, 422);
    });

    test('fetches a single music item and validates ids', async () => {
        const { agent } = await createArtist();
        const music = await createMusic(agent, 'Single');
        const ok = await agent.get(`/api/music/${music.id}`);
        assert.equal(ok.status, 200);
        assert.equal(ok.body.music.id, music.id);
        assert.equal(ok.body.music.title, 'Single');
        assert.equal((await agent.get('/api/music/not-an-id')).status, 422);
        assert.equal((await agent.get(`/api/music/${new mongoose.Types.ObjectId()}`)).status, 404);
    });

    test('deletes music, cleans up ImageKit, and removes album references', async () => {
        const { agent } = await createArtist();
        const music = await createMusic(agent, 'To Delete');
        const album = await createAlbum(agent, 'My Album', [music.id]);
        assert.equal(album.status, 201);

        const res = await agent.delete(`/api/music/${music.id}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.musicId, music.id);
        assert.equal(await Music.findById(music.id), null);

        const updatedAlbum = await Album.findById(album.body.album.id).lean();
        assert.equal(updatedAlbum.musics.length, 0);
    });

    test('prevents other artists and users from deleting music', async () => {
        const owner = await createArtist();
        const otherArtist = await createArtist();
        const user = await createUser({ role: 'user' });
        const music = await createMusic(owner.agent, 'Protected');

        const otherRes = await otherArtist.agent.delete(`/api/music/${music.id}`);
        assert.equal(otherRes.status, 403);

        const userAgent = request.agent(app);
        await userAgent.post('/api/auth/login').send({ username: user.username, password: PASSWORD });
        const userRes = await userAgent.delete(`/api/music/${music.id}`);
        assert.equal(userRes.status, 403);

        assert.notEqual(await Music.findById(music.id), null);
    });

    test('keeps the music record when remote deletion fails', async () => {
        const { agent } = await createArtist();
        const music = await createMusic(agent, 'Remote Fail');
        storage.deleteImageKitFile = async () => { throw new Error('remote failure'); };
        const res = await agent.delete(`/api/music/${music.id}`);
        assert.equal(res.status, 502);
        assert.notEqual(await Music.findById(music.id), null);
        storage.deleteImageKitFile = async () => {};
    });

    test('validates delete ids and missing music', async () => {
        const { agent } = await createArtist();
        assert.equal((await agent.delete('/api/music/not-an-id')).status, 422);
        assert.equal((await agent.delete(`/api/music/${new mongoose.Types.ObjectId()}`)).status, 404);
    });

    test('searches music by title, escapes regex input, and paginates', async () => {
        const { agent } = await createArtist();
        await createMusic(agent, 'Acoustic Love');
        await createMusic(agent, 'Rock Anthem');
        await createMusic(agent, 'AXB');

        const result = await agent.get('/api/music/search').query({ q: 'rock', page: 1, limit: 10 });
        assert.equal(result.status, 200);
        assert.equal(result.body.musics.length, 1);
        assert.equal(result.body.musics[0].title, 'Rock Anthem');
        assert.equal(result.body.pagination.total, 1);

        const literalDot = await agent.get('/api/music/search').query({ q: 'a.b' });
        assert.equal(literalDot.status, 200);
        assert.equal(literalDot.body.musics.length, 0);

        assert.equal((await agent.get('/api/music/search').query({ q: '' })).status, 422);
        assert.equal((await agent.get('/api/music/search').query({ q: 'rock', page: 0 })).status, 422);
    });

    test('lists music and albums by artist with pagination', async () => {
        const artist = await createArtist();
        const other = await createArtist();

        await createMusic(artist.agent, 'A1');
        await createMusic(artist.agent, 'A2');
        await createMusic(other.agent, 'B1');

        const res = await artist.agent.get(`/api/music/artist/${artist.user._id}?page=1&limit=1`);
        assert.equal(res.status, 200);
        assert.equal(res.body.pagination.total, 2);
        assert.equal(res.body.musics.length, 1);
        assert.equal(res.body.musics[0].artist.id, artist.user._id.toString());

        const albumsRes = await artist.agent.get(`/api/music/artist/${artist.user._id}/albums`);
        assert.equal(albumsRes.status, 200);
        assert.deepEqual(albumsRes.body.albums, []);

        await createAlbum(artist.agent, 'Artist Album', [res.body.musics[0].id]);
        const albumsWithData = await artist.agent.get(`/api/music/artist/${artist.user._id}/albums`);
        assert.equal(albumsWithData.body.albums.length, 1);
        assert.equal(albumsWithData.body.albums[0].title, 'Artist Album');

        assert.equal((await artist.agent.get('/api/music/artist/not-an-id')).status, 422);
        const emptyAlbums = await artist.agent.get(`/api/music/artist/${new mongoose.Types.ObjectId()}/albums`);
        assert.equal(emptyAlbums.status, 200);
        assert.deepEqual(emptyAlbums.body.albums, []);
    });
});

suite('Albums', () => {
    test('creates an album with owned music', async () => {
        const { user, agent } = await createArtist();
        const m1 = await createMusic(agent, 'M1');
        const m2 = await createMusic(agent, 'M2');

        const res = await createAlbum(agent, 'Album One', [m1.id, m2.id]);
        assert.equal(res.status, 201);
        assert.equal(res.body.message, 'Album created successfully');
        assert.equal(res.body.album.title, 'Album One');
        assert.equal(res.body.album.artist.id, user._id.toString());
        assert.equal(res.body.album.musics.length, 2);
        const ids = res.body.album.musics.map((m) => m.id).sort();
        assert.deepEqual(ids, [m1.id, m2.id].sort());

        const dbAlbum = await Album.findById(res.body.album.id).lean();
        assert.equal(dbAlbum.artist.toString(), user._id.toString());
        assert.equal(dbAlbum.musics.length, 2);
    });

    test('validates album inputs and music ownership', async () => {
        const { agent } = await createArtist();
        const other = await createArtist();
        const own = await createMusic(agent, 'Own');
        const foreign = await createMusic(other.agent, 'Foreign');

        const cases = [
            [{ title: '', musics: [own.id] }, 422],
            [{ title: 'Valid', musics: [] }, 422],
            [{ title: 'Valid', musics: [own.id, own.id] }, 422],
            [{ title: 'Valid', musics: ['not-an-id'] }, 422],
            [{ title: 'Valid', musics: [new mongoose.Types.ObjectId().toString()] }, 422],
            [{ title: 'Valid', musics: [foreign.id] }, 403],
        ];

        for (const [payload, status] of cases) {
            const res = await agent.post('/api/music/album').send(payload);
            assert.equal(res.status, status);
        }
    });

    test('prevents users from creating albums', async () => {
        const user = await createUser({ role: 'user' });
        const agent = request.agent(app);
        await agent.post('/api/auth/login').send({ username: user.username, password: PASSWORD });

        const res = await agent.post('/api/music/album').send({ title: 'User Album', musics: [] });
        assert.equal(res.status, 403);
    });

    test('paginates albums without a hardcoded limit', async () => {
        const { agent } = await createArtist();
        const music = await createMusic(agent, 'Shared');

        for (let i = 0; i < 3; i += 1) {
            await createAlbum(agent, `Album ${i}`, [music.id]);
        }

        const res = await agent.get('/api/music/albums');
        assert.equal(res.status, 200);
        assert.equal(res.body.pagination.total, 3);
        assert.equal(res.body.albums.length, 3);

        const page = await agent.get('/api/music/albums?page=1&limit=2');
        assert.equal(page.body.albums.length, 2);
        assert.equal(page.body.pagination.total, 3);
        assert.equal(page.body.pagination.totalPages, 2);
    });

    test('fetches album details with musics and artist', async () => {
        const { user, agent } = await createArtist();
        const m1 = await createMusic(agent, 'M1');
        const m2 = await createMusic(agent, 'M2');
        const created = await createAlbum(agent, 'Details', [m1.id, m2.id]);

        const res = await agent.get(`/api/music/albums/${created.body.album.id}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.album.title, 'Details');
        assert.equal(res.body.album.musics.length, 2);
        assert.equal(res.body.album.musics[0].title, 'M1');
        assert.ok(res.body.album.musics[0].uri);
        assert.equal(res.body.album.artist.id, user._id.toString());

        assert.equal((await agent.get('/api/music/albums/not-an-id')).status, 422);
        assert.equal((await agent.get(`/api/music/albums/${new mongoose.Types.ObjectId()}`)).status, 404);
    });

    test('updates an album only for its owner', async () => {
        const { agent } = await createArtist();
        const other = await createArtist();
        const m1 = await createMusic(agent, 'M1');
        const m2 = await createMusic(agent, 'M2');
        const foreign = await createMusic(other.agent, 'Foreign');
        const created = await createAlbum(agent, 'Old Name', [m1.id]);
        const albumId = created.body.album.id;

        const ok = await agent.put(`/api/music/albums/${albumId}`).send({ title: 'New Name', musics: [m2.id] });
        assert.equal(ok.status, 200);
        assert.equal(ok.body.album.title, 'New Name');
        assert.deepEqual(ok.body.album.musics.map((m) => m.id), [m2.id]);

        const forbidden = await other.agent.put(`/api/music/albums/${albumId}`).send({ title: 'Hacked' });
        assert.equal(forbidden.status, 403);
        const dbAlbum = await Album.findById(albumId).lean();
        assert.equal(dbAlbum.title, 'New Name');

        assert.equal((await agent.put(`/api/music/albums/${albumId}`).send({ title: '' })).status, 422);
        assert.equal((await agent.put(`/api/music/albums/${albumId}`).send({ musics: [foreign.id] })).status, 403);
        assert.equal((await agent.put(`/api/music/albums/${albumId}`).send({ musics: [new mongoose.Types.ObjectId().toString()] })).status, 422);
        assert.equal((await agent.put(`/api/music/albums/${albumId}`).send({})).status, 422);
        assert.equal((await agent.put(`/api/music/albums/${new mongoose.Types.ObjectId()}`).send({ title: 'X' })).status, 404);
        assert.equal((await agent.put('/api/music/albums/not-an-id').send({ title: 'X' })).status, 422);
    });

    test('deletes an album only for its owner', async () => {
        const { agent } = await createArtist();
        const other = await createArtist();
        const music = await createMusic(agent, 'M');
        const created = await createAlbum(agent, 'Delete Me', [music.id]);
        const albumId = created.body.album.id;

        assert.equal((await other.agent.delete(`/api/music/albums/${albumId}`)).status, 403);
        assert.notEqual(await Album.findById(albumId), null);

        assert.equal((await agent.delete(`/api/music/albums/${albumId}`)).status, 200);
        assert.equal(await Album.findById(albumId), null);
        assert.equal((await agent.delete(`/api/music/albums/${albumId}`)).status, 404);
    });

    test('lists only the requested artist albums', async () => {
        const artist = await createArtist();
        const other = await createArtist();
        const m1 = await createMusic(artist.agent, 'AM');
        const m2 = await createMusic(other.agent, 'OM');

        await createAlbum(artist.agent, 'A1', [m1.id]);
        await createAlbum(other.agent, 'O1', [m2.id]);

        const res = await artist.agent.get(`/api/music/artist/${artist.user._id}/albums`);
        assert.equal(res.status, 200);
        assert.equal(res.body.pagination.total, 1);
        assert.equal(res.body.albums.length, 1);
        assert.equal(res.body.albums[0].title, 'A1');
        assert.equal(res.body.albums[0].artist.id, artist.user._id.toString());
    });
});
