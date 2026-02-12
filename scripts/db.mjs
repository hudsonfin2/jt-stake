import { createRequire } from 'module';
import { createHash } from 'crypto';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, '..', 'data', 'odds.db');

let _db = null;

export function getDb() {
  if (_db) return _db;
  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');
  _db.pragma('synchronous = NORMAL');
  _db.pragma('foreign_keys = ON');
  initSchema(_db);
  return _db;
}

function initSchema(db) {
  // Migration: add event_status column to existing DBs
  try { db.exec(`ALTER TABLE markets ADD COLUMN event_status TEXT`); } catch {}

  db.exec(`
    CREATE TABLE IF NOT EXISTS scrape_runs (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at    TEXT    NOT NULL,
      finished_at   TEXT,
      market_count  INTEGER DEFAULT 0,
      source_script TEXT    DEFAULT 'find-all-props.mjs'
    );

    CREATE TABLE IF NOT EXISTS markets (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      market_key    TEXT    NOT NULL UNIQUE,
      sport         TEXT    NOT NULL,
      league        TEXT    NOT NULL,
      game          TEXT    NOT NULL,
      start_time    TEXT,
      event_status  TEXT,
      grp           TEXT    NOT NULL,
      market_name   TEXT    NOT NULL,
      line          REAL,
      player        TEXT,
      team          TEXT,
      source        TEXT    NOT NULL,
      outcome_names TEXT    NOT NULL,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS odds_snapshots (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id      INTEGER NOT NULL REFERENCES scrape_runs(id),
      market_id   INTEGER NOT NULL REFERENCES markets(id),
      outcomes    TEXT    NOT NULL,
      scraped_at  TEXT    NOT NULL,
      UNIQUE(run_id, market_id)
    );

    CREATE INDEX IF NOT EXISTS idx_markets_sport        ON markets(sport);
    CREATE INDEX IF NOT EXISTS idx_markets_game          ON markets(game);
    CREATE INDEX IF NOT EXISTS idx_markets_player        ON markets(player) WHERE player IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_markets_sport_league  ON markets(sport, league);
    CREATE INDEX IF NOT EXISTS idx_markets_market_name   ON markets(market_name);
    CREATE INDEX IF NOT EXISTS idx_markets_event_status  ON markets(event_status);
    CREATE INDEX IF NOT EXISTS idx_snapshots_market      ON odds_snapshots(market_id);
    CREATE INDEX IF NOT EXISTS idx_snapshots_run         ON odds_snapshots(run_id);
    CREATE INDEX IF NOT EXISTS idx_snapshots_market_time ON odds_snapshots(market_id, scraped_at);
  `);
}

export function computeMarketKey(row) {
  const outcomeNames = row.outcomes
    .map(o => o.name)
    .sort()
    .join('|');

  const canonical = [
    row.sport,
    row.league,
    row.game,
    row.group,
    row.market,
    row.line ?? '',
    row.player || '',
    row.team || '',
    row.source,
    outcomeNames,
  ].join('\x00');

  return createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

export function ingestSnapshot(rows) {
  const db = getDb();
  const now = new Date().toISOString();

  const insertRun = db.prepare(
    `INSERT INTO scrape_runs (started_at, market_count) VALUES (?, ?)`
  );
  const { lastInsertRowid: runId } = insertRun.run(now, rows.length);

  const upsertMarket = db.prepare(`
    INSERT INTO markets (market_key, sport, league, game, start_time, event_status, grp, market_name, line, player, team, source, outcome_names)
    VALUES (@market_key, @sport, @league, @game, @start_time, @event_status, @grp, @market_name, @line, @player, @team, @source, @outcome_names)
    ON CONFLICT(market_key) DO UPDATE SET
      start_time = excluded.start_time,
      event_status = excluded.event_status
    RETURNING id
  `);

  const getLatestOutcomes = db.prepare(`
    SELECT outcomes FROM odds_snapshots
    WHERE market_id = ? ORDER BY scraped_at DESC LIMIT 1
  `);

  const insertSnapshot = db.prepare(`
    INSERT OR IGNORE INTO odds_snapshots (run_id, market_id, outcomes, scraped_at)
    VALUES (?, ?, ?, ?)
  `);

  let inserted = 0;
  let unchanged = 0;

  const ingestAll = db.transaction((rows) => {
    for (const row of rows) {
      const key = computeMarketKey(row);
      const outcomeNames = JSON.stringify(row.outcomes.map(o => o.name).sort());

      const result = upsertMarket.get({
        market_key: key,
        sport: row.sport,
        league: row.league,
        game: row.game,
        start_time: row.startTime || null,
        event_status: row.fixtureStatus || null,
        grp: row.group,
        market_name: row.market,
        line: row.line ?? null,
        player: row.player || null,
        team: row.team || null,
        source: row.source,
        outcome_names: outcomeNames,
      });

      const marketId = result.id;
      const outcomes = JSON.stringify(row.outcomes);

      const prev = getLatestOutcomes.get(marketId);
      if (prev && prev.outcomes === outcomes) {
        unchanged++;
        continue;
      }

      insertSnapshot.run(runId, marketId, outcomes, now);
      inserted++;
    }
  });

  ingestAll(rows);

  db.prepare(`UPDATE scrape_runs SET finished_at = ?, market_count = ? WHERE id = ?`)
    .run(new Date().toISOString(), inserted, runId);

  return { runId, inserted, unchanged };
}

export function closeDb() {
  if (_db) { _db.close(); _db = null; }
}
