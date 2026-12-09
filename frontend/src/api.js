const API_BASE = "http://localhost:8000/api";
const SESSION_KEY = "foodscore_session_id";
const ACCOUNTS_KEY = "foodscore_accounts";
const ACTIVE_TOKEN_KEY = "foodscore_active_token";

export function getSessionId() {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

export function getSavedAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSavedAccounts(accounts) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getActiveToken() {
  return localStorage.getItem(ACTIVE_TOKEN_KEY) || "";
}

export function setActiveToken(token) {
  if (token) {
    localStorage.setItem(ACTIVE_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(ACTIVE_TOKEN_KEY);
  }
}

export function saveAccountSession(token, user) {
  const existing = getSavedAccounts().filter(
    (acc) => acc.user?.id !== user.id && acc.token !== token
  );
  const updated = [{ token, user }, ...existing];
  writeSavedAccounts(updated);
  setActiveToken(token);
  return updated;
}

export function updateSavedAccountUser(user) {
  const activeToken = getActiveToken();
  const updated = getSavedAccounts().map((acc) =>
    acc.token === activeToken || acc.user?.id === user.id
      ? { ...acc, user }
      : acc
  );
  writeSavedAccounts(updated);
  return updated;
}

export function removeSavedAccount(tokenOrUserId) {
  const activeToken = getActiveToken();
  const remaining = getSavedAccounts().filter(
    (acc) => acc.token !== tokenOrUserId && acc.user?.id !== tokenOrUserId
  );
  writeSavedAccounts(remaining);
  if (
    activeToken === tokenOrUserId ||
    !remaining.some((acc) => acc.token === activeToken)
  ) {
    setActiveToken("");
  }
  return remaining;
}

export function switchToGuest() {
  setActiveToken("");
}

async function request(path, options = {}) {
  const activeToken = options.tokenOverride ?? getActiveToken();
  const headers = {
    "Content-Type": "application/json",
    "X-Session-ID": getSessionId(),
    ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
    ...(options.headers || {}),
  };

  const fetchOptions = { ...options, headers };
  delete fetchOptions.tokenOverride;

  const res = await fetch(`${API_BASE}${path}`, fetchOptions);
  if (!res.ok) {
    let message = `API error: ${res.status}`;
    try {
      const err = await res.json();
      if (err?.detail) {
        message = Array.isArray(err.detail)
          ? err.detail.map((d) => d.msg).join(", ")
          : err.detail;
      }
    } catch {
      // ignore non-JSON error body
    }
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

export const api = {
  getSession: () => request("/session"),
  getProducts: (q = "") =>
    request(q ? `/products?q=${encodeURIComponent(q)}` : "/products"),
  getTrending: () => request("/trending"),
  getProductDetail: (id) => request(`/products/${id}`),
  createProduct: (data) =>
    request("/products", { method: "POST", body: JSON.stringify(data) }),
  deleteProduct: (id) =>
    request(`/products/${id}`, { method: "DELETE" }),
  voteProduct: (id, vote) =>
    request(`/products/${id}/vote`, {
      method: "POST",
      body: JSON.stringify({ vote }),
    }),
  addRating: (id, data) =>
    request(`/products/${id}/ratings`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  addComment: (id, body) =>
    request(`/products/${id}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),
  getStoreItems: () => request("/store/items"),
  getStoreOrders: () => request("/store/orders"),
  redeemStoreItem: (item_id) =>
    request("/store/redeem", {
      method: "POST",
      body: JSON.stringify({ item_id }),
    }),
  getRankings: () => request("/rankings"),
  searchNutrition: (q) =>
    request(`/nutrition/search?q=${encodeURIComponent(q)}`),
  searchBrandPhotos: ({
    q,
    brand = "",
    barcode = "",
    official_link = "",
    category = "",
  }) => {
    const params = new URLSearchParams({
      q: q || "",
      brand: brand || "",
      barcode: barcode || "",
      official_link: official_link || "",
      category: category || "",
    });
    return request(`/brand-images/search?${params.toString()}`);
  },
  getSessionActivity: () => request("/session/activity"),
  toggleFollow: (userId) =>
    request(`/users/${userId}/follow`, { method: "POST" }),

  // Account & Auth endpoints
  register: (data) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
      tokenOverride: "",
    }),
  login: (data) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
      tokenOverride: "",
    }),
  logout: (token) =>
    request("/auth/logout", {
      method: "POST",
      tokenOverride: token ?? getActiveToken(),
    }),
  getMe: (token) =>
    request("/auth/me", {
      tokenOverride: token ?? getActiveToken(),
    }),
  updateProfile: (data) =>
    request("/auth/me", { method: "PATCH", body: JSON.stringify(data) }),
  changePassword: (data) =>
    request("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  claimGuestProgress: () =>
    request("/auth/claim-guest", { method: "POST" }),
  deleteAccount: (password) =>
    request("/auth/me", {
      method: "DELETE",
      body: JSON.stringify({ password }),
    }),
  getMyActivity: () => request("/auth/activity"),
};
