// Every call to the backend goes through here: adds the login token and turns errors into messages.
const TOKEN_KEY = "aiFoundryToken";

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } },
};

export class ApiError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields || {}; }
}

async function request(method, path, body) {
  const headers = { "Content-Type": "application/json" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  // prototype build: the API runs inside the browser (see src/demo/demoServer.js)
  if (import.meta.env.MODE === "prototype") {
    const { handleRequest } = await import("../demo/demoServer.js");
    const r = await handleRequest(method, path, body !== undefined ? JSON.parse(JSON.stringify(body)) : undefined, token);
    if (r.status === 401 && token) { tokenStore.set(null); window.dispatchEvent(new Event("auth:expired")); }
    if (r.status >= 400) throw new ApiError(r.status, r.data.error || "Something went wrong.", r.data.fields);
    return r.csv !== undefined ? r.csv : r.data;
  }
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  const isCsv = (res.headers.get("content-type") || "").includes("text/csv");
  const data = isCsv ? await res.text() : await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    tokenStore.set(null);
    window.dispatchEvent(new Event("auth:expired"));
  }
  if (!res.ok) throw new ApiError(res.status, data.error || "Something went wrong.", data.fields);
  return data;
}

export const api = {
  get: (p) => request("GET", p),
  post: (p, b = {}) => request("POST", p, b),
  put: (p, b) => request("PUT", p, b),
  patch: (p, b) => request("PATCH", p, b),
  del: (p) => request("DELETE", p),
};

// builds ?a=1&b=2 from an object, skipping empty values
export const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)).toString();
  return s ? `?${s}` : "";
};

export function downloadCsv(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
