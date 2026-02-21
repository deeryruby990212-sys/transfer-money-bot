import Database from "better-sqlite3";

const db = new Database("dev.sqlite");
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  discord_user_id TEXT NOT NULL,
  stripe_account_id TEXT,
  charges_enabled INTEGER DEFAULT 0,
  payouts_enabled INTEGER DEFAULT 0,
  details_submitted INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(guild_id, discord_user_id)
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  payer_id TEXT NOT NULL,
  payee_id TEXT NOT NULL,
  amount TEXT NOT NULL,
  currency TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL,
  checkout_session_id TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  paid_at TEXT
);
`);

export function upsertUser({ guildId, discordUserId }) {
  db.prepare(`
    INSERT INTO users (guild_id, discord_user_id)
    VALUES (?, ?)
    ON CONFLICT(guild_id, discord_user_id)
    DO UPDATE SET updated_at = datetime('now')
  `).run(guildId, discordUserId);
}

export function setStripeAccount({ guildId, discordUserId, stripeAccountId }) {
  db.prepare(`
    UPDATE users
    SET stripe_account_id = ?, updated_at = datetime('now')
    WHERE guild_id = ? AND discord_user_id = ?
  `).run(stripeAccountId, guildId, discordUserId);
}

export function setStripeStatus({ guildId, discordUserId, chargesEnabled, payoutsEnabled, detailsSubmitted }) {
  db.prepare(`
    UPDATE users
    SET charges_enabled = ?,
        payouts_enabled = ?,
        details_submitted = ?,
        updated_at = datetime('now')
    WHERE guild_id = ? AND discord_user_id = ?
  `).run(chargesEnabled ? 1 : 0, payoutsEnabled ? 1 : 0, detailsSubmitted ? 1 : 0, guildId, discordUserId);
}

export function getUser({ guildId, discordUserId }) {
  return db.prepare(`
    SELECT * FROM users
    WHERE guild_id = ? AND discord_user_id = ?
  `).get(guildId, discordUserId);
}

export function insertPayment({ id, guildId, payerId, payeeId, amount, currency, note, status, sessionId }) {
  db.prepare(`
    INSERT INTO payments (id, guild_id, payer_id, payee_id, amount, currency, note, status, checkout_session_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, guildId, payerId, payeeId, String(amount), currency, note || "", status, sessionId || null);
}

export function markPaymentPaid({ id, sessionId }) {
  db.prepare(`
    UPDATE payments
    SET status = 'paid',
        paid_at = datetime('now')
    WHERE id = ? OR checkout_session_id = ?
  `).run(id, sessionId);
}

export function getPaymentById(id) {
  return db.prepare(`SELECT * FROM payments WHERE id = ?`).get(id);
}