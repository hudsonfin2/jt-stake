import { gzipSync } from 'zlib';
import { mkdirSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getDb, closeDb } from './db.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ARCHIVE_DIR = join(__dirname, '..', 'data', 'archive');

// Hours after start_time before we consider an event finished (fallback)
const SPORT_DURATIONS = {
  basketball:          3,
  'american-football': 4,
  baseball:            4,
  'ice-hockey':        3,
  soccer:              2.5,
  tennis:              4,
  cricket:             8,
  mma:                 2,
  boxing:              2,
  rugby:               2.5,
  'rugby-union':       2.5,
  'rugby-league':      2.5,
  volleyball:          2.5,
  handball:            2,
  'table-tennis':      1.5,
  // esports
  'counter-strike':    3,
  dota2:               3,
  'league-of-legends': 3,
  valorant:            3,
  'call-of-duty':      3,
};
const DEFAULT_DURATION = 3;

const TERMINAL_STATUSES = new Set([
  'ended', 'finished', 'closed', 'cancelled', 'abandoned',
  'retired', 'walkover', 'resolved',
]);

function isEventFinished(startTime, sport, eventStatus) {
  // Primary: check API status
  if (eventStatus && TERMINAL_STATUSES.has(eventStatus.toLowerCase())) {
    return true;
  }

  // Fallback: time-based
  if (!startTime) return false;
  const start = new Date(startTime);
  if (isNaN(start.getTime())) return false;
  const durationMs = (SPORT_DURATIONS[sport] || DEFAULT_DURATION) * 3600_000;
  return Date.now() > start.getTime() + durationMs;
}

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function findFinishedEvents(db) {
  // Get distinct events (without GROUP_CONCAT to avoid truncation)
  const events = db.prepare(`
    SELECT sport, league, game, start_time, event_status, COUNT(*) as market_count
    FROM markets
    GROUP BY sport, league, game
  `).all();

  const finished = events.filter(e => isEventFinished(e.start_time, e.sport, e.event_status));

  // Fetch actual market IDs separately (avoids GROUP_CONCAT length limit)
  const getIds = db.prepare('SELECT id FROM markets WHERE sport = ? AND league = ? AND game = ?');
  for (const e of finished) {
    e.marketIds = getIds.all(e.sport, e.league, e.game).map(r => r.id);
  }

  return finished;
}

function buildArchiveJson(db, event) {
  const marketIds = event.marketIds;
  const placeholders = marketIds.map(() => '?').join(',');

  // Batch fetch all markets and snapshots (2 queries total instead of 2*N)
  const allMarkets = db.prepare(
    `SELECT * FROM markets WHERE id IN (${placeholders})`
  ).all(...marketIds);

  const allSnapshots = db.prepare(
    `SELECT market_id, scraped_at, outcomes, run_id
     FROM odds_snapshots
     WHERE market_id IN (${placeholders})
     ORDER BY scraped_at ASC`
  ).all(...marketIds);

  // Group snapshots by market_id
  const snapshotsByMarket = new Map();
  for (const s of allSnapshots) {
    if (!snapshotsByMarket.has(s.market_id)) snapshotsByMarket.set(s.market_id, []);
    snapshotsByMarket.get(s.market_id).push({
      run_id: s.run_id,
      scraped_at: s.scraped_at,
      outcomes: JSON.parse(s.outcomes),
    });
  }

  const markets = allMarkets.map(market => ({
    market_key: market.market_key,
    grp: market.grp,
    market_name: market.market_name,
    line: market.line,
    player: market.player,
    team: market.team,
    source: market.source,
    outcome_names: JSON.parse(market.outcome_names),
    created_at: market.created_at,
    snapshots: snapshotsByMarket.get(market.id) || [],
  }));

  return {
    event: {
      sport: event.sport,
      league: event.league,
      game: event.game,
      startTime: event.start_time,
      status: event.event_status,
    },
    markets,
    archived_at: new Date().toISOString(),
  };
}

