// api.js — thin wrapper around fetch() for talking to our backend.

const Api = (() => {
  const BASE = "/api";

  function getToken() {
    return sessionStorage.getItem("signal_token");
  }
  function setToken(token) {
    if (token) sessionStorage.setItem("signal_token", token);
    else sessionStorage.removeItem("signal_token");
  }

  async function request(path, { method = "GET", body, auth = true } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (auth) {
      const token = getToken();
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }

    const res = await fetch(BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      /* no body */
    }

    if (!res.ok) {
      const message = (data && data.error) || `Request failed (${res.status})`;
      throw new Error(message);
    }
    return data;
  }

  return {
    getToken,
    setToken,
    register: (payload) => request("/auth/register", { method: "POST", body: payload, auth: false }),
    login: (payload) => request("/auth/login", { method: "POST", body: payload, auth: false }),
    me: () => request("/auth/me"),

    listUsers: () => request("/users"),
    getUser: (username) => request(`/users/${encodeURIComponent(username)}`),
    updateMe: (payload) => request("/users/me", { method: "PUT", body: payload }),
    follow: (username) => request(`/users/${encodeURIComponent(username)}/follow`, { method: "POST" }),
    unfollow: (username) => request(`/users/${encodeURIComponent(username)}/follow`, { method: "DELETE" }),

    feed: () => request("/posts/feed"),
    globalPosts: () => request("/posts"),
    userPosts: (username) => request(`/posts/user/${encodeURIComponent(username)}`),
    createPost: (content) => request("/posts", { method: "POST", body: { content } }),
    deletePost: (id) => request(`/posts/${id}`, { method: "DELETE" }),
    like: (id) => request(`/posts/${id}/like`, { method: "POST" }),
    unlike: (id) => request(`/posts/${id}/like`, { method: "DELETE" }),

    comments: (postId) => request(`/posts/${postId}/comments`, { auth: false }),
    addComment: (postId, content) => request(`/posts/${postId}/comments`, { method: "POST", body: { content } }),
  };
})();
