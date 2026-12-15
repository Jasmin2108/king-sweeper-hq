"use strict";
const path = require("path");
const fs = require("fs");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const PORT = process.env.PORT || 3000;
const USERNAME = "KING__";
const X_HANDLE = "KING_sweeper";
const WALLET = "75fKcDkNUNzpBigDd3znWYiwFVhAgFGMxUMh3pCs9EPu"; // resolved from pump.fun /users/KING__
const USER_ID = "57d9fd72-eebd-438f-ba8e-1e816089987d";
const COINS = [
  "5yC9BM8KUsJTPbWPLfA2N8qH1s9V8DQ3Vcw1G6Jdpump",
  "F5eymT86pT8TEV81WbNviTX9RgyNTJ4jausUgfnipump",
  "Bf8jtQqWvNHkxVPfXcasxKkFkbrvuMNVbaq6EDxnpump",
];

const app = express();
app.set("trust proxy", true);
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 4096, cors: { origin: false } });

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

/* ---------- tiny cached fetch helper ---------- */
const cache = new Map();
async function cached(key, ttlMs, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  if (hit && hit.p) return hit.p; // in-flight
  const p = loader().then((v) => { cache.set(key, { t: Date.now(), v }); return v; })
    .catch((e) => { cache.delete(key); if (hit && hit.v) return hit.v; throw e; });
  cache.set(key, { t: hit ? hit.t : 0, v: hit && hit.v, p });
  return p;
}

const PUMP_HEADERS = {
  Origin: "https://pump.fun",
  Referer: "https://pump.fun/",
  "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  Accept: "application/json",
};
async function jget(url, headers = {}, timeout = 12000) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(url.split("?")[0] + " -> HTTP " + r.status);
  return r.json();
}
const pump = (p) => jget("https://frontend-api-v3.pump.fun" + p, PUMP_HEADERS);

function loadSnapshot() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, "data", "snapshot.json"), "utf8")); }
  catch { return null; }
}

/* ---------- /api/profile : pump.fun profile, callouts, created coins, holdings, on-chain activity ---------- */
async function buildProfile() {
  const [user, created, portfolio, pin] = await Promise.allSettled([
    pump("/users/" + USERNAME),
    pump("/coins-v2/user-created-coins/" + WALLET + "/public?limit=20&offset=0"),
    pump("/user-portfolio/" + USER_ID + "/public"),
    pump("/callout/profile-pin/" + USER_ID),
  ]);
  if (user.status !== "fulfilled" && portfolio.status !== "fulfilled" && created.status !== "fulfilled") {
    throw new Error("pump.fun API unreachable: " + (user.reason && user.reason.message));
  }
  const u = user.status === "fulfilled" ? user.value : {};
  const positions = portfolio.status === "fulfilled" ? portfolio.value.positions || [] : [];
  const pos = (p) => ({
    mint: p.coinMint,
    name: p.coin && p.coin.name,
    symbol: p.coin && p.coin.symbol,
    image: p.coin && p.coin.imageUri,
    marketCapUsd: p.coin && p.coin.marketCapUsd,
    valueUsd: p.valueUsd,
    amountHeld: p.amountHeld,
    pnlUsd: p.pnlUsd,
    pnlPct: p.pnlPercentage,
    realizedPnlUsd: p.realizedPnlUsd,
    exited: p.isExited,
    spam: !!p.potentialSpam,
    tradeCount: p.tradeCount,
    updatedAt: p.updatedAt,
  });
  const callouts = positions.filter((p) => p.callout).map((p) => ({
    ...pos(p),
    id: p.callout.calloutId,
    thesis: p.callout.thesis,
    calledAtMcap: p.callout.calledOutAtMcap,
    multiple: p.callout.multiple,
    maxMultiplier: p.callout.maxMultiplier,
    time: p.callout.calloutTimestamp,
    likes: p.callout.likes,
    views: p.callout.viewCount,
    replies: p.callout.replyCount,
  })).sort((a, b) => new Date(b.time) - new Date(a.time));
  const holdings = positions.filter((p) => !p.isExited && (p.valueUsd || 0) > 1)
    .sort((a, b) => b.valueUsd - a.valueUsd).slice(0, 15).map(pos);
  const totalValue = positions.filter((p) => !p.isExited).reduce((s, p) => s + (p.valueUsd || 0), 0);
  const pinned = pin.status === "fulfilled" && pin.value && pin.value.position ? pin.value.position : null;
  return {
    source: "pump.fun",
    fetchedAt: new Date().toISOString(),
    profile: {
      username: u.username || USERNAME, wallet: u.address || WALLET, bio: u.bio, xUsername: u.x_username || X_HANDLE,
      followers: u.followers, following: u.following, image: u.profile_image, header: u.header_image_url,
    },
    pinned: pinned && {
      mint: pinned.coinMint, thesis: pinned.callout && pinned.callout.thesis, time: pinned.callout && pinned.callout.calloutTimestamp,
      pnlUsd: pinned.pnlUsd, pnlPct: pinned.pnlPercentage, amountHeld: pinned.amountHeld,
      multiple: pinned.callout && pinned.callout.multiple, maxMultiplier: pinned.callout && pinned.callout.maxMultiplier,
    },
    created: created.status === "fulfilled" ? (created.value.coins || []).map((c) => ({
      mint: c.mint, name: c.name, symbol: c.symbol, image: c.image_uri, createdAt: c.created_timestamp,
      athMcap: c.ath_market_cap, complete: c.complete, lastTrade: c.last_trade_timestamp,
    })) : [],
    callouts,
    holdings,
    portfolio: { positionCount: positions.length, openValueUsd: totalValue },
  };
}

