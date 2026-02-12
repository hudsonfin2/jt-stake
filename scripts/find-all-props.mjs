import { chromium } from 'patchright';
import { writeFileSync } from 'fs';

const STAKE_GQL = 'https://stake.ac/_api/graphql';

const PROXY = {
  server: 'http://82.41.250.68:45336',
  username: 'D3gQ4slMag8gdvX',
  password: '4mdgD7nZgPtb0dv',
};

// Combined query — gets Betradar groups + Swish data in one call
const FIXTURE_QUERY = `
query AllMarkets($fixture: String!, $inPlay: Boolean!) {
  slugFixture(fixture: $fixture) {
    id status
    data {
      __typename
      ... on SportFixtureDataMatch {
        startTime
        competitors { name abbreviation }
      }
    }
    tournament { name category { name sport { name slug } } }
    groups {
      name
      templates {
        markets {
          id name status specifiers
          outcomes { id name odds active }
        }
      }
    }
    swishGame { id status swishSportId }
    swishGameTeams {
      id name
      markets {
        id
        stat { swishStatId name value type }
        lines { id line over under push suspended balanced }
      }
      players {
        id name position
        markets(inPlay: $inPlay, statTypes: [match, player, match_props, team_props]) {
          id
          stat { swishStatId name value type }
          lines { id line over under push suspended balanced }
        }
      }
    }
  }
}`;

// All sport pages to scrape
const SPORT_PAGES = [
  '/sports/basketball',
  '/sports/soccer',
  '/sports/american-football',
  '/sports/baseball',
  '/sports/ice-hockey',
  '/sports/tennis',
  '/sports/cricket',
  '/sports/mma',
  '/sports/boxing',
  '/sports/rugby-union',
  '/sports/rugby-league',
  '/sports/counter-strike',
  '/sports/league-of-legends',
  '/sports/dota-2',
  '/sports/valorant',
];

async function gql(page, query, variables = {}) {
  return page.evaluate(async ({ query, variables, url }) => {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-language': 'en' },
        body: JSON.stringify({ query, variables }),
      });
      const text = await resp.text();
      try { return JSON.parse(text); }
      catch { return { error: `Not JSON (${resp.status}): ${text.slice(0, 300)}` }; }
    } catch (e) { return { error: e.message }; }
  }, { query, variables, url: STAKE_GQL });
}

