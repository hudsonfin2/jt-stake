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

async function testLimits() {
  const soccerId = '5b4b60b9-ed95-41e7-97e3-f33aa172cf12';

  const limits = [50, 100, 200, 500, 1000];

  for (const limit of limits) {
    const result = await makeRequest({
      query: `query {
        sport(sportId: "${soccerId}") {
          fixtureList(type: all, limit: ${limit}) { id }
        }
      }`
    });

    const count = result.data?.sport?.fixtureList?.length;
    const error = result.errors?.[0]?.message;

    if (error) {
      console.log(`limit=${limit}: ERROR - ${error}`);
    } else {
      console.log(`limit=${limit}: got ${count} fixtures`);
    }

    await new Promise(r => setTimeout(r, 300));
  }
}

testLimits().catch(console.error);
