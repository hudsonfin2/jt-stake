import axios from 'axios';

const BRAND_ID = '2467728453932290048';
const BASE_URL = 'https://sp.btspcloud.xyz';

async function main() {
  const resp = await axios.get(`${BASE_URL}/api/v3/descriptions/brand/${BRAND_ID}/markets/en`);
  const data = resp.data;
  const entries = Object.entries(data);

  console.log('=== ALL PLAYER-RELATED MARKETS ===\n');

  const playerKeywords = [
    'player', 'goalscorer', 'scorer', 'assist', 'mvp',
    'card', 'booking', 'shot on', 'foul', 'rebound',
    'touchdown', 'rushing', 'passing', 'reception', 'strikeout',
    'home run', 'pitcher', 'batter', 'batsman', 'bowler',
    'wicket', 'kill', 'death', 'ace', 'double fault',
    'frag', 'top ', 'most '
  ];

  let count = 0;
  for (const [id, desc] of entries) {
    const name = typeof desc === 'object' ? desc?.name : desc;
    if (name === undefined || name === null) continue;
    const lower = String(name).toLowerCase();
    const match = playerKeywords.some(kw => lower.includes(kw));
    if (match) {
      count++;
      console.log(`  [${id}] ${name}`);
    }
  }
  console.log(`\nTotal player-related market definitions: ${count} / ${entries.length}\n`);

  // Check which player markets are actually being used in current events
  console.log('=== CHECKING LIVE EVENTS FOR PLAYER PROPS ===\n');

  const premIdx = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/0`);
  const versions = [
    ...(premIdx.data.top_events_versions || []),
    ...(premIdx.data.rest_events_versions || []),
  ];

  let ppTrue = 0;
  let amTrue = 0;
  let bbTrue = 0;
  let totalEvents = 0;
  const playerMarketUsage = {};

  for (const v of versions) {
    const r = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/${v}`);
    const events = r.data.events || {};
    for (const [eid, ev] of Object.entries(events)) {
      totalEvents++;
      if (ev.desc?.player_props) ppTrue++;
      if (ev.desc?.all_markets) amTrue++;
      if (ev.desc?.bet_builder) bbTrue++;

      // Check if any markets are player-type
      if (ev.markets) {
        for (const mId of Object.keys(ev.markets)) {
          const desc2 = data[mId];
          const mName = typeof desc2 === 'object' ? desc2?.name : desc2;
          if (mName) {
            const lower = String(mName).toLowerCase();
            if (playerKeywords.some(kw => lower.includes(kw))) {
              playerMarketUsage[mId] = (playerMarketUsage[mId] || 0) + 1;
            }
          }
        }
      }
    }
  }

  // Also check live
  const liveIdx = await axios.get(`${BASE_URL}/api/v4/live/brand/${BRAND_ID}/en/0`);
  const liveVersions = [
    ...(liveIdx.data.top_events_versions || []),
    ...(liveIdx.data.rest_events_versions || []),
  ];

  for (const v of liveVersions) {
    try {
      const r = await axios.get(`${BASE_URL}/api/v4/live/brand/${BRAND_ID}/en/${v}`);
      const events = r.data.events || {};
      for (const [eid, ev] of Object.entries(events)) {
        totalEvents++;
        if (ev.desc?.player_props) ppTrue++;
        if (ev.desc?.all_markets) amTrue++;
        if (ev.desc?.bet_builder) bbTrue++;

        if (ev.markets) {
          for (const mId of Object.keys(ev.markets)) {
            const desc2 = data[mId];
            const mName = typeof desc2 === 'object' ? desc2?.name : desc2;
            if (mName) {
              const lower = String(mName).toLowerCase();
              if (playerKeywords.some(kw => lower.includes(kw))) {
                playerMarketUsage[mId] = (playerMarketUsage[mId] || 0) + 1;
              }
            }
          }
        }
      }
    } catch (e) {}
  }

  console.log(`Total events scanned: ${totalEvents}`);
  console.log(`Events with player_props flag = true: ${ppTrue}`);
  console.log(`Events with all_markets flag = true:  ${amTrue}`);
  console.log(`Events with bet_builder flag = true:  ${bbTrue}`);

  console.log('\n=== PLAYER MARKETS ACTUALLY IN USE ===\n');
  const used = Object.entries(playerMarketUsage).sort((a, b) => b[1] - a[1]);
  if (used.length === 0) {
    console.log('  (none found in current event data)');
    console.log('  Note: Player props may require a separate API call per event');
  } else {
    for (const [mId, cnt] of used) {
      const d = data[mId];
      const n = typeof d === 'object' ? d?.name : d;
      console.log(`  [${mId}] ${n} — ${cnt} events`);
    }
  }

  // Try fetching a single event with all_markets to see if player props appear
  console.log('\n=== TRYING TO FETCH FULL MARKETS FOR A SINGLE EVENT ===\n');

  // Find an event with player_props or bet_builder flag
  let sampleEventId = null;
  let sampleSport = null;
  for (const v of versions) {
    const r = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/${v}`);
    const events = r.data.events || {};
    for (const [eid, ev] of Object.entries(events)) {
      if (ev.desc?.player_props || ev.desc?.bet_builder) {
        sampleEventId = eid;
        sampleSport = ev.desc?.sport;
        break;
      }
    }
    if (sampleEventId) break;
  }

  if (sampleEventId) {
    console.log(`Found event with props: ${sampleEventId} (sport: ${sampleSport})`);

    // Try fetching full event data
    try {
      const fullResp = await axios.get(`${BASE_URL}/api/v4/prematch/event/${BRAND_ID}/en/${sampleEventId}`);
      const fullData = fullResp.data;
      console.log('Full event keys:', Object.keys(fullData).join(', '));

      if (fullData.markets) {
        const mIds = Object.keys(fullData.markets);
        console.log(`Markets in full event: ${mIds.length}`);
        console.log('\nAll market names:');
        for (const mId of mIds) {
          const d = data[mId];
          const n = typeof d === 'object' ? d?.name : (d || `market-${mId}`);
          console.log(`  [${mId}] ${n}`);
        }
      }
    } catch (e) {
      console.log(`Full event fetch failed: ${e.message}`);

      // Try alternate endpoint
      try {
        const altResp = await axios.get(`${BASE_URL}/api/v2/prematch/event/${BRAND_ID}/en/${sampleEventId}`);
        console.log('Alt endpoint keys:', Object.keys(altResp.data).join(', '));
        console.log(JSON.stringify(altResp.data, null, 2).slice(0, 3000));
      } catch (e2) {
        console.log(`Alt endpoint also failed: ${e2.message}`);
      }
    }
  } else {
    console.log('No events with player_props/bet_builder flag found right now');
  }
}

main().catch(console.error);