function archiveEvent(db, event) {
  const archive = buildArchiveJson(db, event);
  const json = JSON.stringify(archive);
  const compressed = gzipSync(Buffer.from(json), { level: 6 });

  // Determine date directory from start_time
  const startDate = event.start_time ? new Date(event.start_time) : new Date();
  const dateStr = isNaN(startDate.getTime())
    ? new Date().toISOString().slice(0, 10)
    : startDate.toISOString().slice(0, 10);

  const dir = join(ARCHIVE_DIR, dateStr);
  mkdirSync(dir, { recursive: true });

  const slug = slugify(`${event.sport}-${event.league}-${event.game}`);
  const filePath = join(dir, `${slug}.json.gz`);
  writeFileSync(filePath, compressed);

  return {
    file: filePath,
    marketCount: archive.markets.length,
    snapshotCount: archive.markets.reduce((sum, m) => sum + m.snapshots.length, 0),
    compressedSize: compressed.length,
    rawSize: json.length,
  };
}

function deleteArchivedData(db, event) {
  const marketIds = event.marketIds;
  const placeholders = marketIds.map(() => '?').join(',');

  const deleteOp = db.transaction(() => {
    const snapDeleted = db.prepare(
      `DELETE FROM odds_snapshots WHERE market_id IN (${placeholders})`
    ).run(...marketIds).changes;

    const mktDeleted = db.prepare(
      `DELETE FROM markets WHERE id IN (${placeholders})`
    ).run(...marketIds).changes;

    // Clean up orphaned scrape_runs (no remaining snapshots)
    const runsDeleted = db.prepare(`
      DELETE FROM scrape_runs
      WHERE id NOT IN (SELECT DISTINCT run_id FROM odds_snapshots)
    `).run().changes;

    return { snapshots: snapDeleted, markets: mktDeleted, runs: runsDeleted };
  });

  return deleteOp();
}

export async function runArchival({ verbose = false } = {}) {
  const stats = {
    archived: 0,
    deleted: { markets: 0, snapshots: 0, runs: 0 },
    errors: 0,
    files: [],
  };

  const db = getDb();

  try {
    const finished = findFinishedEvents(db);
    if (finished.length === 0) {
      if (verbose) console.log('  No events ready for archival');
      return stats;
    }

    if (verbose) console.log(`  Found ${finished.length} finished events to archive`);

    for (const event of finished) {
      try {
        const result = archiveEvent(db, event);
        const deleted = deleteArchivedData(db, event);

        stats.archived++;
        stats.deleted.markets += deleted.markets;
        stats.deleted.snapshots += deleted.snapshots;
        stats.deleted.runs += deleted.runs;
        stats.files.push(result.file);

        if (verbose) {
          const ratio = ((1 - result.compressedSize / result.rawSize) * 100).toFixed(0);
          console.log(`  Archived: ${event.game} — ${result.marketCount} markets, ${result.snapshotCount} snapshots (${ratio}% compression)`);
        }
      } catch (err) {
        stats.errors++;
        console.error(`  Archive failed for "${event.game}":`, err.message);
      }
    }

    // VACUUM if we deleted anything
    if (stats.deleted.markets > 0) {
      db.pragma('optimize');
      db.exec('VACUUM');
      if (verbose) console.log('  VACUUM complete');
    }
  } catch (err) {
    console.error('  Archival error (non-fatal):', err.message);
  }

  return stats;
}

// CLI entry point
if (process.argv[1] && process.argv[1].endsWith('archive.mjs')) {
  const verbose = true;
  console.log('=== MANUAL ARCHIVE RUN ===\n');

  const stats = await runArchival({ verbose });

  console.log(`\n=== SUMMARY ===`);
  console.log(`  Events archived: ${stats.archived}`);
  console.log(`  Markets deleted: ${stats.deleted.markets}`);
  console.log(`  Snapshots deleted: ${stats.deleted.snapshots}`);
  console.log(`  Runs cleaned up: ${stats.deleted.runs}`);
  console.log(`  Errors: ${stats.errors}`);
  if (stats.files.length > 0) {
    console.log(`  Files created:`);
    for (const f of stats.files) console.log(`    ${f}`);
  }

  closeDb();
}
