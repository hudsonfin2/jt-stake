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

async function findMissingSports() {
  // Try to find sports by slug
  const slugsToTry = [
    'basketball', 'ice-hockey', 'volleyball', 'mma', 'mixed-martial-arts',
    'boxing', 'rugby', 'handball', 'table-tennis', 'snooker', 'darts',
    'esports', 'nba', 'nhl', 'nfl'
  ];

  console.log('=== Trying to find missing sports on Stake ===\n');

  for (const slug of slugsToTry) {
    try {
      const result = await makeRequest({
        query: `query {
          sport(sportSlug: "${slug}") {
            id
            name
            slug
            fixtureList(type: all, limit: 5, offset: 0) {
              id
            }
          }
        }`
      });

      if (result.data?.sport) {
        const sport = result.data.sport;
        const count = sport.fixtureList?.length || 0;
        console.log(`✅ ${slug}: Found! ID=${sport.id}, ${count} fixtures`);
      } else if (result.errors) {
        console.log(`❌ ${slug}: ${result.errors[0]?.message || 'Not found'}`);
      }
    } catch (e) {
      console.log(`❌ ${slug}: Error - ${e.message}`);
    }

    await new Promise(r => setTimeout(r, 200));
  }

  // Also check if there's a different query for all sports
  console.log('\n=== Checking for alternative sport queries ===');

  try {
    const schemaResult = await makeRequest({
      query: `{
        __schema {
          queryType {
            fields {
              name
              args { name type { name } }
            }
          }
        }
      }`
    });

    if (schemaResult.data?.__schema?.queryType?.fields) {
      const sportFields = schemaResult.data.__schema.queryType.fields.filter(f =>
        f.name.toLowerCase().includes('sport') || f.name.toLowerCase().includes('categor')
      );
      console.log('Sport-related queries:');
      for (const f of sportFields) {
        const args = f.args?.map(a => `${a.name}:${a.type?.name || '?'}`).join(', ') || '';
        console.log(`  - ${f.name}(${args})`);
      }
    }
  } catch (e) {
    console.log('Error:', e.message);
  }

  // Try sportBySlug
  console.log('\n=== Trying sport by ID vs slug ===');
  try {
    // Get a sport ID from sportList first
    const listResult = await makeRequest({
      query: `query { sportList { id name slug } }`
    });
    const soccerId = listResult.data?.sportList?.find(s => s.slug === 'soccer')?.id;
    console.log(`Soccer ID from list: ${soccerId}`);

    // Now try basketball with both approaches
    const bySlugResult = await makeRequest({
      query: `query { sport(sportSlug: "basketball") { id name slug } }`
    });
    console.log('Basketball by slug:', bySlugResult.data?.sport || bySlugResult.errors?.[0]?.message);

    const byIdResult = await makeRequest({
      query: `query { sport(sportId: "basketball") { id name slug } }`
    });
    console.log('Basketball by sportId="basketball":', byIdResult.data?.sport || byIdResult.errors?.[0]?.message);
  } catch (e) {
    console.log('Error:', e.message);
  }
}

findMissingSports().catch(console.error);