// Scrape fixture slugs from a sport page
async function getFixtureSlugs(page, sportPath) {
  await page.goto(`https://stake.ac${sportPath}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);

  return page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('a'));
    const slugs = new Map();
    for (const a of links) {
      const href = a.href || '';
      const match = href.match(/\/sports\/[^/]+\/[^/]+\/([^/]+)\/(\d+-[a-z0-9-]+)(?:\?|$)/);
      if (match && !href.includes('/outrights')) {
        const league = match[1];
        const slug = match[2];
        if (!slugs.has(slug)) slugs.set(slug, { league, slug, href });
      }
    }
    return [...slugs.values()];
  });
}

// Extract Betradar markets from groups into flat rows
function extractBetradarMarkets(groups, sport, league, game, startTime, fixtureStatus) {
  const rows = [];
  for (const g of (groups || [])) {
    const group = g.name || 'unknown';
    for (const t of (g.templates || [])) {
      for (const m of (t.markets || [])) {
        if (m.status !== 'active') continue;
        const activeOutcomes = (m.outcomes || []).filter(o => o.active);
        if (activeOutcomes.length === 0) continue;

        // Parse specifiers for line/handicap
        let line = null;
        if (m.specifiers) {
          const totalMatch = m.specifiers.match(/total=([0-9.]+)/);
          const hcpMatch = m.specifiers.match(/hcp=(-?[0-9.]+)/);
          if (totalMatch) line = parseFloat(totalMatch[1]);
          else if (hcpMatch) line = parseFloat(hcpMatch[1]);
        }

        // Over/Under style (2 outcomes)
        const overO = activeOutcomes.find(o => o.name.toLowerCase().includes('over'));
        const underO = activeOutcomes.find(o => o.name.toLowerCase().includes('under'));

        if (activeOutcomes.length === 2 && overO && underO) {
          rows.push({
            sport, league, game, startTime, fixtureStatus, group,
            market: m.name, line,
            outcomes: [
              { name: 'Over', odds: parseFloat(overO.odds) },
              { name: 'Under', odds: parseFloat(underO.odds) },
            ],
            source: 'betradar',
          });
        } else {
          // Multi-outcome (moneyline, 1x2, etc)
          rows.push({
            sport, league, game, startTime, fixtureStatus, group,
            market: m.name, line,
            outcomes: activeOutcomes.map(o => ({ name: o.name, odds: parseFloat(o.odds) })),
            source: 'betradar',
          });
        }
      }
    }
  }
  return rows;
}

// Extract Swish markets (team + player) into flat rows
function extractSwishMarkets(swishTeams, sport, league, game, startTime, fixtureStatus) {
  const rows = [];
  for (const team of (swishTeams || [])) {
    // Team-level markets
    for (const m of (team.markets || [])) {
      for (const ln of (m.lines || [])) {
        if (ln.suspended) continue;
        rows.push({
          sport, league, game, startTime, fixtureStatus,
          group: 'team_props',
          market: m.stat.name,
          line: ln.line,
          player: null, team: team.name,
          outcomes: [
            ...(ln.over != null ? [{ name: 'Over', odds: ln.over }] : []),
            ...(ln.under != null ? [{ name: 'Under', odds: ln.under }] : []),
          ],
          source: 'swish',
        });
      }
    }
    // Player-level markets
    for (const player of (team.players || [])) {
      for (const m of (player.markets || [])) {
        for (const ln of (m.lines || [])) {
          if (ln.suspended) continue;
          rows.push({
            sport, league, game, startTime, fixtureStatus,
            group: 'player_props',
            market: m.stat.name,
            line: ln.line,
            player: player.name, team: team.name,
            outcomes: [
              ...(ln.over != null ? [{ name: 'Over', odds: ln.over }] : []),
              ...(ln.under != null ? [{ name: 'Under', odds: ln.under }] : []),
            ],
            source: 'swish',
          });
        }
      }
    }
  }
  return rows;
}

async function main() {
  console.log('=== ALL MARKETS — FULL EXTRACTION ===\n');

  const browser = await chromium.launch({ headless: false, proxy: PROXY });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  const allMarkets = [];

  try {
    // Pass Cloudflare
    console.log('Passing Cloudflare...');
    await page.goto('https://stake.ac/sports/home', { waitUntil: 'domcontentloaded', timeout: 60000 });
    for (let i = 0; i < 30; i++) {
      const content = await page.content();
      if (!content.includes('Just a moment') && !content.includes('Checking your browser')) break;
      console.log(`  CF... (${i + 1}s)`);
      await page.waitForTimeout(1000);
    }
    await page.waitForTimeout(3000);
    console.log('Ready.\n');

    for (const sportPath of SPORT_PAGES) {
      const sportName = sportPath.replace('/sports/', '');
      console.log(`── ${sportName} ──`);

      const fixtures = await getFixtureSlugs(page, sportPath);
      if (fixtures.length === 0) {
        console.log('  No fixtures found on page\n');
        continue;
      }

      const byLeague = {};
      for (const f of fixtures) {
        if (!byLeague[f.league]) byLeague[f.league] = [];
        byLeague[f.league].push(f);
      }

      console.log(`  ${fixtures.length} fixtures across ${Object.keys(byLeague).length} leagues`);

      for (const [league, leagueFixtures] of Object.entries(byLeague)) {
        let leagueTotal = 0;

        for (const fixture of leagueFixtures) {
          const result = await gql(page, FIXTURE_QUERY, { fixture: fixture.slug, inPlay: false });
          const fx = result?.data?.slugFixture;
          if (!fx) continue;

          const game = fx.data?.competitors?.map(c => c.name).join(' vs ') || fixture.slug;
          const startTime = fx.data?.startTime || null;
          const fixtureStatus = fx.status || null;

          // Betradar groups (moneyline, spread, totals, etc)
          const brRows = extractBetradarMarkets(fx.groups, sportName, league, game, startTime, fixtureStatus);
          allMarkets.push(...brRows);

          // Swish (team + player props)
          const swRows = extractSwishMarkets(fx.swishGameTeams, sportName, league, game, startTime, fixtureStatus);
          allMarkets.push(...swRows);

          leagueTotal += brRows.length + swRows.length;
          await page.waitForTimeout(100);
        }

        console.log(`  ${league.padEnd(35)} ${leagueFixtures.length} games — ${leagueTotal} markets`);
      }
      console.log('');
    }

    // ══════════════════════════════════════════════════════
    //  OUTPUT
    // ══════════════════════════════════════════════════════
    console.log(`\n${'═'.repeat(110)}`);
    console.log('  ALL MARKETS');
    console.log('═'.repeat(110) + '\n');

    // Group by sport > league > game
    const grouped = {};
    for (const m of allMarkets) {
      const key = `${m.sport}|||${m.league}|||${m.game}`;
      if (!grouped[key]) grouped[key] = { sport: m.sport, league: m.league, game: m.game, startTime: m.startTime, markets: [] };
      grouped[key].markets.push(m);
    }

    for (const g of Object.values(grouped)) {
      console.log(`\n  ${g.sport} > ${g.league} > ${g.game}`);
      if (g.startTime) console.log(`  Start: ${g.startTime}`);
      console.log(`  ${'Group'.padEnd(18)} ${'Player'.padEnd(22)} ${'Market'.padEnd(28)} ${'Line'.padEnd(8)} Odds`);
      console.log(`  ${'─'.repeat(18)} ${'─'.repeat(22)} ${'─'.repeat(28)} ${'─'.repeat(8)} ${'─'.repeat(30)}`);

      for (const m of g.markets) {
        const group = (m.group || '-').slice(0, 18).padEnd(18);
        const player = (m.player || '-').slice(0, 22).padEnd(22);
        const market = (m.market || '-').slice(0, 28).padEnd(28);
        const line = m.line != null ? String(m.line).padEnd(8) : '-'.padEnd(8);
        const odds = m.outcomes.map(o => `${o.name}: ${o.odds.toFixed(2)}`).join(' | ');
        console.log(`  ${group} ${player} ${market} ${line} ${odds}`);
      }
    }

    // Summary
    console.log(`\n${'═'.repeat(110)}`);
    console.log('  SUMMARY');
    console.log('═'.repeat(110));
    console.log(`  Total markets extracted: ${allMarkets.length}`);

    const bySport = {};
    const byGroup = {};
    const bySource = {};
    for (const m of allMarkets) {
      bySport[m.sport] = (bySport[m.sport] || 0) + 1;
      byGroup[m.group] = (byGroup[m.group] || 0) + 1;
      bySource[m.source] = (bySource[m.source] || 0) + 1;
    }

    console.log('\n  By sport:');
    for (const [sport, count] of Object.entries(bySport).sort((a, b) => b[1] - a[1])) {
      console.log(`    ${sport.padEnd(25)} ${count}`);
    }
    console.log('\n  By group:');
    for (const [group, count] of Object.entries(byGroup).sort((a, b) => b[1] - a[1])) {
      console.log(`    ${group.padEnd(25)} ${count}`);
    }
    console.log('\n  By source:');
    for (const [src, count] of Object.entries(bySource).sort((a, b) => b[1] - a[1])) {
      console.log(`    ${src.padEnd(25)} ${count}`);
    }

    // Save JSON
    const outPath = decodeURIComponent(new URL('../data/all-markets.json', import.meta.url).pathname);
    writeFileSync(outPath, JSON.stringify(allMarkets, null, 2));
    console.log(`\n  Saved ${allMarkets.length} markets to ${outPath}`);

    // Save to SQLite + auto-archive
    try {
      const { ingestSnapshot, closeDb } = await import('./db.mjs');
      const t0 = Date.now();
      const result = ingestSnapshot(allMarkets);
      console.log(`  DB: Run #${result.runId} — ${result.inserted} changed, ${result.unchanged} unchanged in ${Date.now() - t0}ms`);

      // Auto-archive finished events (reuses same DB connection)
      const { runArchival } = await import('./archive.mjs');
      const archiveStats = await runArchival({ verbose: true });
      if (archiveStats.archived > 0) {
        console.log(`  Archived ${archiveStats.archived} events (${archiveStats.files.length} files)`);
      } else {
        console.log('  No events ready for archival');
      }

      closeDb();
    } catch (err) {
      console.error('  DB/Archive error (non-fatal):', err.message);
    }

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await browser.close();
  }
}

main().catch(console.error);
