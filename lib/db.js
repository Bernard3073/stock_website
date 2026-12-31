import { createClient } from "@libsql/client";
import crypto from "crypto";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url) {
  throw new Error(
    "TURSO_DATABASE_URL is not set. Add it (and TURSO_AUTH_TOKEN if remote) to .env.local locally and to your host's environment variables in production."
  );
}

const client = createClient({ url, authToken });

let initPromise = null;

async function ensureInit() {
  if (!initPromise) {
    initPromise = (async () => {
      await client.execute(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT,
          image TEXT,
          password_hash TEXT,
          provider TEXT NOT NULL,
          created_at TEXT NOT NULL
        )
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS watchlist_entries (
          user_id TEXT NOT NULL,
          symbol TEXT NOT NULL,
          note TEXT DEFAULT '',
          added_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, symbol)
        )
      `);
      await client.execute(`
        CREATE INDEX IF NOT EXISTS idx_watchlist_user ON watchlist_entries (user_id)
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS portfolio_reports (
          user_id TEXT NOT NULL,
          lang TEXT NOT NULL,
          symbols TEXT NOT NULL,
          report TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, lang)
        )
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS signal_history (
          symbol TEXT NOT NULL,
          day TEXT NOT NULL,
          rules INTEGER NOT NULL,
          label TEXT NOT NULL,
          score REAL NOT NULL,
          price REAL,
          PRIMARY KEY (symbol, day)
        )
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS ai_runs (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          created_at TEXT NOT NULL
        )
      `);
    })().catch((err) => {
      // Reset so a retry can succeed if the first call hit a transient error
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

// ---------- Users ----------

export async function findUserByEmail(email) {
  if (!email) return null;
  await ensureInit();
  const result = await client.execute({
    sql: "SELECT * FROM users WHERE email = ?",
    args: [email.trim().toLowerCase()]
  });
  return result.rows[0] || null;
}

export async function findUserById(id) {
  if (!id) return null;
  await ensureInit();
  const result = await client.execute({
    sql: "SELECT * FROM users WHERE id = ?",
    args: [id]
  });
  return result.rows[0] || null;
}

export async function createUser({ email, name, image, passwordHash, provider }) {
  if (!email || !provider) throw new Error("email and provider required");
  await ensureInit();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await client.execute({
    sql: `INSERT INTO users (id, email, name, image, password_hash, provider, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [id, email.trim().toLowerCase(), name || null, image || null, passwordHash || null, provider, now]
  });
  return findUserById(id);
}

export async function findOrCreateOAuthUser({ email, name, image, provider }) {
  const existing = await findUserByEmail(email);
  if (existing) {
    if ((!existing.name && name) || (!existing.image && image)) {
      await client.execute({
        sql: "UPDATE users SET name = COALESCE(?, name), image = COALESCE(?, image) WHERE id = ?",
        args: [name || null, image || null, existing.id]
      });
      return findUserById(existing.id);
    }
    return existing;
  }
  return createUser({ email, name, image, provider, passwordHash: null });
}

// ---------- Watchlist ----------

export async function getWatchlist(userId) {
  if (!userId) return [];
  await ensureInit();
  const result = await client.execute({
    sql: "SELECT symbol, note, added_at, updated_at FROM watchlist_entries WHERE user_id = ? ORDER BY added_at DESC",
    args: [userId]
  });
  return result.rows.map((row) => ({
    symbol: row.symbol,
    note: row.note || "",
    addedAt: row.added_at,
    updatedAt: row.updated_at
  }));
}

export async function replaceWatchlist(userId, entries) {
  if (!userId) throw new Error("userId required");
  await ensureInit();

  const statements = [
    {
      sql: "DELETE FROM watchlist_entries WHERE user_id = ?",
      args: [userId]
    }
  ];

  const now = new Date().toISOString();
  for (const item of Array.isArray(entries) ? entries : []) {
    const symbol = typeof item.symbol === "string" ? item.symbol.trim().toUpperCase() : "";
    if (!symbol) continue;
    statements.push({
      sql: `INSERT INTO watchlist_entries (user_id, symbol, note, added_at, updated_at)
            VALUES (?, ?, ?, ?, ?)`,
      args: [
        userId,
        symbol,
        typeof item.note === "string" ? item.note : "",
        item.addedAt || now,
        now
      ]
    });
  }

  // `batch("write")` runs every statement in a single transaction; either all
  // succeed or none of them do.
  await client.batch(statements, "write");
}

// ---------- AI portfolio reports ----------

export async function getPortfolioReport(userId, lang) {
  await ensureInit();
  const result = await client.execute({
    sql: "SELECT symbols, report, created_at FROM portfolio_reports WHERE user_id = ? AND lang = ?",
    args: [userId, lang]
  });
  const row = result.rows[0];
  return row ? { symbols: row.symbols, report: JSON.parse(row.report), createdAt: row.created_at } : null;
}

export async function savePortfolioReport(userId, lang, symbols, report) {
  await ensureInit();
  const now = new Date().toISOString();
  await client.execute({
    sql: `INSERT OR REPLACE INTO portfolio_reports (user_id, lang, symbols, report, created_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [userId, lang, symbols, JSON.stringify(report), now]
  });
  return now;
}

/** Counts a run against the limits for the last 24 hours; null when one is reached. */
export async function claimAiRun(userId, userLimit, siteLimit) {
  await ensureInit();
  const id = crypto.randomUUID();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  // One statement, so that requests at the same moment cannot both take the last run.
  const result = await client.execute({
    sql: `INSERT INTO ai_runs (id, user_id, created_at)
          SELECT ?, ?, ?
          WHERE (SELECT COUNT(*) FROM ai_runs WHERE user_id = ? AND created_at > ?) < ?
            AND (SELECT COUNT(*) FROM ai_runs WHERE created_at > ?) < ?`,
    args: [id, userId, new Date().toISOString(), userId, since, userLimit, since, siteLimit]
  });
  return result.rowsAffected === 1 ? id : null;
}

export async function releaseAiRun(id) {
  await client.execute({ sql: "DELETE FROM ai_runs WHERE id = ?", args: [id] });
}

// ---------- Signal history ----------

/** Symbols on any watchlist, the most watched first. */
export async function getTrackedSymbols(limit) {
  await ensureInit();
  const result = await client.execute({
    sql: "SELECT symbol FROM watchlist_entries GROUP BY symbol ORDER BY COUNT(*) DESC, symbol LIMIT ?",
    args: [limit]
  });
  return result.rows.map((row) => row.symbol);
}

export async function saveSignalRows(rows, rules) {
  if (rows.length === 0) return;
  await ensureInit();
  await client.batch(
    rows.map(({ symbol, day, label, score, price }) => ({
      sql: `INSERT OR REPLACE INTO signal_history (symbol, day, rules, label, score, price)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [symbol, day, rules, label, score, price]
    })),
    "write"
  );
}

export async function getSignalRows(symbols, rules) {
  if (symbols.length === 0) return [];
  await ensureInit();
  const result = await client.execute({
    sql: `SELECT symbol, day, label, score, price FROM signal_history
          WHERE rules = ? AND symbol IN (${symbols.map(() => "?").join(", ")}) ORDER BY symbol, day`,
    args: [rules, ...symbols]
  });
  return result.rows.map(({ symbol, day, label, score, price }) => ({ symbol, day, label, score, price }));
}
