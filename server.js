const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const db = new DatabaseSync('videos.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    name_lower TEXT UNIQUE NOT NULL,
    email TEXT,
    occupation TEXT,
    fav_genres TEXT,
    password TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    genres TEXT NOT NULL,
    url TEXT NOT NULL,
    thumbnail TEXT,
    yt_id TEXT,
    user_id INTEGER NOT NULL,
    uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: 'change-me-in-real-project',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 24 * 7 }
}));

function validUrl(str) {
  try {
    const u = new URL(str);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

function ytIdFromUrl(link) {
  try {
    const u = new URL(link);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1);

    const v = u.searchParams.get('v');
    if (v) return v;

    const shorts = u.pathname.match(/\/shorts\/([^/?]+)/);
    if (shorts) return shorts[1];
    return null;
  }
   catch (e) {
    return null;
  }
}

function auth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.post('/api/register', (req, res) => {
  const body = req.body;
  const name = (body.name || '').trim();
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password;
  if (!name || !password) {
    return res.status(400).json({ error: 'Імʼя та пароль обовʼязкові' });
  }
  if (!email.endsWith('@gmail.com') || email.length <= 10) {
    return res.status(400).json({ error: 'Вкажіть нормальний Gmail, типу name@gmail.com' });
  }
  const nameLower = name.toLowerCase();
  const taken = db.prepare('SELECT id FROM users WHERE name_lower = ?').get(nameLower);
  if (taken) {
    return res.status(409).json({ error: 'Таке імʼя вже зайняте' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const favs = Array.isArray(body.fav_genres) ? body.fav_genres.join(',') : '';
  const result = db.prepare(
    'INSERT INTO users (name, name_lower, email, occupation, fav_genres, password) VALUES (?,?,?,?,?,?)'
  ).run(name, nameLower, email, (body.occupation || '').trim(), favs, hash);
  req.session.userId = result.lastInsertRowid;
  req.session.userName = name;
  res.json({ ok: true });
});
app.post('/api/login', (req, res) => {
  const nameLower = (req.body.name || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE name_lower = ?').get(nameLower);
  if (!user || !bcrypt.compareSync(req.body.password, user.password)) {
    return res.status(401).json({ error: 'Невірне імʼя або пароль' });
  }
  req.session.userId = user.id;
  req.session.userName = user.name;
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', auth, (req, res) => {
  const me = db.prepare(
    'SELECT id, name, email, occupation, fav_genres FROM users WHERE id = ?'
  ).get(req.session.userId);
  res.json(me);
});

app.get('/api/videos', auth, (req, res) => {
  const q = req.query;

  let sql = `
    SELECT v.id, v.title, v.description, v.genres, v.url, v.thumbnail, v.yt_id,
           v.uploaded_at, u.name AS author_name
    FROM videos v
    JOIN users u ON u.id = v.user_id
    WHERE 1=1`;
  const args = [];
  if (q.genre) {
    const list = [].concat(q.genre);
    const likes = list.map(() => "(',' || v.genres || ',') LIKE ?").join(' OR ');
    sql += ' AND (' + likes + ')';
    list.forEach(g => args.push('%,' + g + ',%'));
  }
  if (q.search) {
    sql += ' AND v.title LIKE ?';
    args.push('%' + q.search + '%');
  }
  if (q.year) {
    sql += " AND strftime('%Y', v.uploaded_at) = ?";
    args.push(q.year);
  }
  if (q.from) {
    sql += ' AND v.uploaded_at >= ?';
    args.push(q.from);
  }
  if (q.to) {
    sql += ' AND v.uploaded_at <= ?';
    args.push(q.to);
  }
  sql += q.sort === 'top'
    ? ' ORDER BY v.id ASC LIMIT 100'
    : ' ORDER BY v.uploaded_at DESC LIMIT 100';

  res.json(db.prepare(sql).all(...args));
});
app.get('/api/videos/:id', auth, (req, res) => {
  const video = db.prepare(`
    SELECT v.*, u.name AS author_name
    FROM videos v JOIN users u ON u.id = v.user_id
    WHERE v.id = ?
  `).get(req.params.id);
  if (!video) return res.status(404).json({ error: 'Не знайдено' });
  res.json(video);
});

app.post('/api/videos', auth, (req, res) => {
  try {
    const { title, description, genres, url } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Назва обовʼязкова' });
    }
    if (!validUrl(url)) {
      return res.status(400).json({ error: 'Посилання якесь криве' });
    }
    if (!Array.isArray(genres) || !genres.length) {
      return res.status(400).json({ error: 'Обери хоча б один жанр' });
    }
    const yt = ytIdFromUrl(url);
    const thumb = yt ? 'https://img.youtube.com/vi/' + yt + '/hqdefault.jpg' : null;
    const result = db.prepare(
      'INSERT INTO videos (title, description, genres, url, thumbnail, yt_id, user_id) VALUES (?,?,?,?,?,?,?)'
    ).run(title.trim(), description || '', genres.join(','), url, thumb, yt, req.session.userId);
    res.json({ ok: true, id: result.lastInsertRowid });
  } catch (err) {
    console.error('ПОМИЛКА БАЗИ ДАНИХ:', err.message);
    res.status(500).json({ error: 'Помилка бази: ' + err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('▶ http://localhost:' + PORT);
});