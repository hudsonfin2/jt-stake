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
    headerGeneratorOptions: {
      browsers: ['chrome'],
      operatingSystems: ['windows'],
      devices: ['desktop'],
    },
  });
  return JSON.parse(response.body);
}

async function testAllFixtures() {
  // Get sports list first
  const sportsResult = await makeRequest({
    query: `query { sportList { id name slug } }`
  });

  const sports = sportsResult.data?.sportList || [];
  console.log(`Found ${sports.length} sports\n`);

  let totalUpcoming = 0;
  let totalAll = 0;

  for (const sport of sports.slice(0, 5)) { // Test first 5 sports
    // Test upcoming
    const upcomingResult = await makeRequest({
      query: `query {
        sport(sportId: "${sport.id}") {
          fixtureList(type: upcoming, limit: 50) { id }
        }
      }`
    });
    const upcomingCount = upcomingResult.data?.sport?.fixtureList?.length || 0;
    totalUpcoming += upcomingCount;

    // Test all
    const allResult = await makeRequest({
      query: `query {
        sport(sportId: "${sport.id}") {
          fixtureList(type: all, limit: 50) { id }
        }
      }`
    });
    const allCount = allResult.data?.sport?.fixtureList?.length || 0;
    totalAll += allCount;

    console.log(`${sport.name}: upcoming=${upcomingCount}, all=${allCount}`);

    await new Promise(r => setTimeout(r, 200));
  }

  console.log(`\nTotals (first 5 sports): upcoming=${totalUpcoming}, all=${totalAll}`);
}

testAllFixtures().catch(console.error);
