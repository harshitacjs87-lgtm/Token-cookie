const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const app = express();

app.use(express.json());
app.use(cookieParser());

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-change-this';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h'; // token expiry
const COOKIE_NAME = 'auth_token';
const IS_PROD = process.env.NODE_ENV === 'production';

app.get('/', (req, res) => {
  res.send('🎉 Token & Cookie Authentication API is running successfully!');
})

// ---- In-memory data stores ----
let users = [];
let tasks = [];

// Simple id counters
let userIdCounter = 1;
let taskIdCounter = 1;

// --- Helper: seed admin and regular user with hashed passwords ---
async function seedData() {
  // Passwords: adminpass, userpass
  const adminPasswordHash = await bcrypt.hash('adminpass', 10);
  const userPasswordHash = await bcrypt.hash('userpass', 10);

  users = [
    { id: userIdCounter++, email: 'admin@test.com', password: adminPasswordHash, firstName: 'Admin', role: 'admin' },
    { id: userIdCounter++, email: 'user@test.com', password: userPasswordHash, firstName: 'User', role: 'user' }
  ];

  tasks = [
    { id: taskIdCounter++, userId: 1, title: 'Admin Task', description: 'Admin only task', completed: false, createdAt: new Date().toISOString() },
    { id: taskIdCounter++, userId: 2, title: 'User Task', description: 'Regular user task', completed: false, createdAt: new Date().toISOString() }
  ];

  console.log('Seeded users and tasks:');
  console.log(users.map(u => ({ id: u.id, email: u.email, role: u.role })));
  console.log(tasks);
}

// --- Helper: create JWT and set cookie ---
function setAuthCookie(res, user) {
  const payload = { id: user.id, email: user.email, role: user.role, firstName: user.firstName };
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

  const cookieOptions = {
    httpOnly: true,
    secure: IS_PROD,               // set true in production (requires HTTPS)
    sameSite: 'strict',
    // In production you might want domain, path, and 'signed' as needed
    maxAge: 60 * 60 * 1000 // 1 hour in ms (match token expiry roughly)
  };

  res.cookie(COOKIE_NAME, token, cookieOptions);
}

// --- Middleware: authenticate token from cookie ---
function authenticateToken(req, res, next) {
  const token = req.cookies[COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ message: 'Authentication token missing' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    // Attach user info to request
    req.user = { id: payload.id, email: payload.email, role: payload.role, firstName: payload.firstName };
    next();
  } catch (err) {
    // Token expired or invalid
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

// --- Middleware: authorize role(s) ---
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Not authenticated' });
    if (!allowedRoles.includes(req.user.role)) return res.status(403).json({ message: 'Forbidden: insufficient role' });
    next();
  };
}

// ---------- Auth endpoints ----------

// Register
app.post('/register', async (req, res) => {
  try {
    const { email, password, firstName, role } = req.body;
    if (!email || !password || !firstName) {
      return res.status(400).json({ message: 'email, password and firstName are required' });
    }

    const existing = users.find(u => u.email === email.toLowerCase());
    if (existing) return res.status(409).json({ message: 'User with this email already exists' });

    const hashed = await bcrypt.hash(password, 10);
    const newUser = {
      id: userIdCounter++,
      email: email.toLowerCase(),
      password: hashed,
      firstName,
      role: role === 'admin' ? 'admin' : 'user'
    };
    users.push(newUser);

    // Return created user (without password)
    const { password: _p, ...safeUser } = newUser;
    res.status(201).json({ message: 'User registered', user: safeUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error during register' });
  }
});

// Login
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'email and password required' });

    const user = users.find(u => u.email === email.toLowerCase());
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ message: 'Invalid credentials' });

    // set cookie with token
    setAuthCookie(res, user);

    const { password: _p, ...safeUser } = user;
    res.json({ message: 'Logged in', user: safeUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error during login' });
  }
});

// Logout
app.post('/logout', (req, res) => {
  // Clear cookie by setting an immediate expiry
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: IS_PROD, sameSite: 'strict' });
  res.json({ message: 'Logged out' });
});

// ---------- Protected routes (require authentication) ----------

// Profile
app.get('/profile', authenticateToken, (req, res) => {
  // find user details from in-memory store
  const user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  const { password: _p, ...safeUser } = user;
  res.json({ user: safeUser });
});

// Tasks - returns only tasks belonging to the authenticated user
app.get('/tasks', authenticateToken, (req, res) => {
  const userTasks = tasks.filter(t => t.userId === req.user.id);
  res.json({ tasks: userTasks });
});

// Create new task for authenticated user
app.post('/tasks', authenticateToken, (req, res) => {
  const { title, description } = req.body;
  if (!title) return res.status(400).json({ message: 'title is required' });

  const newTask = {
    id: taskIdCounter++,
    userId: req.user.id,
    title,
    description: description || '',
    completed: false,
    createdAt: new Date().toISOString()
  };
  tasks.push(newTask);
  res.status(201).json({ message: 'Task created', task: newTask });
});

// Delete task (only owner can delete)
app.delete('/tasks/:id', authenticateToken, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const idx = tasks.findIndex(t => t.id === id);

  if (idx === -1) return res.status(404).json({ message: 'Task not found' });
  const task = tasks[idx];
  if (task.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Forbidden: cannot delete this task' });
  }

  tasks.splice(idx, 1);
  res.json({ message: 'Task deleted', taskId: id });
});

// ---------- Admin routes ----------

// Admin: list all users
app.get('/admin/users', authenticateToken, authorizeRoles('admin'), (req, res) => {
  const safe = users.map(({ password, ...u }) => u);
  res.json({ users: safe });
});

// Admin: list all tasks
app.get('/admin/tasks', authenticateToken, authorizeRoles('admin'), (req, res) => {
  res.json({ tasks });
});

// ---------- Error handler (basic) ----------
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ message: 'Internal server error' });
});

// Start server after seeding
seedData().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('Pre-seeded users: admin@test.com / adminpass   and   user@test.com / userpass');
    console.log('Use POST /login with JSON { "email": "...", "password": "..." }');
  });
});
