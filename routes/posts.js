const express = require("express");
const { withDB, nextId, load } = require("../db");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

function userSummary(db, userId) {
  const u = db.users.find((u) => u.id === userId);
  return u ? { id: u.id, username: u.username, displayName: u.displayName } : null;
}

function serializePost(db, post, viewerId) {
  const likeCount = db.likes.filter((l) => l.postId === post.id).length;
  const commentCount = db.comments.filter((c) => c.postId === post.id).length;
  const likedByViewer = viewerId
    ? db.likes.some((l) => l.postId === post.id && l.userId === viewerId)
    : false;
  return {
    id: post.id,
    content: post.content,
    createdAt: post.createdAt,
    author: userSummary(db, post.authorId),
    likeCount,
    commentCount,
    likedByViewer,
  };
}

function serializeComment(db, comment) {
  return {
    id: comment.id,
    postId: comment.postId,
    content: comment.content,
    createdAt: comment.createdAt,
    author: userSummary(db, comment.authorId),
  };
}

// GET /api/posts/feed - posts from people you follow + your own (newest first)
// Falls back to a global feed if you don't follow anyone yet.
router.get("/feed", requireAuth, (req, res) => {
  const db = load();
  const followingIds = db.follows
    .filter((f) => f.followerId === req.userId)
    .map((f) => f.followingId);
  const relevantIds = new Set([...followingIds, req.userId]);

  let posts = db.posts.filter((p) => relevantIds.has(p.authorId));
  if (posts.length === 0) {
    posts = db.posts; // nothing to show yet — show the global feed instead
  }
  posts = posts
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((p) => serializePost(db, p, req.userId));

  res.json({ posts });
});

// GET /api/posts - global feed (works logged out too)
router.get("/", optionalAuth, (req, res) => {
  const db = load();
  const posts = db.posts
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((p) => serializePost(db, p, req.userId));
  res.json({ posts });
});

// GET /api/posts/user/:username - a specific user's posts
router.get("/user/:username", optionalAuth, (req, res) => {
  const db = load();
  const author = db.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
  );
  if (!author) return res.status(404).json({ error: "user not found" });
  const posts = db.posts
    .filter((p) => p.authorId === author.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((p) => serializePost(db, p, req.userId));
  res.json({ posts });
});

// POST /api/posts
router.post("/", requireAuth, async (req, res) => {
  const { content } = req.body || {};
  if (!content || !content.trim()) {
    return res.status(400).json({ error: "content is required" });
  }
  if (content.length > 500) {
    return res.status(400).json({ error: "content must be 500 characters or fewer" });
  }

  const result = await withDB(async (db) => {
    const post = {
      id: nextId(db, "post"),
      authorId: req.userId,
      content: content.trim(),
      createdAt: new Date().toISOString(),
    };
    db.posts.push(post);
    return { post };
  });

  const db = load();
  res.status(201).json({ post: serializePost(db, result.post, req.userId) });
});

// DELETE /api/posts/:id - only the author can delete
router.delete("/:id", requireAuth, async (req, res) => {
  const postId = Number(req.params.id);
  const result = await withDB(async (db) => {
    const idx = db.posts.findIndex((p) => p.id === postId);
    if (idx === -1) return { error: "post not found", code: 404 };
    if (db.posts[idx].authorId !== req.userId) {
      return { error: "not your post", code: 403 };
    }
    db.posts.splice(idx, 1);
    db.comments = db.comments.filter((c) => c.postId !== postId);
    db.likes = db.likes.filter((l) => l.postId !== postId);
    return { ok: true };
  });
  if (result.error) return res.status(result.code).json({ error: result.error });
  res.json({ ok: true });
});

// POST /api/posts/:id/like
router.post("/:id/like", requireAuth, async (req, res) => {
  const postId = Number(req.params.id);
  const result = await withDB(async (db) => {
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return { error: "post not found", code: 404 };
    const already = db.likes.some((l) => l.postId === postId && l.userId === req.userId);
    if (!already) {
      db.likes.push({ postId, userId: req.userId, createdAt: new Date().toISOString() });
    }
    return { post };
  });
  if (result.error) return res.status(result.code).json({ error: result.error });
  const db = load();
  res.json({ post: serializePost(db, result.post, req.userId) });
});

// DELETE /api/posts/:id/like
router.delete("/:id/like", requireAuth, async (req, res) => {
  const postId = Number(req.params.id);
  const result = await withDB(async (db) => {
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return { error: "post not found", code: 404 };
    db.likes = db.likes.filter(
      (l) => !(l.postId === postId && l.userId === req.userId)
    );
    return { post };
  });
  if (result.error) return res.status(result.code).json({ error: result.error });
  const db = load();
  res.json({ post: serializePost(db, result.post, req.userId) });
});

// GET /api/posts/:id/comments
router.get("/:id/comments", (req, res) => {
  const postId = Number(req.params.id);
  const db = load();
  const comments = db.comments
    .filter((c) => c.postId === postId)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map((c) => serializeComment(db, c));
  res.json({ comments });
});

// POST /api/posts/:id/comments
router.post("/:id/comments", requireAuth, async (req, res) => {
  const postId = Number(req.params.id);
  const { content } = req.body || {};
  if (!content || !content.trim()) {
    return res.status(400).json({ error: "content is required" });
  }

  const result = await withDB(async (db) => {
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return { error: "post not found", code: 404 };
    const comment = {
      id: nextId(db, "comment"),
      postId,
      authorId: req.userId,
      content: content.trim(),
      createdAt: new Date().toISOString(),
    };
    db.comments.push(comment);
    return { comment };
  });

  if (result.error) return res.status(result.code).json({ error: result.error });
  const db = load();
  res.status(201).json({ comment: serializeComment(db, result.comment) });
});

module.exports = router;
