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
  console.log('=== Finding Ice Hockey ===\n');

  // 1. Try slugCategory
  console.log('1. Trying slugCategory...');
  const slugCatResult = await makeRequest({
    query: `query {
      slugCategory(slug: "ice-hockey", sportSlug: "ice-hockey") {
        id name slug
        sport { id name slug }
      }
    }`
  });
  console.log('slugCategory result:', JSON.stringify(slugCatResult, null, 2).slice(0, 500));

  // 2. Try sportByExtId
  console.log('\n2. Trying sportByExtId...');
  const extIds = ['ice-hockey', 'icehockey', '4', '6', '17']; // common sport IDs in betting APIs

  for (const extId of extIds) {
    const result = await makeRequest({
      query: `query { sportByExtId(extId: "${extId}") { id name slug } }`
    });
    if (result.data?.sportByExtId) {
      console.log(`✅ extId="${extId}":`, result.data.sportByExtId);
    } else {
      console.log(`❌ extId="${extId}":`, result.errors?.[0]?.message?.slice(0, 50) || 'not found');
    }
    await new Promise(r => setTimeout(r, 150));
  }

  // 3. Try swishSportBySlug (mentioned in error)
  console.log('\n3. Trying swishSportBySlug...');
  const swishResult = await makeRequest({
    query: `query { swishSportBySlug(slug: "ice-hockey") { id name slug } }`
  });
  console.log('swishSportBySlug result:', JSON.stringify(swishResult, null, 2).slice(0, 300));

  // 4. Try sportTournament with different args
  console.log('\n4. Trying sportTournament with tournamentId...');
  // From URL: 46136735-philadelphia-flyers-toronto-maple-leafs
  // The tournament might be "nhl"
  const tournamentResult = await makeRequest({
    query: `query {
      sportTournament(tournamentId: "nhl") {
        id name slug
        category {
          id name slug
          sport { id name slug }
        }
      }
    }`
  });
  console.log('sportTournament result:', JSON.stringify(tournamentResult, null, 2).slice(0, 400));

  // 5. Try sportCategory with categoryId
  console.log('\n5. Trying sportCategory...');
  const categoryResult = await makeRequest({
    query: `query {
      sportCategory(categoryId: "usa") {
        id name slug
        sport { id name slug }
      }
    }`
  });
  console.log('sportCategory result:', JSON.stringify(categoryResult, null, 2).slice(0, 400));

  // 6. The URL structure is: /sports/ice-hockey/usa/nhl/fixture-id
  // Let's try to parse it as: sport/category/tournament/fixture
  console.log('\n6. Trying to find through known sport structure...');

  // Get soccer categories to understand structure
  const soccerCats = await makeRequest({
    query: `query {
      sport(sportId: "5b4b60b9-ed95-41e7-97e3-f33aa172cf12") {
        categoryList {
          id name slug
          tournamentList {
            id name slug
          }
        }
      }
    }`
  });

  if (soccerCats.data?.sport?.categoryList) {
    console.log('Soccer has categoryList with tournamentList!');
    const firstCat = soccerCats.data.sport.categoryList[0];
    console.log('First category:', firstCat?.name, '- tournaments:', firstCat?.tournamentList?.length);
  } else if (soccerCats.errors) {
    console.log('Error:', soccerCats.errors[0]?.message);
  }
}

findHockey().catch(console.error);
