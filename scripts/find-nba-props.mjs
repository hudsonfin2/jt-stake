import { chromium } from 'patchright';

const STAKE_GQL = 'https://stake.ac/_api/graphql';

const PROXY = {
  server: 'http://82.41.250.68:45336',
  username: 'D3gQ4slMag8gdvX',
  password: '4mdgD7nZgPtb0dv',
};

const SWISH_QUERY = `
query SwishMarket_SlugFixture($fixture: String!, $inPlay: Boolean!) {
  slugFixture(fixture: $fixture) {
    id
    status
    data {
      __typename
      ... on SportFixtureDataMatch {
        startTime
        competitors { name abbreviation extId }
      }
    }
    tournament { name category { name sport { name } } }
    swishGame { id status swishSportId }
    swishGameTeams {
      id name
      markets {
        id
        stat { swishStatId name value type customBet }
        lines { id line over under push suspended balanced }
        competitor { name }
        trading { betFactor }
      }
      players {
        id name position
        markets(inPlay: $inPlay, statTypes: [match, player, match_props, team_props]) {
          id
          stat { swishStatId name value type customBet }
          lines { id line over under push suspended balanced }
          competitor { name }
          trading { betFactor }
        }
      }
    }
  }
}`;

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
  console.log('=== NBA PLAYER PROPS (SWISH) ===\n');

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

    // Get NBA fixtures via slugCategory (since sport().fixtureList misses NBA)
    const nbaResult = await gql(page, `query {
      slugCategory(slug: "basketball/usa/nba") {
        id name
        fixtures(type: all, limit: 30, offset: 0) {
          id slug status
          marketCount(status: [active, suspended])
          data { ... on SportFixtureDataMatch { startTime competitors { name } } }
          tournament { name }
          swishGame { id status swishSportId }
        }
      }
    }`);

    const catFixtures = nbaResult?.data?.slugCategory?.fixtures || [];
    const fixtures = catFixtures.filter(f => f.data?.competitors?.length >= 2);

    console.log(`NBA category: ${nbaResult?.data?.slugCategory?.name || '?'}`);
    console.log(`NBA matches: ${fixtures.length}`);
    const swishGames = fixtures.filter(f => f.swishGame?.id);
    console.log(`With Swish (player props): ${swishGames.length}\n`);

    for (const f of fixtures) {
      const n = f.data.competitors.map(c => c.name).join(' vs ');
      const sw = f.swishGame?.id ? `swish=${f.swishGame.status}` : 'no-swish';
      console.log(`  ${n.padEnd(50)} ${f.marketCount} mkts  ${sw}`);
    }

    // Pick up to 2 NBA games with Swish
    const targets = swishGames.slice(0, 2);
    if (targets.length === 0) {
      // Fallback: try known slugs directly
      console.log('\nNo Swish games from category query. Trying known slugs...');
      const knownSlugs = [
        '46229716-new-york-knicks-indiana-pacers',
        '46229551-houston-rockets-la-clippers',
        '46229662-phoenix-suns-dallas-mavericks',
      ];
      for (const slug of knownSlugs) {
        const r = await gql(page, SWISH_QUERY, { fixture: slug, inPlay: false });
        if (r?.data?.slugFixture?.swishGameTeams?.length > 0) {
          const fx = r.data.slugFixture;
          const n = fx.data?.competitors?.map(c => c.name).join(' vs ') || slug;
          console.log(`  Found: ${n} — swish=${fx.swishGame?.status}`);
          targets.push({ slug, data: fx.data, tournament: fx.tournament, swishGame: fx.swishGame, _prefetched: r });
        }
      }
    }

    for (const target of targets) {
      const matchName = target.data.competitors.map(c => c.name).join(' vs ');
      console.log(`\n${'═'.repeat(70)}`);
      console.log(`  ${matchName}`);
      console.log(`  ${target.tournament?.name} | Start: ${target.data.startTime}`);
      console.log(`  Swish Game: ${target.swishGame.id} (${target.swishGame.status})`);
      console.log('═'.repeat(70));

      // Fetch Swish player props (or use prefetched data)
      const slug = target.slug;
      const result = target._prefetched || await gql(page, SWISH_QUERY, {
        fixture: slug,
        inPlay: target.swishGame.status === 'InProgress',
      });

      if (result.error) {
        console.log(`  Error: ${result.error}`);
        continue;
      }

      const fixture = result?.data?.slugFixture;
      if (!fixture) {
        console.log('  No fixture data returned');
        console.log('  Raw:', JSON.stringify(result).slice(0, 500));
        continue;
      }

      const teams = fixture.swishGameTeams || [];
      let totalPlayerMarkets = 0;

      for (const team of teams) {
        console.log(`\n  ┌─ ${team.name} ─────────────────────────────────────`);

        // Team-level markets
        const teamMkts = (team.markets || []).filter(m => m.lines?.length > 0);
        if (teamMkts.length > 0) {
          console.log(`  │  Team Markets (${teamMkts.length}):`);
          for (const m of teamMkts) {
            const line = m.lines[0];
            const overOdds = line.over ? line.over.toFixed(2) : '-';
            const underOdds = line.under ? line.under.toFixed(2) : '-';
            console.log(`  │    ${m.stat.name.padEnd(25)} line: ${String(line.line).padEnd(6)} O: ${overOdds.padEnd(6)} U: ${underOdds}`);
          }
        }

        // Player-level markets
        const players = team.players || [];
        console.log(`  │`);
        console.log(`  │  Players (${players.length}):`);

        for (const player of players) {
          const mkts = (player.markets || []).filter(m => m.lines?.length > 0);
          totalPlayerMarkets += mkts.length;

          if (mkts.length === 0) {
            console.log(`  │    ${player.name} (${player.position}) — no active lines`);
            continue;
          }

          console.log(`  │`);
          console.log(`  │    ${player.name} (${player.position}) — ${mkts.length} markets:`);

          for (const m of mkts) {
            const line = m.lines[0];
            const overOdds = line.over ? line.over.toFixed(2) : '-';
            const underOdds = line.under ? line.under.toFixed(2) : '-';
            const suspended = line.suspended ? ' [SUSP]' : '';
            console.log(`  │      ${m.stat.name.padEnd(22)} line: ${String(line.line).padEnd(6)} O: ${overOdds.padEnd(6)} U: ${underOdds}${suspended}`);
          }
        }
        console.log(`  └${'─'.repeat(55)}`);
      }

      console.log(`\n  Total player markets with active lines: ${totalPlayerMarkets}`);
    }

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await browser.close();
  }
}

main().catch(console.error);
