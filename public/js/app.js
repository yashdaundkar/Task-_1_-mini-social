// app.js — app state, view switching, and rendering.

const state = {
  currentUser: null,
  activeView: "feed",
  activePostIdForComments: null,
  viewingUsername: null, // for profile view of others
};

const el = (id) => document.getElementById(id);

function timeAgo(iso) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

function initials(name) {
  return (name || "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function showToast(msg) {
  const t = el("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add("hidden"), 2400);
}

/* ---------------- Auth screen ---------------- */

function initAuthScreen() {
  document.querySelectorAll(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".auth-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const isLogin = tab.dataset.tab === "login";
      el("login-form").classList.toggle("hidden", !isLogin);
      el("register-form").classList.toggle("hidden", isLogin);
    });
  });

  el("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    el("login-error").textContent = "";
    const fd = new FormData(e.target);
    try {
      const { token, user } = await Api.login({
        username: fd.get("username"),
        password: fd.get("password"),
      });
      Api.setToken(token);
      state.currentUser = user;
      enterApp();
    } catch (err) {
      el("login-error").textContent = err.message;
    }
  });

  el("register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    el("register-error").textContent = "";
    const fd = new FormData(e.target);
    try {
      const { token, user } = await Api.register({
        username: fd.get("username"),
        password: fd.get("password"),
        displayName: fd.get("displayName"),
      });
      Api.setToken(token);
      state.currentUser = user;
      enterApp();
    } catch (err) {
      el("register-error").textContent = err.message;
    }
  });
}

function enterApp() {
  el("auth-screen").classList.add("hidden");
  el("app-screen").classList.remove("hidden");
  el("rail-user").innerHTML = `<strong>${escapeHtml(state.currentUser.displayName)}</strong>@${escapeHtml(state.currentUser.username)}`;
  switchView("feed");
}

function exitApp() {
  Api.setToken(null);
  state.currentUser = null;
  el("app-screen").classList.add("hidden");
  el("auth-screen").classList.remove("hidden");
}

/* ---------------- Navigation ---------------- */

function initNav() {
  document.querySelectorAll(".rail-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.view;
      if (btn.dataset.self) state.viewingUsername = state.currentUser.username;
      switchView(view);
    });
  });
  el("logout-btn").addEventListener("click", exitApp);
}

function switchView(view) {
  state.activeView = view;
  document.querySelectorAll(".rail-link").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
  });
  ["feed", "discover", "profile"].forEach((v) => {
    el(`view-${v}`).classList.toggle("hidden", v !== view);
  });

  if (view === "feed") loadFeed();
  if (view === "discover") loadDiscover();
  if (view === "profile") loadProfile(state.viewingUsername || state.currentUser.username);
}

/* ---------------- Feed ---------------- */

