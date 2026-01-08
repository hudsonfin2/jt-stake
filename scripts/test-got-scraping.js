/**
 * Test got-scraping with Stake.ac - WORKING!
 * got-scraping uses proper TLS fingerprinting to mimic real browsers
 */

import { gotScraping } from 'got-scraping';

const STAKE_API_URL = 'https://stake.ac/_api/graphql';

const SPORTS_LIST_QUERY = `
query SportList {
  sportList {
    id
    name
    slug
  }
}
`;

// Fixed fixtures query with sportId and inline fragments
const FIXTURES_QUERY = `
query SportFixtures($sportId: String!, $limit: Int!) {
  sport(sportId: $sportId) {
    id
    name
    slug
    fixtureList(type: upcoming, limit: $limit) {
      id
      slug
      status
      data {
        ... on SportFixtureDataMatch {
          startTime
          competitors {
            name
          }
        }
      }
      groups(groups: ["winner"]) {
        templates {
          markets {
            id
            name
            status
            outcomes {
              id
              name
              odds
              active
            }
          }
        }
      }
      tournament {
        id
        name
        slug
        category {
          id
          name
          slug
          sport {
            id
            name
            slug
          }
        }
      }
    }
  }
}
`;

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

async function testGotScraping() {
  console.log('Testing got-scraping with stake.ac...\n');

  try {
    // Step 1: Get sports list
    console.log('Step 1: Getting sports list...');
    const sportsData = await makeRequest({
      operationName: 'SportList',
      variables: {},
      query: SPORTS_LIST_QUERY,
    });

    if (sportsData?.data?.sportList) {
      console.log('✅ Found', sportsData.data.sportList.length, 'sports!');
      sportsData.data.sportList.forEach(s => {
        console.log(`  - ${s.name} (${s.slug})`);
      });

      // Step 2: Get soccer fixtures using ID from sportList
      const soccerSport = sportsData.data.sportList.find(s => s.slug === 'soccer');
      console.log('\nStep 2: Getting soccer fixtures...');
      console.log('Soccer sport ID:', soccerSport?.id);

      const fixturesData = await makeRequest({
        operationName: 'SportFixtures',
        variables: {
          sportId: soccerSport?.id || 'soccer',
          limit: 20,
        },
        query: FIXTURES_QUERY,
      });

      if (fixturesData?.data?.sport?.fixtureList) {
        const fixtures = fixturesData.data.sport.fixtureList;
        console.log('✅ Found', fixtures.length, 'soccer fixtures!');

        fixtures.slice(0, 10).forEach(f => {
          const home = f.data?.competitors?.[0]?.name || 'Unknown';
          const away = f.data?.competitors?.[1]?.name || 'Unknown';
          const time = f.data?.startTime ? new Date(f.data.startTime).toLocaleString() : 'Unknown';
          const tournament = f.tournament?.name || 'Unknown';

          // Check for odds
          let odds = 'No odds';
          if (f.groups?.[0]?.templates?.[0]?.markets?.[0]?.outcomes) {
            const outcomes = f.groups[0].templates[0].markets[0].outcomes;
            odds = outcomes.map(o => `${o.name}: ${o.odds}`).join(', ');
          }

          console.log(`\n  ${home} vs ${away}`);
          console.log(`    Tournament: ${tournament}`);
          console.log(`    Time: ${time}`);
          console.log(`    Odds: ${odds}`);
        });
      } else if (fixturesData?.errors) {
        console.log('Fixtures errors:', JSON.stringify(fixturesData.errors, null, 2));
      }

    } else if (sportsData?.errors) {
      console.log('Sports errors:', JSON.stringify(sportsData.errors, null, 2));
    }

  } catch (error) {
    console.error('Error:', error.message || error);
  }
}

testGotScraping().catch(console.error);
