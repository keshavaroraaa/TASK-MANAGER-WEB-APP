const guest = new URLSearchParams(location.search).has("guest");
const API_BASE = "https://task-manager-backend-21.onrender.com";

async function apiRequest(endpoint, method = "GET", body) {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem("token");
  if (token) headers.Authorization = "Bearer " + token;
  let response;
  try {
    response = await fetch(API_BASE + endpoint, {
      method,
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(65000),
    });
  } catch {
    throw new Error(
      "Can't reach the account server. Check your connection or try again in a minute.",
    );
  }
  if (response.status === 401 && token && endpoint.startsWith("/api/tasks")) {
    logout();
    throw new Error("Please sign in again.");
  }
  const data = await response.json().catch(() => null);
  if (!data || !response.ok)
    throw new Error(
      data?.message || "Account service unavailable. Please try again later.",
    );
  return data;
}

function showError(element, message) {
  element.textContent = message;
  element.classList.remove("hidden");
}
function requireAuth() {
  if (!guest && !localStorage.getItem("token")) location.replace("login.html");
}
function redirectIfLoggedIn() {
  if (localStorage.getItem("token")) location.replace("dashboard.html");
}
function logout() {
  if (!guest) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  }
  location.href = "index.html";
}