async function buildActivity() {
  const r = await fetch("https://api.mainnet-beta.solana.com", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSignaturesForAddress", params: [WALLET, { limit: 15 }] }),
    signal: AbortSignal.timeout(10000),
  });
  const j = await r.json();
  if (!j.result) throw new Error("rpc error");
  return j.result.map((s) => ({ signature: s.signature, time: s.blockTime ? s.blockTime * 1000 : null, ok: !s.err }));
}

app.get("/api/profile", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  let data;
  try {
    data = await cached("profile", 45000, buildProfile);
  } catch (e) {
    const snap = loadSnapshot();
    if (!snap) return res.status(502).json({ error: String(e.message) });
    data = { ...snap, stale: true, error: String(e.message) };
  }
  let activity = [];
  try { activity = await cached("activity", 45000, buildActivity); } catch {}
  res.json({ ...data, activity });
});

/* ---------- /api/coins : DexScreener ---------- */
app.get("/api/coins", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const arr = await cached("coins", 15000, () =>
      jget("https://api.dexscreener.com/tokens/v1/solana/" + COINS.join(",")));
    const out = COINS.map((mint) => {
      const pairs = arr.filter((p) => p.baseToken && p.baseToken.address === mint);
      pairs.sort((a, b) => ((b.liquidity && b.liquidity.usd) || 0) - ((a.liquidity && a.liquidity.usd) || 0));
      const p = pairs[0];
      if (!p) return { mint, pumpUrl: "https://pump.fun/coin/" + mint };
      return {
        mint, name: p.baseToken.name, symbol: p.baseToken.symbol, pair: p.pairAddress, dex: p.dexId,
        priceUsd: p.priceUsd, marketCap: p.marketCap || p.fdv, fdv: p.fdv, liquidityUsd: p.liquidity && p.liquidity.usd,
        volume24h: p.volume && p.volume.h24, change: p.priceChange, txns24h: p.txns && p.txns.h24,
        image: p.info && p.info.imageUrl, url: p.url, pumpUrl: "https://pump.fun/coin/" + mint,
      };
    });
    res.json({ fetchedAt: new Date().toISOString(), coins: out });
  } catch (e) {
    res.status(502).json({ error: String(e.message) });
  }
});

app.get("/api/config", (req, res) => res.json({ username: USERNAME, xHandle: X_HANDLE, wallet: WALLET, coins: COINS }));
app.get("/healthz", (req, res) => res.send("ok"));
app.use(express.static(path.join(__dirname, "public"), { maxAge: "1h" }));

/* ---------- live chat (Socket.IO) ---------- */
const HISTORY_MAX = 200, MSG_MAX = 300, NICK_MAX = 20;
const history = [];
let nextId = 1;
const clean = (s, max) => String(s == null ? "" : s)
  .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ")
  .replace(/\s+/g, " ").trim().slice(0, max);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const ipConns = new Map();
io.use((socket, next) => {
  const ip = socket.handshake.headers["x-forwarded-for"]
    ? String(socket.handshake.headers["x-forwarded-for"]).split(",")[0].trim() : socket.handshake.address;
  socket.data.ip = ip;
  const n = ipConns.get(ip) || 0;
  if (n >= 8) return next(new Error("too many connections"));
  ipConns.set(ip, n + 1);
  next();
});

io.on("connection", (socket) => {
  const stamps = [];
  let lastMsg = 0;
  socket.emit("history", history);
  io.emit("online", io.engine.clientsCount);

  socket.on("chat", (payload, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    if (!payload || typeof payload !== "object") return reply({ ok: false, error: "bad request" });
    const nick = clean(payload.nick, NICK_MAX);
    const text = clean(payload.text, MSG_MAX);
    if (nick.length < 2) return reply({ ok: false, error: "Nickname must be 2-" + NICK_MAX + " characters" });
    if (!text) return reply({ ok: false, error: "Empty message" });
    const now = Date.now();
    while (stamps.length && now - stamps[0] > 10000) stamps.shift();
    if (now - lastMsg < 800 || stamps.length >= 5) return reply({ ok: false, error: "Slow down a little" });
    lastMsg = now; stamps.push(now);
    // Stored as plain text (control chars stripped, length capped); the client renders with textContent, so HTML can never execute.
    const msg = { id: nextId++, nick, text, ts: now };
    history.push(msg);
    if (history.length > HISTORY_MAX) history.shift();
    io.emit("chat", msg);
    reply({ ok: true });
  });

  socket.on("disconnect", () => {
    const ip = socket.data.ip;
    const n = (ipConns.get(ip) || 1) - 1;
    if (n <= 0) ipConns.delete(ip); else ipConns.set(ip, n);
    io.emit("online", io.engine.clientsCount);
  });
});

server.listen(PORT, () => console.log("KING Sweeper HQ listening on " + PORT));
