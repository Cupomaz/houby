// Auth helpers for the Houby accounts feature.
// Handles CSRF tokens (X-CSRFToken header, token delivered by /api/me)
// and Czech API errors. Existing map views are untouched.

let csrfToken = null;
let currentUser = null;

const el = (id) => document.getElementById(id);

const loginForm = el("loginForm");
const registerForm = el("registerForm");
const toggleAuthBtn = el("toggleAuthBtn");
const logoutBtn = el("logoutBtn");
const authMessage = el("authMessage");
const userDisplay = el("userDisplay");
const loginBtn = el("loginBtn");
const registerBtn = el("registerBtn");
const authModal = el("authModal");
const accountStrip = el("accountStrip");

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "a[href]",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

let lastFocusedBeforeModal = null;

function showMessage(text, kind = "error") {
  authMessage.textContent = text;
  authMessage.className = "auth-message " + kind;
}

function clearMessage() {
  authMessage.textContent = "";
  authMessage.className = "auth-message";
}

function getModalFocusable() {
  return Array.from(authModal.querySelectorAll(FOCUSABLE_SELECTOR))
    .filter((node) => node.offsetParent !== null);
}

function resetAuthModalView() {
  loginForm.style.display = "block";
  registerForm.style.display = "none";
  toggleAuthBtn.textContent = "Vytvořit nový účet";
  clearMessage();
}

function openAuthModal() {
  const wasHidden = authModal.hidden;
  if (wasHidden) {
    lastFocusedBeforeModal = document.activeElement;
  }
  authModal.hidden = false;
  resetAuthModalView();
  if (wasHidden || !authModal.contains(document.activeElement)) {
    const firstInput = el("loginEmail");
    if (firstInput) firstInput.focus();
  }
}

function closeAuthModal() {
  if (authModal.hidden) return;
  const focusWasInside = authModal.contains(document.activeElement);
  authModal.hidden = true;
  const previous = lastFocusedBeforeModal;
  lastFocusedBeforeModal = null;
  if (previous && previous !== document.body && document.contains(previous) && previous.offsetParent !== null) {
    previous.focus();
  } else if (focusWasInside) {
    const mushroomsTab = el("viewMushroomsBtn");
    if (mushroomsTab) mushroomsTab.focus();
  }
}

// Focus trap: the modal cannot be dismissed via Escape/backdrop and blocks the app.
document.addEventListener("keydown", (event) => {
  if (authModal.hidden) return;
  if (event.key === "Escape") {
    event.preventDefault();
    return;
  }
  if (event.key !== "Tab") return;

  const focusable = getModalFocusable();
  if (!focusable.length) {
    event.preventDefault();
    authModal.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (event.shiftKey) {
    if (active === first || !authModal.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (active === last || !authModal.contains(active)) {
    event.preventDefault();
    first.focus();
  }
});

document.addEventListener("focusin", (event) => {
  if (authModal.hidden || authModal.contains(event.target)) return;
  const focusable = getModalFocusable();
  (focusable[0] || authModal).focus();
});

function setLoading(btn, loading) {
  btn.disabled = loading;
  if (loading) {
    btn.dataset.label = btn.textContent;
    btn.textContent = "Čekání…";
  } else {
    btn.textContent = btn.dataset.label || "Odeslat";
  }
}

// Escape helper: never innerHTML with user data.
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text == null ? "" : String(text);
  return div.innerHTML
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Fetch /api/me to obtain CSRF token and current auth state.
async function refreshAuthState() {
  try {
    const res = await fetch("/api/me");
    const data = await res.json();
    csrfToken = data.csrf_token;
    currentUser = data.user || null;
    updateUI();
  } catch (err) {
    console.error("Auth state check failed:", err);
    showMessage("Nelze zjistit stav přihlášení.");
  }
}

function updateUI() {
  const loggedIn = !!currentUser;

  if (loggedIn) {
    closeAuthModal();
    accountStrip.hidden = false;
    userDisplay.textContent = "Přihlášeno jako " + (currentUser.email || "");
  } else {
    accountStrip.hidden = true;
    userDisplay.textContent = "";
    openAuthModal();
  }

  // "Moje místa" tab je viditelné pouze pro přihlášené uživatele.
  const viewPlacesTab = el("viewPlacesBtn");
  if (viewPlacesTab) {
    viewPlacesTab.style.display = loggedIn ? "flex" : "none";
  }
}

// Fetch wrapper: sends X-CSRFToken on mutating requests, handles JSON errors.
async function apiRequest(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };
  if (csrfToken && options.method && options.method !== "GET") {
    headers["X-CSRFToken"] = csrfToken;
  }

  const res = await fetch(path, { ...options, headers });

  if (res.status === 401) {
    const err = await res.json().catch(() => ({}));
    // 401 from /api/auth/login means bad credentials, not an expired session.
    if (path !== "/api/auth/login") {
      currentUser = null;
      updateUI();
    }
    throw new Error(err.error || "Neautorizováno. Přihlaste se.");
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Chyba serveru.");
  }

  return res.json();
}

// --- Event handlers ---

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMessage();
  const email = el("loginEmail").value.trim().toLowerCase();
  const password = el("loginPassword").value;
  setLoading(loginBtn, true);

  try {
    const data = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    currentUser = data.user;
    csrfToken = data.csrf_token;
    updateUI();
    loginForm.reset();
  } catch (err) {
    showMessage(err.message || "Neplatný e-mail nebo heslo.");
  } finally {
    setLoading(loginBtn, false);
  }
});

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMessage();
  const email = el("registerEmail").value.trim().toLowerCase();
  const password = el("registerPassword").value;
  setLoading(registerBtn, true);

  try {
    const data = await apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    currentUser = data.user;
    csrfToken = data.csrf_token;
    updateUI();
    registerForm.reset();
  } catch (err) {
    showMessage(err.message || "Registrace se nezdařila.");
  } finally {
    setLoading(registerBtn, false);
  }
});

logoutBtn.addEventListener("click", async () => {
  clearMessage();
  setLoading(logoutBtn, true);
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
    currentUser = null;
    updateUI();
  } catch (err) {
    showMessage(err.message || "Odhlášení se nezdařilo.");
  } finally {
    setLoading(logoutBtn, false);
  }
});

toggleAuthBtn.addEventListener("click", () => {
  clearMessage();
  const showRegister = registerForm.style.display === "none";
  registerForm.style.display = showRegister ? "block" : "none";
  loginForm.style.display = showRegister ? "none" : "block";
  toggleAuthBtn.textContent = showRegister
    ? "Zpět na přihlášení"
    : "Vytvořit nový účet";
});

// --- Initialize ---
refreshAuthState();
