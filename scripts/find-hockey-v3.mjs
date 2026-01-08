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

async function findHockey() {
  console.log('=== Finding Ice Hockey v3 ===\n');

  // 1. Try slugCategory with correct args
  console.log('1. Trying slugCategory(category, sport)...');
  const slugCatResult = await makeRequest({
    query: `query {
      slugCategory(category: "usa", sport: "ice-hockey") {
        id name slug
        sport { id name slug }
        tournamentList { id name slug }
      }
    }`
  });
  console.log('Result:', JSON.stringify(slugCatResult, null, 2).slice(0, 600));

  // 2. If we get ice-hockey sport ID from above, try to get all fixtures
  if (slugCatResult.data?.slugCategory?.sport?.id) {
    const hockeyId = slugCatResult.data.slugCategory.sport.id;
    console.log('\n✅ Found Ice Hockey ID:', hockeyId);

    const fixturesResult = await makeRequest({
      query: `query {
        sport(sportId: "${hockeyId}") {
          id name slug
          fixtureList(type: all, limit: 10, offset: 0) {
            id slug
            data {
              ... on SportFixtureDataMatch {
                startTime
                competitors { name }
              }
            }
          }
        }
      }`
    });

    if (fixturesResult.data?.sport?.fixtureList) {
      console.log('Ice Hockey fixtures:', fixturesResult.data.sport.fixtureList.length);
      fixturesResult.data.sport.fixtureList.slice(0, 3).forEach(f => {
        const home = f.data?.competitors?.[0]?.name;
        const away = f.data?.competitors?.[1]?.name;
        console.log(`  ${home} vs ${away}`);
      });
    }
  }

  // 3. Also try swishSportBySlug with correct fields
  console.log('\n3. Trying swishSportBySlug with available fields...');
  const swishResult = await makeRequest({
    query: `query { swishSportBySlug(slug: "ice-hockey") { slug } }`
  });
  console.log('swishSportBySlug result:', JSON.stringify(swishResult, null, 2).slice(0, 300));

  // 4. Try to get category list for ice-hockey through slugCategory
  console.log('\n4. Trying different categories for ice-hockey...');
  const categories = ['usa', 'canada', 'russia', 'sweden', 'finland', 'international'];

  for (const cat of categories) {
    const result = await makeRequest({
      query: `query {
        slugCategory(category: "${cat}", sport: "ice-hockey") {
          id name slug
          sport { id name slug }
        }
      }`
    });

    if (result.data?.slugCategory) {
      console.log(`✅ ${cat}:`, result.data.slugCategory.name, '- Sport ID:', result.data.slugCategory.sport?.id);
    } else {
      console.log(`❌ ${cat}:`, result.errors?.[0]?.message?.slice(0, 40) || 'not found');
    }
    await new Promise(r => setTimeout(r, 150));
  }
}

findHockey().catch(console.error);
