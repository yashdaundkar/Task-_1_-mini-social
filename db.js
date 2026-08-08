// db.js — a tiny file-backed JSON "database".
// Not for production use, but gives us real persistence (users, posts,
// comments, follows, likes) without needing a native DB driver.

const fs = require("fs");
const path = require("path");

const DB_PATH = path.join(__dirname, "data", "db.json");

function load() {
  const raw = fs.readFileSync(DB_PATH, "utf-8");
  return JSON.parse(raw);
}

function save(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

// Serialize writes so concurrent requests don't clobber each other.
let writeQueue = Promise.resolve();
function withDB(fn) {
  writeQueue = writeQueue.then(async () => {
    const db = load();
    const result = await fn(db);
    save(db);
    return result;
  });
  return writeQueue;
}

function nextId(db, kind) {
  const id = db.nextIds[kind]++;
  return id;
}

module.exports = { load, save, withDB, nextId };
