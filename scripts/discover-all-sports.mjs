import { gotScraping } from 'got-scraping';

const STAKE_API_URL = 'https://stake.ac/_api/graphql';

async function makeRequest(body) {
  const response = await gotScraping({
    url: STAKE_API_URL,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'x-language': 'en',
      'Origin': 'https://stake.ac',
      'Referer': 'https://stake.ac/sports/home',
    },
    body: JSON.stringify(body),
    headerGeneratorOptions: { browsers: ['chrome'], operatingSystems: ['windows'], devices: ['desktop'] },
  });
  return JSON.parse(response.body);
}

async function discoverAllSports() {
  console.log('=== Discovering ALL sports on Stake ===\n');

  // Sports slugs to try (based on JetTon sports and common betting sites)
  const sportSlugsToTry = [
    'soccer', 'basketball', 'ice-hockey', 'tennis', 'volleyball',
    'american-football', 'baseball', 'cricket', 'rugby-union', 'rugby-league',
    'handball', 'table-tennis', 'badminton', 'snooker', 'darts',
    'boxing', 'mma', 'mixed-martial-arts', 'golf', 'cycling',
    'formula-1', 'motorsport', 'futsal', 'water-polo', 'hockey',
    'dota-2', 'counter-strike', 'league-of-legends', 'valorant', 'esports',
    'politics-entertainment', 'specials', 'aussie-rules', 'australian-football'
  ];

  // Common category to test with each sport
  const testCategories = ['international', 'usa', 'world', 'europe'];

  const foundSports = new Map();

  for (const sportSlug of sportSlugsToTry) {
    for (const category of testCategories) {
      try {
        const result = await makeRequest({
          query: `query {
            slugCategory(category: "${category}", sport: "${sportSlug}") {
              sport { id name slug }
            }
          }`
        });

        if (result.data?.slugCategory?.sport?.id) {
          const sport = result.data.slugCategory.sport;
          if (!foundSports.has(sport.id)) {
            foundSports.set(sport.id, sport);
            console.log(`✅ Found: ${sport.name} (${sport.slug}) - ID: ${sport.id}`);
          }
          break; // Found this sport, no need to try other categories
        }
      } catch (e) {
        // ignore errors
      }
      await new Promise(r => setTimeout(r, 50));
    }
  }

  console.log(`\n=== Summary: Found ${foundSports.size} sports ===\n`);

  // Print in format ready for code
  console.log('// Sports discovered via slugCategory:');
  console.log('const ADDITIONAL_SPORTS = [');
  for (const [id, sport] of foundSports) {
    console.log(`  { id: '${id}', name: '${sport.name}', slug: '${sport.slug}' },`);
  }
  console.log('];');

  // Now test fetching fixtures from each discovered sport
  console.log('\n=== Testing fixture counts for each sport ===\n');

  for (const [id, sport] of foundSports) {
    try {
      const result = await makeRequest({
        query: `query {
          sport(sportId: "${id}") {
            fixtureList(type: all, limit: 50, offset: 0) { id }
          }
        }`
      });

      const count = result.data?.sport?.fixtureList?.length || 0;
      console.log(`${sport.name}: ${count} fixtures`);
    } catch (e) {
      console.log(`${sport.name}: ERROR`);
    }
    await new Promise(r => setTimeout(r, 150));
  }
}

discoverAllSports().catch(console.error);
