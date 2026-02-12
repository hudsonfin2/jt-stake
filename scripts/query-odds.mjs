import { getDb, closeDb } from './db.mjs';

const db = getDb();

// ── Odds formatting ─────────────────────────────────────────────
const useAmerican = process.argv.includes('--american') || process.argv.includes('-a');

function toAmerican(decimal) {
  if (typeof decimal !== 'number' || decimal <= 1) return decimal;
  return decimal >= 2
    ? `+${Math.round((decimal - 1) * 100)}`
    : `${Math.round(-100 / (decimal - 1))}`;
}

function fmtOdds(odds) {
  if (typeof odds !== 'number') return odds;
  return useAmerican ? toAmerican(odds) : odds.toFixed(2);
}

// ── Current odds (latest scrape run) ─────────────────────────────
function getCurrentOdds({ sport, game, marketName, player, line }) {
  const conditions = [];
  const params = {};

  if (sport)      { conditions.push('m.sport = @sport');           params.sport = sport; }
  if (game)       { conditions.push('m.game LIKE @game');          params.game = `%${game}%`; }
  if (marketName) { conditions.push('m.market_name LIKE @name');   params.name = `%${marketName}%`; }
  if (player)     { conditions.push('m.player LIKE @player');      params.player = `%${player}%`; }
  if (line != null) { conditions.push('m.line = @line');           params.line = line; }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT m.id as market_id, m.sport, m.league, m.game, m.grp, m.market_name, m.line, m.player, m.team, m.source,
           s.outcomes, s.scraped_at
    FROM markets m
    JOIN odds_snapshots s ON s.market_id = m.id
    ${where ? where + ' AND' : 'WHERE'} s.run_id = (SELECT MAX(id) FROM scrape_runs)
    ORDER BY m.game, m.grp, m.market_name, m.line
  `;
  return db.prepare(sql).all(params).map(r => ({
    ...r,
    outcomes: JSON.parse(r.outcomes),
  }));
}

// ── Odds history for a market ────────────────────────────────────
function getOddsHistory(marketId, limit = 100) {
  const sql = `
    SELECT s.scraped_at, s.outcomes, r.id as run_id
    FROM odds_snapshots s
    JOIN scrape_runs r ON r.id = s.run_id
    WHERE s.market_id = ?
    ORDER BY s.scraped_at DESC
    LIMIT ?
  `;
  return db.prepare(sql).all(marketId, limit).map(r => ({
    ...r,
    outcomes: JSON.parse(r.outcomes),
  }));
}

// ── Find markets ─────────────────────────────────────────────────
function findMarkets({ sport, game, player, marketName, limit = 50 }) {
  const conditions = [];
  const params = {};

  if (sport)      { conditions.push('sport = @sport');           params.sport = sport; }
  if (game)       { conditions.push('game LIKE @game');          params.game = `%${game}%`; }
  if (player)     { conditions.push('player LIKE @player');      params.player = `%${player}%`; }
  if (marketName) { conditions.push('market_name LIKE @name');   params.name = `%${marketName}%`; }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  params.limit = limit;
  return db.prepare(`SELECT id, sport, league, game, grp, market_name, line, player, team, source FROM markets ${where} ORDER BY sport, game LIMIT @limit`).all(params);
}

// ── CLI ──────────────────────────────────────────────────────────
const [,, cmd, ...rawArgs] = process.argv;
const args = rawArgs.filter(a => a !== '--american' && a !== '-a');

if (cmd === 'current') {
  const [sport, game] = args;
  if (!sport) { console.log('Usage: node query-odds.mjs current <sport> [game_substring]'); process.exit(1); }
  const results = getCurrentOdds({ sport, game });
  console.log(`${results.length} markets:\n`);
  for (const r of results) {
    const odds = r.outcomes.map(o => `${o.name}: ${fmtOdds(o.odds)}`).join(' | ');
    const player = r.player ? ` | ${r.player}` : '';
    const line = r.line != null ? ` ${r.line}` : '';
    console.log(`  [${r.market_id}] ${r.game} | ${r.grp} | ${r.market_name}${line}${player} | ${odds}`);
  }

} else if (cmd === 'history') {
  const marketId = parseInt(args[0]);
  if (!marketId) { console.log('Usage: node query-odds.mjs history <market_id>'); process.exit(1); }

  // Show market info
  const market = db.prepare('SELECT * FROM markets WHERE id = ?').get(marketId);
  if (!market) { console.log(`Market ${marketId} not found`); process.exit(1); }
  console.log(`Market: ${market.sport} > ${market.league} > ${market.game}`);
  console.log(`  ${market.market_name} ${market.line || ''} | ${market.player || '-'} (${market.source})\n`);

  const results = getOddsHistory(marketId);
  console.log(`${results.length} snapshots:`);
  for (const r of results) {
    const odds = r.outcomes.map(o => `${o.name}: ${fmtOdds(o.odds)}`).join(' | ');
    console.log(`  ${r.scraped_at} (run #${r.run_id}) | ${odds}`);
  }

} else if (cmd === 'find') {
  const params = {};
  for (let i = 0; i < args.length; i += 2) {
    params[args[i].replace('--', '')] = args[i + 1];
  }
  const results = findMarkets({ sport: params.sport, game: params.game, player: params.player, marketName: params.market });
  console.log(`${results.length} markets:\n`);
  for (const r of results) {
    const line = r.line != null ? ` ${r.line}` : '';
    console.log(`  [${r.id}] ${r.sport} | ${r.game} | ${r.grp} | ${r.market_name}${line} | ${r.player || '-'} (${r.source})`);
  }

} else if (cmd === 'stats') {
  const stats = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM markets) as total_markets,
      (SELECT COUNT(*) FROM scrape_runs) as total_runs,
      (SELECT COUNT(*) FROM odds_snapshots) as total_snapshots,
      (SELECT MAX(finished_at) FROM scrape_runs) as last_run
  `).get();
  console.log('Database stats:', stats);

  const bySport = db.prepare(`SELECT sport, COUNT(*) as cnt FROM markets GROUP BY sport ORDER BY cnt DESC`).all();
  console.log('\nMarkets by sport:');
  for (const r of bySport) console.log(`  ${r.sport.padEnd(25)} ${r.cnt}`);

  const byGroup = db.prepare(`SELECT grp, COUNT(*) as cnt FROM markets GROUP BY grp ORDER BY cnt DESC LIMIT 15`).all();
  console.log('\nMarkets by group (top 15):');
  for (const r of byGroup) console.log(`  ${r.grp.padEnd(25)} ${r.cnt}`);

} else {
  console.log('Usage:');
  console.log('  node scripts/query-odds.mjs current <sport> [game_substring]');
  console.log('  node scripts/query-odds.mjs history <market_id>');
  console.log('  node scripts/query-odds.mjs find --sport X --game Y --player Z --market W');
  console.log('  node scripts/query-odds.mjs stats');
  console.log('\nFlags:');
  console.log('  --american, -a    Display odds in American format');
}

closeDb();
