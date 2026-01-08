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

async function bruteForceSports() {
  console.log('=== Searching for sports by known patterns ===\n');

  // Get existing sport IDs to understand the pattern
  const listResult = await makeRequest({
    query: `query { sportList { id name slug } }`
  });

  console.log('Known sports and their IDs:');
  const knownSports = listResult.data?.sportList || [];
  knownSports.forEach(s => console.log(`  ${s.slug}: ${s.id}`));

  // Try to understand the ID pattern - they look like UUIDs
  // Let's try searching for fixtures that mention ice-hockey in their tournament

  console.log('\n\nTrying to find ice-hockey through existing sport fixtures...');

  // Get a fixture from soccer and see its structure
  const soccerResult = await makeRequest({
    query: `query {
      sport(sportId: "5b4b60b9-ed95-41e7-97e3-f33aa172cf12") {
        fixtureList(type: all, limit: 1, offset: 0) {
          id
          tournament {
            category {
              sport { id name slug }
            }
          }
        }
      }
    }`
  });

  console.log('Soccer fixture sport reference:', soccerResult.data?.sport?.fixtureList?.[0]?.tournament?.category?.sport);

  // Maybe there's a different query that shows all available sports
  console.log('\n\nTrying alternative approach - check if sport accepts filters...');

  // Try with a country/region filter
  const filterTests = [
    { query: `query { sportList(country: "US") { id name } }` },
    { query: `query { sportList(region: "EU") { id name } }` },
    { query: `query { sportList(active: true) { id name } }` },
    { query: `query { sportList(all: true) { id name } }` },
    { query: `query { sportList(includeAll: true) { id name } }` },
  ];

  for (const test of filterTests) {
    try {
      const result = await makeRequest(test);
      if (result.data?.sportList?.length > 10) {
        console.log(`✅ Found more sports with: ${test.query.slice(8, 50)}...`);
        console.log('   Sports:', result.data.sportList.length);
      } else if (result.errors) {
        // Check if error mentions valid arguments
        const msg = result.errors[0]?.message || '';
        if (msg.includes('argument')) {
          console.log(`❌ ${test.query.slice(20, 40)}: ${msg.slice(0, 80)}`);
        }
      }
    } catch (e) {
      // ignore
    }
    await new Promise(r => setTimeout(r, 100));
  }

  // Try to get sport categories
  console.log('\n\nTrying to find category/tournament structure...');

  // Get all tournaments from soccer to see the pattern
  const tournamentsResult = await makeRequest({
    query: `query {
      sport(sportId: "5b4b60b9-ed95-41e7-97e3-f33aa172cf12") {
        id
        name
        categoryList {
          id
          name
          slug
        }
      }
    }`
  });

  if (tournamentsResult.data?.sport?.categoryList) {
    console.log('Soccer categories:', tournamentsResult.data.sport.categoryList.length);
    tournamentsResult.data.sport.categoryList.slice(0, 5).forEach(c => {
      console.log(`  ${c.slug}: ${c.name}`);
    });
  } else if (tournamentsResult.errors) {
    console.log('categoryList error:', tournamentsResult.errors[0]?.message);
  }

  // Check Sport fields
  console.log('\n\nChecking what fields Sport type has...');
  const sportFields = await makeRequest({
    query: `query {
      sport(sportId: "5b4b60b9-ed95-41e7-97e3-f33aa172cf12") {
        __typename
      }
    }`
  });
  console.log('Sport typename:', sportFields.data?.sport?.__typename);

  // Get all fields through a fixture
  const fixtureFields = await makeRequest({
    query: `query {
      sport(sportId: "5b4b60b9-ed95-41e7-97e3-f33aa172cf12") {
        fixtureList(type: all, limit: 1, offset: 0) {
          __typename
          tournament {
            __typename
            category {
              __typename
            }
          }
        }
      }
    }`
  });
  console.log('Types:', fixtureFields.data?.sport?.fixtureList?.[0]);
}

bruteForceSports().catch(console.error);
