const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { withDB, nextId, load } = require("../db");
const { requireAuth, JWT_SECRET } = require("../middleware/auth");

const router = express.Router();

function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    bio: u.bio || "",
    createdAt: u.createdAt,
  };
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  const { username, password, displayName } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ error: "username and password are required" });
  }
  if (username.length < 3) {
    return res.status(400).json({ error: "username must be at least 3 characters" });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: "password must be at least 6 characters" });
  }

  try {
    const result = await withDB(async (db) => {
      const exists = db.users.find(
        (u) => u.username.toLowerCase() === username.toLowerCase()
      );
      if (exists) {
        return { error: "username already taken" };
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = {
        id: nextId(db, "user"),
        username,
        displayName: displayName || username,
        passwordHash,
        bio: "",
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      return { user };
    });

    if (result.error) {
      return res.status(409).json({ error: result.error });
    }

    const token = jwt.sign({ userId: result.user.id }, JWT_SECRET, {
      expiresIn: "7d",
    });
    res.status(201).json({ token, user: publicUser(result.user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "server error" });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: "username and password are required" });
  }

  const db = load();
  const user = db.users.find(
    (u) => u.username.toLowerCase() === username.toLowerCase()
  );
  if (!user) {
    return res.status(401).json({ error: "invalid username or password" });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    return res.status(401).json({ error: "invalid username or password" });
  }

  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: publicUser(user) });
});

// GET /api/auth/me
router.get("/me", requireAuth, (req, res) => {
  const db = load();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return res.status(404).json({ error: "user not found" });
  res.json({ user: publicUser(user) });
});

module.exports = router;