function initComposer() {
  const input = el("composer-input");
  const count = el("char-count");
  input.addEventListener("input", () => {
    const remaining = 500 - input.value.length;
    count.textContent = remaining;
    count.classList.toggle("warn", remaining < 30);
  });

  el("composer").addEventListener("submit", async (e) => {
    e.preventDefault();
    const content = input.value.trim();
    if (!content) return;
    try {
      await Api.createPost(content);
      input.value = "";
      count.textContent = "500";
      showToast("Posted");
      loadFeed();
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function loadFeed() {
  const list = el("feed-list");
  list.innerHTML = `<div class="empty-state">Loading…</div>`;
  try {
    const { posts } = await Api.feed();
    renderPosts(list, posts, {
      emptyMessage: "No posts yet. Follow someone in Discover, or write the first post yourself.",
    });
  } catch (err) {
    list.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

function renderPosts(container, posts, { emptyMessage } = {}) {
  if (!posts.length) {
    container.innerHTML = `<div class="empty-state">${emptyMessage || "Nothing here yet."}</div>`;
    return;
  }
  container.innerHTML = posts.map(postTemplate).join("");
  container.querySelectorAll("[data-like-btn]").forEach((btn) => {
    btn.addEventListener("click", () => toggleLike(btn));
  });
  container.querySelectorAll("[data-comment-btn]").forEach((btn) => {
    btn.addEventListener("click", () => openComments(btn.dataset.commentBtn));
  });
  container.querySelectorAll("[data-author-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.viewingUsername = btn.dataset.authorBtn;
      switchView("profile");
    });
  });
  container.querySelectorAll("[data-delete-btn]").forEach((btn) => {
    btn.addEventListener("click", () => deletePost(btn.dataset.deleteBtn));
  });
}

function postTemplate(post) {
  const mine = state.currentUser && post.author && post.author.id === state.currentUser.id;
  return `
    <article class="post-card">
      <div class="post-head">
        <button class="post-author" data-author-btn="${escapeAttr(post.author.username)}">${escapeHtml(post.author.displayName)}</button>
        <span class="post-username">@${escapeHtml(post.author.username)}</span>
        <span class="post-time">${timeAgo(post.createdAt)}</span>
      </div>
      <p class="post-content">${escapeHtml(post.content)}</p>
      <div class="post-actions">
        <button class="post-action ${post.likedByViewer ? "liked" : ""}" data-like-btn data-post-id="${post.id}" data-liked="${post.likedByViewer}">
          ${post.likedByViewer ? "♥" : "♡"} ${post.likeCount}
        </button>
        <button class="post-action" data-comment-btn="${post.id}">💬 ${post.commentCount}</button>
        ${mine ? `<button class="post-action delete" data-delete-btn="${post.id}">Delete</button>` : ""}
      </div>
    </article>
  `;
}

async function toggleLike(btn) {
  const postId = btn.dataset.postId;
  const liked = btn.dataset.liked === "true";
  try {
    const { post } = liked ? await Api.unlike(postId) : await Api.like(postId);
    btn.dataset.liked = post.likedByViewer;
    btn.classList.toggle("liked", post.likedByViewer);
    btn.innerHTML = `${post.likedByViewer ? "♥" : "♡"} ${post.likeCount}`;
  } catch (err) {
    showToast(err.message);
  }
}

async function deletePost(postId) {
  if (!confirm("Delete this post?")) return;
  try {
    await Api.deletePost(postId);
    showToast("Post deleted");
    if (state.activeView === "feed") loadFeed();
    else if (state.activeView === "profile") loadProfile(state.viewingUsername);
  } catch (err) {
    showToast(err.message);
  }
}

/* ---------------- Discover ---------------- */

async function loadDiscover() {
  const list = el("discover-list");
  list.innerHTML = `<div class="empty-state">Loading…</div>`;
  try {
    const { users } = await Api.listUsers();
    const others = users.filter((u) => u.id !== state.currentUser.id);
    if (!others.length) {
      list.innerHTML = `<div class="empty-state">No other users yet — invite a classmate to join.</div>`;
      return;
    }
    list.innerHTML = others.map(userRowTemplate).join("");
    list.querySelectorAll("[data-follow-btn]").forEach((btn) => {
      btn.addEventListener("click", () => toggleFollow(btn));
    });
    list.querySelectorAll("[data-user-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.viewingUsername = btn.dataset.userOpen;
        switchView("profile");
      });
    });
  } catch (err) {
    list.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

function userRowTemplate(u) {
  return `
    <div class="user-row">
      <div class="user-avatar">${escapeHtml(initials(u.displayName))}</div>
      <div class="user-row-info">
        <button class="user-row-name" data-user-open="${escapeAttr(u.username)}">${escapeHtml(u.displayName)}</button>
        <div class="user-row-meta">@${escapeHtml(u.username)} · ${u.followerCount} follower${u.followerCount === 1 ? "" : "s"}</div>
      </div>
      <button class="btn btn-sm btn-follow" data-follow-btn="${escapeAttr(u.username)}" data-following="${u.isFollowing}">
        ${u.isFollowing ? "Following" : "Follow"}
      </button>
    </div>
  `;
}

async function toggleFollow(btn) {
  const username = btn.dataset.followBtn;
  const following = btn.dataset.following === "true";
  try {
    const { user } = following ? await Api.unfollow(username) : await Api.follow(username);
    btn.dataset.following = user.isFollowing;
    btn.textContent = user.isFollowing ? "Following" : "Follow";
  } catch (err) {
    showToast(err.message);
  }
}

/* ---------------- Profile ---------------- */

async function loadProfile(username) {
  const header = el("profile-header");
  const postsEl = el("profile-posts");
  header.innerHTML = `<div class="empty-state">Loading…</div>`;
  postsEl.innerHTML = "";
  el("profile-edit").classList.add("hidden");

  try {
    const [{ user }, { posts }] = await Promise.all([Api.getUser(username), Api.userPosts(username)]);
    const isSelf = state.currentUser.username.toLowerCase() === user.username.toLowerCase();

    header.innerHTML = `
      <div class="profile-top">
        <div>
          <h3 class="profile-name">${escapeHtml(user.displayName)}</h3>
          <p class="profile-username">@${escapeHtml(user.username)}</p>
        </div>
        ${isSelf
          ? `<button class="btn btn-sm" id="edit-profile-btn">Edit profile</button>`
          : `<button class="btn btn-sm btn-follow" data-follow-btn="${escapeAttr(user.username)}" data-following="${user.isFollowing}">${user.isFollowing ? "Following" : "Follow"}</button>`
        }
      </div>
      ${user.bio ? `<p class="profile-bio">${escapeHtml(user.bio)}</p>` : ""}
      <div class="profile-stats">
        <span><strong>${user.postCount}</strong> posts</span>
        <span><strong>${user.followerCount}</strong> followers</span>
        <span><strong>${user.followingCount}</strong> following</span>
      </div>
    `;

    if (isSelf) {
      el("edit-profile-btn").addEventListener("click", () => {
        el("edit-display-name").value = user.displayName;
        el("edit-bio").value = user.bio;
        el("profile-edit").classList.toggle("hidden");
      });
    } else {
      header.querySelector("[data-follow-btn]").addEventListener("click", (e) => toggleFollow(e.target));
    }

    renderPosts(postsEl, posts, { emptyMessage: isSelf ? "You haven't posted anything yet." : "No posts yet." });
  } catch (err) {
    header.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

function initProfileEdit() {
  el("save-profile-btn").addEventListener("click", async () => {
    try {
      const { user } = await Api.updateMe({
        displayName: el("edit-display-name").value,
        bio: el("edit-bio").value,
      });
      state.currentUser.displayName = user.displayName;
      el("rail-user").innerHTML = `<strong>${escapeHtml(user.displayName)}</strong>@${escapeHtml(user.username)}`;
      showToast("Profile updated");
      loadProfile(state.currentUser.username);
    } catch (err) {
      showToast(err.message);
    }
  });
}

/* ---------------- Comments drawer ---------------- */

function initComments() {
  el("close-comments").addEventListener("click", closeComments);
  el("comments-overlay").addEventListener("click", (e) => {
    if (e.target.id === "comments-overlay") closeComments();
  });
  el("comment-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = el("comment-input");
    const content = input.value.trim();
    if (!content || !state.activePostIdForComments) return;
    try {
      await Api.addComment(state.activePostIdForComments, content);
      input.value = "";
      await renderComments(state.activePostIdForComments);
      if (state.activeView === "feed") loadFeed();
      else if (state.activeView === "profile") loadProfile(state.viewingUsername);
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function openComments(postId) {
  state.activePostIdForComments = postId;
  el("comments-overlay").classList.remove("hidden");
  await renderComments(postId);
}

function closeComments() {
  el("comments-overlay").classList.add("hidden");
  state.activePostIdForComments = null;
}

async function renderComments(postId) {
  const list = el("comments-list");
  list.innerHTML = `<div class="empty-state">Loading…</div>`;
  try {
    const { comments } = await Api.comments(postId);
    if (!comments.length) {
      list.innerHTML = `<div class="empty-state">No comments yet. Be the first.</div>`;
      return;
    }
    list.innerHTML = comments
      .map(
        (c) => `
      <div class="comment-item">
        <div class="comment-author">${escapeHtml(c.author.displayName)} <span class="post-username">@${escapeHtml(c.author.username)}</span></div>
        <p class="comment-content">${escapeHtml(c.content)}</p>
      </div>
    `
      )
      .join("");
  } catch (err) {
    list.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

/* ---------------- Utils ---------------- */

function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str == null ? "" : String(str);
  return d.innerHTML;
}
function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, "&quot;");
}

/* ---------------- Boot ---------------- */

async function boot() {
  initAuthScreen();
  initNav();
  initComposer();
  initProfileEdit();
  initComments();

  const token = Api.getToken();
  if (token) {
    try {
      const { user } = await Api.me();
      state.currentUser = user;
      enterApp();
      return;
    } catch (err) {
      Api.setToken(null);
    }
  }
}

document.addEventListener("DOMContentLoaded", boot);
