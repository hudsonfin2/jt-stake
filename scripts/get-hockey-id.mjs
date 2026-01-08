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
      'Referer': 'https://stake.ac/sports/ice-hockey/all',
    },
    body: JSON.stringify(body),
    headerGeneratorOptions: { browsers: ['chrome'], operatingSystems: ['windows'], devices: ['desktop'] },
  });
  return JSON.parse(response.body);
}

async function getHockeyId() {
  console.log('=== Finding Ice Hockey Sport ID ===\n');

  // We have a fixture ID from the URL: 46136735-philadelphia-flyers-toronto-maple-leafs
  // Let's try to get this fixture directly

  // First, try fixture query
  console.log('1. Trying to get fixture directly...');

  const fixtureQueries = [
    `query { fixture(id: "46136735") { id tournament { category { sport { id name slug } } } } }`,
    `query { fixture(fixtureId: "46136735") { id tournament { category { sport { id name slug } } } } }`,
    `query { sportFixture(id: "46136735") { id tournament { category { sport { id name slug } } } } }`,
    `query { sportFixture(fixtureId: "46136735") { id tournament { category { sport { id name slug } } } } }`,
  ];

  for (const q of fixtureQueries) {
    try {
      const result = await makeRequest({ query: q });
      if (result.data) {
        console.log(`✅ Found:`, JSON.stringify(result.data, null, 2));
      } else if (result.errors) {
        console.log(`❌ ${q.slice(8, 40)}: ${result.errors[0]?.message?.slice(0, 60)}`);
      }
    } catch (e) {
      console.log('Error:', e.message);
    }
    await new Promise(r => setTimeout(r, 200));
  }

  // Try to search by slug
  console.log('\n2. Trying slug-based search...');

  const slugQueries = [
    `query { sportBySlug(slug: "ice-hockey") { id name } }`,
    `query { sport(slug: "ice-hockey") { id name } }`,
  ];

  for (const q of slugQueries) {
    try {
      const result = await makeRequest({ query: q });
      console.log(`Result:`, JSON.stringify(result).slice(0, 200));
    } catch (e) {
      console.log('Error:', e.message);
    }
    await new Promise(r => setTimeout(r, 200));
  }

  // Try searching in tournaments
  console.log('\n3. Trying tournament search...');

  const tournamentQueries = [
    `query { tournament(slug: "nhl") { id name category { sport { id name slug } } } }`,
    `query { tournamentBySlug(slug: "nhl") { id name category { sport { id name slug } } } }`,
    `query { sportTournament(slug: "nhl") { id name category { sport { id name slug } } } }`,
  ];

  for (const q of tournamentQueries) {
    try {
      const result = await makeRequest({ query: q });
      if (result.data) {
        console.log(`✅`, JSON.stringify(result.data, null, 2));
      } else {
        console.log(`❌ ${result.errors?.[0]?.message?.slice(0, 60)}`);
      }
    } catch (e) {
      console.log('Error:', e.message);
    }
    await new Promise(r => setTimeout(r, 200));
  }

  // Try category search
  console.log('\n4. Trying category search...');

  const categoryQueries = [
    `query { category(slug: "usa") { id name sport { id name slug } } }`,
    `query { sportCategory(slug: "usa") { id name sport { id name slug } } }`,
  ];

  for (const q of categoryQueries) {
    try {
      const result = await makeRequest({ query: q });
      console.log(`Result:`, JSON.stringify(result).slice(0, 200));
    } catch (e) {
      console.log('Error:', e.message);
    }
    await new Promise(r => setTimeout(r, 200));
  }

  // Last resort - try common UUIDs for ice-hockey
  console.log('\n5. Trying common sport IDs...');

  // Generate some UUIDs based on patterns from known sports
  const uuidsToTry = [
    // Try incrementing from known IDs
    '5b4b60b9-ed95-41e7-97e3-f33aa172cf13', // soccer +1
    '5b4b60b9-ed95-41e7-97e3-f33aa172cf11', // soccer -1
    // Try common patterns
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
    // Try text-based
    'ice-hockey',
    'icehockey',
  ];

  for (const uuid of uuidsToTry) {
    try {
      const result = await makeRequest({
        query: `query { sport(sportId: "${uuid}") { id name slug fixtureList(type: all, limit: 1, offset: 0) { id } } }`
      });
      if (result.data?.sport) {
        console.log(`✅ Found sport with ID ${uuid}:`, result.data.sport.name);
      }
    } catch (e) {
      // ignore
    }
    await new Promise(r => setTimeout(r, 100));
  }
}

getHockeyId().catch(console.error);
