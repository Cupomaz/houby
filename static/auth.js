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

function showMessage(text, kind = "error") {
  authMessage.textContent = text;
  authMessage.className = "auth-message " + kind;
}

function clearMessage() {
  authMessage.textContent = "";
  authMessage.className = "auth-message";
}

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
    loginForm.style.display = "none";
    registerForm.style.display = "none";
    toggleAuthBtn.style.display = "none";
    logoutBtn.style.display = "inline-block";
    userDisplay.textContent = "Přihlášeno jako " + (currentUser.email || "");
  } else {
    loginForm.style.display = "block";
    registerForm.style.display = "none";
    toggleAuthBtn.style.display = "inline-block";
    logoutBtn.style.display = "none";
    userDisplay.textContent = "";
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
