import { chromium } from 'patchright';

const STAKE_GQL = 'https://stake.ac/_api/graphql';

const PROXY = {
  server: 'http://82.41.250.68:45336',
  username: 'D3gQ4slMag8gdvX',
  password: '4mdgD7nZgPtb0dv',
};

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

async function main() {
  console.log('=== PLAYER PROPS — MATCH-LEVEL MARKETS ===\n');

  const browser = await chromium.launch({ headless: false, proxy: PROXY });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  try {
    console.log('Navigating to stake.ac (via proxy)...');
    await page.goto('https://stake.ac/sports/home', { waitUntil: 'domcontentloaded', timeout: 60000 });

    for (let i = 0; i < 30; i++) {
      const content = await page.content();
      if (!content.includes('Just a moment') && !content.includes('Checking your browser')) break;
      console.log(`Cloudflare... (${i + 1}s)`);
      await page.waitForTimeout(1000);
    }
    await page.waitForTimeout(3000);
    console.log('Page loaded.\n');

    // Get sports
    const sportsResult = await gql(page, `query { sportList { id name slug } }`);
    const sports = sportsResult?.data?.sportList || [];
    console.log(`Sports: ${sports.length}\n`);
    if (sports.length === 0) { console.log('Blocked:', JSON.stringify(sportsResult).slice(0, 300)); return; }

    // Find actual MATCH fixtures (not outrights) with the most markets
    console.log('── Finding match fixtures with most markets ──\n');

    const bestPerSport = [];

    for (const sport of sports) {
      const result = await gql(page, `query {
        sport(sportId: "${sport.id}") {
          fixtureList(type: all, limit: 30, offset: 0) {
            id slug status
            marketCount(status: [active, suspended])
            data { ... on SportFixtureDataMatch { startTime competitors { name } } }
            tournament { name }
          }
        }
      }`);

      const fixtures = (result?.data?.sport?.fixtureList || [])
        .filter(f => f.data?.competitors?.length >= 2); // only actual matches

      if (fixtures.length > 0) {
        const top = fixtures.reduce((a, b) => (a.marketCount > b.marketCount ? a : b));
        const n = top.data.competitors.map(c => c.name).join(' vs ');
        console.log(`  ${sport.name.padEnd(22)} ${n.padEnd(45)} ${top.marketCount} mkts  [${top.tournament?.name || ''}]`);
        bestPerSport.push({ ...top, sportName: sport.name, sportId: sport.id });
      }
      await page.waitForTimeout(100);
    }

    // Sort by market count and pick top 3 actual matches
    bestPerSport.sort((a, b) => b.marketCount - a.marketCount);
    const targets = bestPerSport.slice(0, 3);

    // Fetch full market groups for each
    for (const target of targets) {
      const matchName = target.data.competitors.map(c => c.name).join(' vs ');
      console.log(`\n${'═'.repeat(60)}`);
      console.log(`  ${target.sportName}: ${matchName}`);
      console.log(`  Tournament: ${target.tournament?.name || '?'} | Markets: ${target.marketCount}`);
      console.log('═'.repeat(60));

      const fullResult = await gql(page, `query {
        sport(sportId: "${target.sportId}") {
          fixtureList(type: all, limit: 30, offset: 0) {
            id
            data { ... on SportFixtureDataMatch { competitors { name } } }
            groups {
              name
              templates {
                markets {
                  id name status extId specifiers
                  outcomes { id name odds active }
                }
              }
            }
          }
        }
      }`);

      const fixtures = fullResult?.data?.sport?.fixtureList || [];
      const f = fixtures.find(fx => fx.id === target.id);

      if (!f) {
        console.log('  Fixture not in results');
        continue;
      }

      let totalMkts = 0;
      let playerMkts = 0;
      const playerKw = ['player', 'goalscorer', 'scorer', 'assist', 'card',
        'shot', 'tackle', 'rebound', 'touchdown', 'rush', 'reception',
        'strikeout', 'home run', 'batter', 'pitcher', 'bowler', 'batsman',
        'wicket', 'kill', 'death', 'mvp', 'foul', 'ace', 'double fault',
        'tryscorer', 'saves', 'frag'];

      for (const g of (f.groups || [])) {
        let cnt = 0;
        const mkts = [];

        for (const t of (g.templates || [])) {
          for (const m of (t.markets || [])) {
            cnt++;
            totalMkts++;
            mkts.push(m);
            if (playerKw.some(kw => (m.name || '').toLowerCase().includes(kw))) playerMkts++;
          }
        }

        const isPlayer = (g.name || '').toLowerCase().match(/player|scorer|prop|card|stat|kill/);
        console.log(`\n  ${isPlayer ? '★' : ' '} "${g.name || '(unnamed)'}" (${cnt} markets)`);

        for (const m of mkts.slice(0, 8)) {
          const odds = (m.outcomes || []).filter(o => o.active).slice(0, 4)
            .map(o => `${o.name}: ${o.odds}`).join(' | ');
          const spec = m.specifiers ? ` [${m.specifiers}]` : '';
          console.log(`      ${m.name}${spec} → ${odds}`);
        }
        if (cnt > 8) console.log(`      ... +${cnt - 8} more`);
      }

      console.log(`\n  Total: ${totalMkts} markets, ${f.groups?.length || 0} groups, ${playerMkts} player-related`);
    }

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await browser.close();
  }
}

main().catch(console.error);
