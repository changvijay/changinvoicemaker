import { createHash, createHmac, timingSafeEqual } from "crypto";

// Single-user login. Credentials come from the environment:
//   APP_USERNAME, APP_PASSWORD  — the login
//   AUTH_SECRET (optional)      — signs session cookies; if unset it is derived from the
//                                 credentials, so changing the password logs everyone out.
// Sessions are stateless signed cookies, so they work on Vercel serverless functions too.

const COOKIE = "chang_session";
const SESSION_DAYS = 30;

const credentials = () => ({
  username: process.env.APP_USERNAME || "",
  password: process.env.APP_PASSWORD || "",
});

const secret = () => {
  const { username, password } = credentials();
  return process.env.AUTH_SECRET || createHash("sha256").update(`chang-invoice:${username}:${password}`).digest("hex");
};

const sign = (payload) => createHmac("sha256", secret()).update(payload).digest("base64url");

const safeEqual = (a, b) => {
  // Hash first so both buffers have the same length and the compare stays constant-time.
  const ha = createHash("sha256").update(String(a)).digest();
  const hb = createHash("sha256").update(String(b)).digest();
  return timingSafeEqual(ha, hb);
};

const makeToken = (username) => {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + SESSION_DAYS * 86_400_000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
};

const readToken = (token) => {
  if (!token || typeof token !== "string") return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature || !safeEqual(signature, sign(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    if (data.u !== credentials().username) return null;
    return data;
  } catch {
    return null;
  }
};

const getCookie = (req, name) => {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
};

const isHttps = (req) => req.secure || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";

const setSessionCookie = (req, res, value, maxAgeSeconds) => {
  const parts = [`${COOKIE}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAgeSeconds}`];
  if (isHttps(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
};

export const currentUser = (req) => readToken(getCookie(req, COOKIE))?.u || null;

// Simple per-IP brake on password guessing (per server instance).
const attempts = new Map();
const MAX_ATTEMPTS = 8;
const LOCK_MS = 15 * 60_000;
const clientIp = (req) => String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();

export const registerAuthRoutes = (app) => {
  app.post("/api/auth/login", (req, res) => {
    const { username, password } = credentials();
    if (!username || !password) {
      return res.status(503).json({
        success: false,
        message: "Login is not set up yet. Set APP_USERNAME and APP_PASSWORD in the server environment.",
      });
    }

    const ip = clientIp(req);
    const entry = attempts.get(ip);
    if (entry && entry.count >= MAX_ATTEMPTS && Date.now() - entry.first < LOCK_MS) {
      return res.status(429).json({ success: false, message: "Too many failed attempts. Try again in 15 minutes." });
    }

    const body = req.body || {};
    const userOk = safeEqual(String(body.username ?? "").trim(), username);
    const passOk = safeEqual(String(body.password ?? ""), password);
    if (!userOk || !passOk) {
      const fresh = !entry || Date.now() - entry.first >= LOCK_MS;
      attempts.set(ip, fresh ? { count: 1, first: Date.now() } : { ...entry, count: entry.count + 1 });
      return res.status(401).json({ success: false, message: "Wrong username or password." });
    }

    attempts.delete(ip);
    setSessionCookie(req, res, makeToken(username), SESSION_DAYS * 86_400);
    res.json({ success: true, user: { username } });
  });

  app.post("/api/auth/logout", (req, res) => {
    setSessionCookie(req, res, "", 0);
    res.json({ success: true });
  });

  app.get("/api/auth/me", (req, res) => {
    const user = currentUser(req);
    if (!user) return res.status(401).json({ success: false, message: "Not logged in." });
    res.json({ success: true, user: { username: user } });
  });
};

/** Blocks every /api route except the auth ones and the health check unless logged in. */
export const requireAuth = (req, res, next) => {
  if (req.path.startsWith("/auth/") || req.path === "/health") return next();
  if (currentUser(req)) return next();
  res.status(401).json({ success: false, message: "Please log in." });
};
