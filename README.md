# Signal — Mini Social Media Platform

A small full-stack social app built for **Task 2 (Social Media Platform)**.

## Features implemented

- **User profiles** — register/login, display name, bio, editable profile page
- **Posts & comments** — compose posts (500 char limit), delete your own posts,
  comment on any post
- **Like / follow system** — like/unlike posts, follow/unfollow users, a
  Discover page to find people
- **Feed** — shows posts from people you follow (falls back to a global feed
  if you don't follow anyone yet)

## Stack

- **Frontend:** plain HTML, CSS, JavaScript (no framework — single-page app,
  vanilla `fetch()` calls)
- **Backend:** Express.js (Node.js)
- **Database:** a small file-backed JSON store (`data/db.json`) holding
  users, posts, comments, follows, and likes — swap-in-able for a real DB
  (e.g. MongoDB/Postgres) later since all data access goes through `db.js`
- **Auth:** JWT tokens + bcrypt password hashing

## Running it locally

```bash
cd mini-social
npm install
npm start
```

Then open **http://localhost:3000** in your browser. `data/db.json` starts
empty — register a couple of accounts to try posting, following, liking, and
commenting.

## Project structure

```
mini-social/
├── server.js              # Express app entry point
├── db.js                  # tiny JSON file "database" layer
├── data/db.json            # the data file itself
├── middleware/auth.js       # JWT verification middleware
├── routes/
│   ├── auth.js             # register / login / me
│   ├── users.js            # profiles, follow/unfollow
│   └── posts.js            # posts, likes, comments
└── public/                 # frontend
    ├── index.html
    ├── css/style.css
    └── js/
        ├── api.js          # fetch() wrapper
        └── app.js          # UI state + rendering
```

## API overview

| Method | Route                          | Auth | Description               |
|--------|--------------------------------|------|----------------------------|
| POST   | /api/auth/register             | –    | Create an account          |
| POST   | /api/auth/login                | –    | Log in                     |
| GET    | /api/auth/me                   | ✓    | Current user               |
| GET    | /api/users                     | –    | List users                 |
| GET    | /api/users/:username            | –    | View a profile             |
| PUT    | /api/users/me                  | ✓    | Update display name / bio  |
| POST   | /api/users/:username/follow      | ✓    | Follow a user               |
| DELETE | /api/users/:username/follow      | ✓    | Unfollow a user             |
| GET    | /api/posts/feed                | ✓    | Personalized feed          |
| GET    | /api/posts                     | –    | Global feed                |
| GET    | /api/posts/user/:username        | –    | A user's posts             |
| POST   | /api/posts                     | ✓    | Create a post               |
| DELETE | /api/posts/:id                 | ✓    | Delete your own post        |
| POST   | /api/posts/:id/like             | ✓    | Like a post                 |
| DELETE | /api/posts/:id/like             | ✓    | Unlike a post                |
| GET    | /api/posts/:id/comments          | –    | List comments                |
| POST   | /api/posts/:id/comments          | ✓    | Add a comment                |

## Notes / next steps

- `data/db.json` is a simple embedded store, good for demos and grading —
  for production you'd point `db.js` at a real database instead.
- The JWT secret is hardcoded as a dev default in `middleware/auth.js`;
  set the `JWT_SECRET` environment variable for anything beyond local use.
