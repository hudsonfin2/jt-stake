import axios from 'axios';

const BRAND_ID = '2467728453932290048';
const BASE_URL = 'https://sp.btspcloud.xyz';

async function main() {
  console.log('\n╔═══════════════════════════════════════════════════════╗');
  console.log('║       STAKE API — FULL DATA DUMP (btspcloud)         ║');
  console.log('╚═══════════════════════════════════════════════════════╝\n');

  // ── Load market & status descriptions first ──
  const [marketsResp, statusResp] = await Promise.all([
    axios.get(`${BASE_URL}/api/v3/descriptions/brand/${BRAND_ID}/markets/en`),
    axios.get(`${BASE_URL}/api/v1/descriptions/statuses/en`),
  ]);
  const marketDescs = marketsResp.data; // { "1": "1x2", "18": "Total", ... }
  const statusDescs = statusResp.data;  // { "0": "Not started", ... }

  // ── Fetch prematch index ──
  const prematchIndex = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/0`);
  const topVersions = prematchIndex.data.top_events_versions || [];
  const restVersions = prematchIndex.data.rest_events_versions || [];

  // ── Fetch all prematch chunks ──
  const allSports = {};
  const allCategories = {};
  const allTournaments = {};
  const allEvents = {};

  const allVersions = [...topVersions, ...restVersions];
  console.log(`Fetching ${allVersions.length} prematch data chunks...`);

  for (const v of allVersions) {
    const resp = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/${v}`);
    const d = resp.data;
    Object.assign(allSports, d.sports || {});
    Object.assign(allCategories, d.categories || {});
    Object.assign(allTournaments, d.tournaments || {});
    Object.assign(allEvents, d.events || {});
    console.log(`  Chunk ${v}: ${Object.keys(d.events || {}).length} events, ${Object.keys(d.sports || {}).length} sports`);
  }

  // ── Fetch live events ──
  console.log('Fetching live event chunks...');
  const liveIndex = await axios.get(`${BASE_URL}/api/v4/live/brand/${BRAND_ID}/en/0`);
  const liveTopV = liveIndex.data.top_events_versions || [];
  const liveRestV = liveIndex.data.rest_events_versions || [];
  let liveCount = 0;

  for (const v of [...liveTopV, ...liveRestV]) {
    try {
      const resp = await axios.get(`${BASE_URL}/api/v4/live/brand/${BRAND_ID}/en/${v}`);
      const d = resp.data;
      Object.assign(allSports, d.sports || {});
      Object.assign(allCategories, d.categories || {});
      Object.assign(allTournaments, d.tournaments || {});
      const evts = d.events || {};
      liveCount += Object.keys(evts).length;
      Object.assign(allEvents, evts);
      console.log(`  Live chunk ${v}: ${Object.keys(evts).length} events`);
    } catch (e) {
      console.log(`  Live chunk ${v}: ERROR ${e.message}`);
    }
  }

  // ════════════════════════════════════════════════════
  //  SPORTS
  // ════════════════════════════════════════════════════
  console.log('\n═══════════════════════════════════════════════════════');
  console.log('  ALL SPORTS');
  console.log('═══════════════════════════════════════════════════════\n');

  const sportEntries = Object.entries(allSports).sort((a, b) => (a[1].priority || 999) - (b[1].priority || 999));
  for (const [id, s] of sportEntries) {
    console.log(`  [${id.padEnd(5)}] ${(s.name || 'unnamed').padEnd(30)} slug: ${(s.slug || '-').padEnd(25)} priority: ${s.priority ?? '-'}`);
  }
  console.log(`\nTotal sports: ${sportEntries.length}`);

  // ════════════════════════════════════════════════════
  //  CATEGORIES (Countries/Regions)
  // ════════════════════════════════════════════════════
  console.log('\n═══════════════════════════════════════════════════════');
  console.log('  ALL CATEGORIES (Countries/Regions)');
  console.log('═══════════════════════════════════════════════════════\n');

  // Group categories by sport
  const catsBySport = {};
  for (const [catId, cat] of Object.entries(allCategories)) {
    const sportId = cat.sport_id;
    const sportName = allSports[sportId]?.name || `Sport ${sportId}`;
    if (!catsBySport[sportName]) catsBySport[sportName] = [];
    catsBySport[sportName].push({ id: catId, ...cat });
  }

  for (const [sport, cats] of Object.entries(catsBySport).sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`\n  ${sport} (${cats.length} categories):`);
    cats.sort((a, b) => (a.priority || 999) - (b.priority || 999));
    for (const c of cats.slice(0, 30)) {
      const cc = c.country_code ? ` (${c.country_code})` : '';
      console.log(`    ${(c.name || 'unnamed').padEnd(35)}${cc}`);
    }
    if (cats.length > 30) console.log(`    ... and ${cats.length - 30} more`);
  }
  console.log(`\nTotal categories: ${Object.keys(allCategories).length}`);

  // ════════════════════════════════════════════════════
  //  LEAGUES/TOURNAMENTS
  // ════════════════════════════════════════════════════
  console.log('\n═══════════════════════════════════════════════════════');
  console.log('  ALL LEAGUES / TOURNAMENTS');
  console.log('═══════════════════════════════════════════════════════\n');

  // Group tournaments by sport > category
  const tournBySport = {};
  for (const [tId, t] of Object.entries(allTournaments)) {
    const cat = allCategories[t.category_id];
    const sportId = cat?.sport_id;
    const sportName = allSports[sportId]?.name || `Sport ${sportId}`;
    const catName = cat?.name || 'Unknown';

    if (!tournBySport[sportName]) tournBySport[sportName] = {};
    if (!tournBySport[sportName][catName]) tournBySport[sportName][catName] = [];
    tournBySport[sportName][catName].push({ id: tId, ...t });
  }

  // Count events per tournament
  const eventsByTournament = {};
  for (const [eId, ev] of Object.entries(allEvents)) {
    const tId = ev.desc?.tournament;
    if (tId) {
      eventsByTournament[tId] = (eventsByTournament[tId] || 0) + 1;
    }
  }

  for (const [sport, categories] of Object.entries(tournBySport).sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`\n── ${sport} ──`);
    for (const [cat, tournaments] of Object.entries(categories).sort((a, b) => a[0].localeCompare(b[0]))) {
      for (const t of tournaments) {
        const count = eventsByTournament[t.id] || 0;
        console.log(`    [${cat}] ${(t.name || 'unnamed').padEnd(40)} (${count} events)`);
      }
    }
  }
  console.log(`\nTotal tournaments: ${Object.keys(allTournaments).length}`);

  // ════════════════════════════════════════════════════
  //  MARKETS
  // ════════════════════════════════════════════════════
  console.log('\n═══════════════════════════════════════════════════════');
  console.log('  MARKET TYPES (from descriptions API)');
  console.log('═══════════════════════════════════════════════════════\n');

  // Count which market IDs appear in the events
  const marketUsage = {};
  for (const ev of Object.values(allEvents)) {
    if (ev.markets) {
      for (const mId of Object.keys(ev.markets)) {
        marketUsage[mId] = (marketUsage[mId] || 0) + 1;
      }
    }
  }

  const usedMarkets = Object.entries(marketUsage).sort((a, b) => b[1] - a[1]);
  console.log(`Markets actually used in events: ${usedMarkets.length}\n`);

  for (const [mId, count] of usedMarkets) {
    const desc = marketDescs[mId];
    const name = typeof desc === 'object' ? desc?.name : (desc || `unknown-${mId}`);
    console.log(`  [${mId.padEnd(6)}] ${String(name).padEnd(55)} used in ${count} events`);
  }

  // ════════════════════════════════════════════════════
  //  SAMPLE EVENTS WITH ODDS
  // ════════════════════════════════════════════════════
  console.log('\n═══════════════════════════════════════════════════════');
  console.log('  SAMPLE EVENTS WITH ODDS');
  console.log('═══════════════════════════════════════════════════════\n');

  // Pick one event per sport
  const seenSports = new Set();
  const eventEntries = Object.entries(allEvents);

  for (const [eId, ev] of eventEntries) {
    const sportId = ev.desc?.sport;
    if (!sportId || seenSports.has(sportId)) continue;
    if (!ev.desc?.competitors || ev.desc.competitors.length < 2) continue;
    if (!ev.markets || Object.keys(ev.markets).length < 2) continue;

    seenSports.add(sportId);
    const sportName = allSports[sportId]?.name || sportId;
    const c1 = ev.desc.competitors[0]?.name || '?';
    const c2 = ev.desc.competitors[1]?.name || '?';
    const tournId = ev.desc.tournament;
    const tournName = allTournaments[tournId]?.name || '?';
    const scheduled = ev.desc.scheduled ? new Date(ev.desc.scheduled * 1000).toLocaleString() : '?';

    console.log(`  ${sportName}: ${c1} vs ${c2}`);
    console.log(`    Tournament: ${tournName} | Scheduled: ${scheduled}`);
    console.log(`    Markets (${Object.keys(ev.markets).length}):`);

    for (const [mId, variants] of Object.entries(ev.markets)) {
      const mDesc = marketDescs[mId];
      const mName = typeof mDesc === 'object' ? mDesc?.name : (mDesc || mId);
      for (const [variant, outcomes] of Object.entries(variants)) {
        const oddsStr = Object.entries(outcomes)
          .map(([oId, o]) => `${oId}: ${o.k}`)
          .join('  |  ');
        const varLabel = variant ? ` (${variant})` : '';
        console.log(`      ${mName}${varLabel}: ${oddsStr}`);
      }
    }
    console.log('');

    if (seenSports.size >= 10) break;
  }

  // ════════════════════════════════════════════════════
  //  SUMMARY
  // ════════════════════════════════════════════════════
  console.log('═══════════════════════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('═══════════════════════════════════════════════════════\n');

  console.log(`  Sports:           ${Object.keys(allSports).length}`);
  console.log(`  Categories:       ${Object.keys(allCategories).length}`);
  console.log(`  Tournaments:      ${Object.keys(allTournaments).length}`);
  console.log(`  Total events:     ${Object.keys(allEvents).length}`);
  console.log(`  Live events:      ${liveCount}`);
  console.log(`  Prematch events:  ${Object.keys(allEvents).length - liveCount}`);
  console.log(`  Market types:     ${usedMarkets.length} used / ${Object.keys(marketDescs).length} defined`);
  console.log(`  Status types:     ${Object.keys(statusDescs).length}`);
}

main().catch(err => {
  console.error('FATAL:', err.message);
  if (err.response) {
    console.error('Status:', err.response.status);
    console.error('Data:', JSON.stringify(err.response.data).slice(0, 500));
  }
});
