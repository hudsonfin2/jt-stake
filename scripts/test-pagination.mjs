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

async function testPagination() {
  const soccerId = '5b4b60b9-ed95-41e7-97e3-f33aa172cf12';

  // Test offset parameter
  console.log('Testing offset parameter...');
  for (const offset of [0, 50, 100]) {
    const result = await makeRequest({
      query: `query {
        sport(sportId: "${soccerId}") {
          fixtureList(type: all, limit: 50, offset: ${offset}) { id slug }
        }
      }`
    });

    const count = result.data?.sport?.fixtureList?.length;
    const error = result.errors?.[0]?.message;
    const firstSlug = result.data?.sport?.fixtureList?.[0]?.slug;

    if (error) {
      console.log(`offset=${offset}: ERROR - ${error}`);
    } else {
      console.log(`offset=${offset}: got ${count} fixtures, first: ${firstSlug?.slice(0, 30)}...`);
    }

    await new Promise(r => setTimeout(r, 300));
  }

  // Check fixtureList args
  console.log('\nChecking fixtureList arguments...');
  const schemaResult = await makeRequest({
    query: `{
      __type(name: "Sport") {
        fields {
          name
          args { name type { name kind ofType { name } } }
        }
      }
    }`
  });

  const fixtureListField = schemaResult.data?.__type?.fields?.find(f => f.name === 'fixtureList');
  if (fixtureListField) {
    console.log('fixtureList arguments:');
    for (const arg of fixtureListField.args) {
      const typeName = arg.type.name || arg.type.ofType?.name || arg.type.kind;
      console.log(`  - ${arg.name}: ${typeName}`);
    }
  }

  // Try categoryFixtures or similar
  console.log('\nLooking for category-based queries...');
  const queryResult = await makeRequest({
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

  if (queryResult.data?.__schema?.queryType?.fields) {
    const fields = queryResult.data.__schema.queryType.fields;
    console.log('All root query fields:');
    for (const f of fields) {
      const argNames = f.args?.map(a => `${a.name}:${a.type?.name || '?'}`).join(', ') || '';
      console.log(`  - ${f.name}(${argNames})`);
    }
  }
}

testPagination().catch(console.error);
