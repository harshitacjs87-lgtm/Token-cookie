# PLU5_TokenCookieProject_YourName

A simple task-management backend demonstrating JWT token-based authentication stored in HTTP-only cookies, secure cookie settings, role-based authorization, and in-memory storage.

## Features
- Register and login (passwords hashed with bcrypt)
- JWT created at login and stored as an HTTP-only cookie (`auth_token`)
- Protected endpoints that validate cookie JWT
- User-specific tasks: create, list, delete (only by owner or admin)
- Admin-only endpoints to view all users and tasks
- Logout clears the cookie
- All data stored in-memory (no DB required)
- Pre-seeded users and tasks for testing

## Pre-seeded credentials
- **Admin**
  - email: `admin@test.com`
  - password: `adminpass`
  - role: `admin`
- **Regular user**
  - email: `user@test.com`
  - password: `userpass`
  - role: `user`

## Files
- `index.js` - Main Express app (single-file, ready to run)
- `package.json` - Dependencies and scripts

## Setup & Run
1. Clone/copy project into a folder.
2. `npm install`
3. Start:
   - `npm start`
   - or for development with auto-reload: `npm run dev` (requires nodemon)

Server runs by default on `http://localhost:4000`.

## API Documentation

### Register
- `POST /register`
- Body JSON: `{ "email": "x", "password": "x", "firstName": "x", "role": "user" }`
- Response: 201 created user (password not returned)

### Login
- `POST /login`
- Body JSON: `{ "email": "user@test.com", "password": "userpass" }`
- On success: sets HTTP-only cookie `auth_token` and returns user info (no password)

### Logout
- `POST /logout`
- Clears cookie

### Profile (protected)
- `GET /profile`
- Returns current user's info
- Requires cookie `auth_token`

### Tasks (protected)
- `GET /tasks` - returns tasks for logged-in user
- `POST /tasks` - create a task for logged-in user
  - Body: `{ "title": "Task title", "description": "optional" }`
- `DELETE /tasks/:id` - delete a task (allowed for owner or admin)

### Admin endpoints (protected + admin role)
- `GET /admin/users` - list all users
- `GET /admin/tasks` - list all tasks

## Cookie & Token details
- Cookie name: `auth_token`
- Cookie flags:
  - `httpOnly: true`
  - `secure: true` in production (set `NODE_ENV=production`)
  - `sameSite: 'strict'`
- JWT payload includes `id`, `email`, `role`, `firstName`
- JWT expiration default: 1 hour (changeable via `JWT_EXPIRES_IN`)

## Deployment notes
- When deploying to a hosted environment (Render, Railway, etc.), set:
  - `NODE_ENV=production`
  - `JWT_SECRET` (secure secret)
  - Use HTTPS so cookie `secure` works as intended.
- For cross-site setups, consider cookie domain and cross-site settings (`sameSite`), and ensure frontend and backend are correctly configured for same-site or cross-site cookies.

## What to include in the submitted zip:
- `index.js`
- `package.json`
- `README.md`
- (Optional) Screenshots showing:
  - successful login response and cookie set (browser devtools → Application → Cookies)
  - accessing protected route vs unauthorized attempt
  - admin routes access as admin
- Short explanation of authentication flow (see below)

## Short explanation of authentication implementation
1. User logs in using `/login`. Server validates credentials and generates a JWT containing user id and role.
2. Server sends the JWT to the client inside an HTTP-only cookie (`auth_token`), not accessible by JavaScript.
3. For protected routes, middleware `authenticateToken` reads the cookie, verifies the JWT, and attaches the user info to `req.user`.
4. Role-based middleware `authorizeRoles` checks `req.user.role` for admin-only routes.
5. Logout clears the cookie on the client.

---

GitHub :
Render : 