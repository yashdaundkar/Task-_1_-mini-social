const express = require("express");
const { withDB, load } = require("../db");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    bio: u.bio || "",
    createdAt: u.createdAt,
  };
}

function withCounts(db, user, viewerId) {
  const followerCount = db.follows.filter((f) => f.followingId === user.id).length;
  const followingCount = db.follows.filter((f) => f.followerId === user.id).length;
  const postCount = db.posts.filter((p) => p.authorId === user.id).length;
  const isFollowing = viewerId
    ? db.follows.some((f) => f.followerId === viewerId && f.followingId === user.id)
    : false;
  return {
    ...publicUser(user),
    followerCount,
    followingCount,
    postCount,
    isFollowing,
  };
}

// GET /api/users - list all users (for a "discover people" list)
router.get("/", optionalAuth, (req, res) => {
  const db = load();
  const users = db.users.map((u) => withCounts(db, u, req.userId));
  res.json({ users });
});

// GET /api/users/:username
router.get("/:username", optionalAuth, (req, res) => {
  const db = load();
  const user = db.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
  );
  if (!user) return res.status(404).json({ error: "user not found" });
  res.json({ user: withCounts(db, user, req.userId) });
});

// PUT /api/users/me - update own display name / bio
router.put("/me", requireAuth, async (req, res) => {
  const { displayName, bio } = req.body || {};
  const result = await withDB(async (db) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) return { error: "user not found" };
    if (typeof displayName === "string") user.displayName = displayName;
    if (typeof bio === "string") user.bio = bio;
    return { user };
  });
  if (result.error) return res.status(404).json({ error: result.error });
  res.json({ user: publicUser(result.user) });
});

// POST /api/users/:username/follow
router.post("/:username/follow", requireAuth, async (req, res) => {
  const result = await withDB(async (db) => {
    const target = db.users.find(
      (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
    );
    if (!target) return { error: "user not found", code: 404 };
    if (target.id === req.userId) {
      return { error: "you can't follow yourself", code: 400 };
    }
    const already = db.follows.some(
      (f) => f.followerId === req.userId && f.followingId === target.id
    );
    if (already) return { error: "already following", code: 409 };

    db.follows.push({
      followerId: req.userId,
      followingId: target.id,
      createdAt: new Date().toISOString(),
    });
    return { target };
  });

  if (result.error) return res.status(result.code).json({ error: result.error });
  const db = load();
  res.json({ user: withCounts(db, result.target, req.userId) });
});

// DELETE /api/users/:username/follow
router.delete("/:username/follow", requireAuth, async (req, res) => {
  const result = await withDB(async (db) => {
    const target = db.users.find(
      (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
    );
    if (!target) return { error: "user not found", code: 404 };

    const idx = db.follows.findIndex(
      (f) => f.followerId === req.userId && f.followingId === target.id
    );
    if (idx === -1) return { error: "not following", code: 409 };
    db.follows.splice(idx, 1);
    return { target };
  });

  if (result.error) return res.status(result.code).json({ error: result.error });
  const db = load();
  res.json({ user: withCounts(db, result.target, req.userId) });
});

module.exports = router;
