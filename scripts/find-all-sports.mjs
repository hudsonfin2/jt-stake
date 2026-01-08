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

async function findAllSports() {
  console.log('=== Searching for all sports on Stake ===\n');

  // 1. Get full schema introspection for Query type
  console.log('1. Getting all Query fields...');
  const schemaResult = await makeRequest({
    query: `{
      __schema {
        queryType {
          fields {
            name
            description
            args { name type { name } }
          }
        }
      }
    }`
  });

  const queryFields = schemaResult.data?.__schema?.queryType?.fields || [];
  console.log(`Found ${queryFields.length} query fields\n`);

  // Print all fields
  console.log('All query fields:');
  queryFields.forEach(f => {
    const args = f.args?.map(a => a.name).join(', ') || '';
    console.log(`  ${f.name}(${args})`);
  });

  // 2. Look for navigation or menu queries
  console.log('\n2. Looking for navigation/menu queries...');
  const menuQueries = queryFields.filter(f =>
    f.name.includes('menu') ||
    f.name.includes('nav') ||
    f.name.includes('sidebar') ||
    f.name.includes('home')
  );
  console.log('Menu-related:', menuQueries.map(f => f.name).join(', ') || 'none');

  // 3. Try sportsHome or similar
  console.log('\n3. Trying common queries...');
  const queriesToTry = [
    'sportsHome',
    'sportHome',
    'homeSports',
    'sportMenu',
    'sportNav',
    'sportsNav',
    'availableSports',
    'enabledSports'
  ];

  for (const q of queriesToTry) {
    const exists = queryFields.find(f => f.name === q);
    if (exists) {
      console.log(`✅ Found: ${q}`);
      // Try to query it
      try {
        const result = await makeRequest({
          query: `query { ${q} { id name slug } }`
        });
        console.log('   Result:', JSON.stringify(result.data || result.errors?.[0]?.message).slice(0, 200));
      } catch (e) {
        console.log('   Error:', e.message);
      }
    }
  }

  // 4. Try to find fixture with ice-hockey in tournament
  console.log('\n4. Searching fixtures by tournament/category...');

  // Check if there's a search or filter query
  const searchQueries = queryFields.filter(f =>
    f.name.includes('search') ||
    f.name.includes('filter') ||
    f.name.includes('fixture')
  );
  console.log('Search/filter queries:', searchQueries.map(f => `${f.name}(${f.args?.map(a=>a.name).join(',')})`).join(', ') || 'none');

  // 5. Try sportFixtureSearch if it exists
  for (const sq of searchQueries) {
    if (sq.name.includes('fixture')) {
      console.log(`\nTrying ${sq.name}...`);
      const testResult = await makeRequest({
        query: `query { ${sq.name} { id } }`
      });
      console.log('Result:', JSON.stringify(testResult).slice(0, 300));
    }
  }

  // 6. Check Sport type for alternative ways to access
  console.log('\n6. Checking Sport type...');
  const sportType = await makeRequest({
    query: `{
      __type(name: "Sport") {
        name
        fields {
          name
          args { name }
        }
      }
    }`
  });

  if (sportType.data?.__type?.fields) {
    console.log('Sport fields:');
    sportType.data.__type.fields.forEach(f => {
      const args = f.args?.map(a => a.name).join(', ') || '';
      console.log(`  ${f.name}${args ? `(${args})` : ''}`);
    });
  }
}

findAllSports().catch(console.error);
