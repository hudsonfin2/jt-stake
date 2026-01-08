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

async function exploreAPI() {
  console.log('=== Exploring Stake GraphQL API ===\n');

  // 1. Get Sport type fields
  console.log('1. Getting Sport type fields...');
  try {
    const result = await makeRequest({
      query: `{
        __type(name: "Sport") {
          fields {
            name
            type { name kind ofType { name } }
            args { name type { name } }
          }
        }
      }`
    });
    if (result.data?.__type?.fields) {
      console.log('Sport fields:');
      for (const f of result.data.__type.fields) {
        const argNames = f.args?.map(a => a.name) || [];
        const args = argNames.length ? ` (${argNames.join(', ')})` : '';
        console.log(`  - ${f.name}${args}: ${f.type.name || f.type.ofType?.name || f.type.kind}`);
      }
    }
  } catch (e) {
    console.log('Error:', e.message);
  }

  // 2. Test different fixture list types
  console.log('\n2. Testing fixtureList types...');
  const types = ['upcoming', 'all', 'live', 'today', 'tomorrow', 'prematch'];

  for (const type of types) {
    try {
      const result = await makeRequest({
        query: `query Test {
          sport(sportId: "5b4b60b9-ed95-41e7-97e3-f33aa172cf12") {
            fixtureList(type: ${type}, limit: 5) {
              id
            }
          }
        }`
      });
      const count = result.data?.sport?.fixtureList?.length || 0;
      const error = result.errors?.[0]?.message || '';
      console.log(`  type: ${type} -> ${count > 0 ? count + ' fixtures' : 'ERROR: ' + error}`);
    } catch (e) {
      console.log(`  type: ${type} -> ERROR: ${e.message}`);
    }
  }

  // 3. Check available root queries
  console.log('\n3. Available root queries (fixture/sport/match related)...');
  try {
    const result = await makeRequest({
      query: `{
        __schema {
          queryType {
            fields {
              name
              args { name }
            }
          }
        }
      }`
    });
    if (result.data?.__schema?.queryType?.fields) {
      const relevantFields = result.data.__schema.queryType.fields.filter(f =>
        f.name.toLowerCase().includes('fixture') ||
        f.name.toLowerCase().includes('sport') ||
        f.name.toLowerCase().includes('match') ||
        f.name.toLowerCase().includes('event') ||
        f.name.toLowerCase().includes('category') ||
        f.name.toLowerCase().includes('tournament')
      );
      for (const f of relevantFields) {
        const argNames = f.args?.map(a => a.name) || [];
        console.log(`  - ${f.name}(${argNames.join(', ')})`);
      }
    }
  } catch (e) {
    console.log('Error:', e.message);
  }

  // 4. Get fixtureList args
  console.log('\n4. Getting fixtureList field details...');
  try {
    const result = await makeRequest({
      query: `{
        __type(name: "Sport") {
          fields(includeDeprecated: true) {
            name
            args {
              name
              type { name kind ofType { name kind ofType { name } } }
              defaultValue
            }
          }
        }
      }`
    });
    const fixtureListField = result.data?.__type?.fields?.find(f => f.name === 'fixtureList');
    if (fixtureListField) {
      console.log('fixtureList args:');
      for (const arg of fixtureListField.args) {
        const typeName = arg.type.name || arg.type.ofType?.name || arg.type.ofType?.ofType?.name || arg.type.kind;
        console.log(`  - ${arg.name}: ${typeName} (default: ${arg.defaultValue || 'none'})`);
      }
    }
  } catch (e) {
    console.log('Error:', e.message);
  }

  // 5. Get SportFixtureListType enum values
  console.log('\n5. Getting SportFixtureListType enum values...');
  try {
    const result = await makeRequest({
      query: `{
        __type(name: "SportFixtureListType") {
          enumValues {
            name
          }
        }
      }`
    });
    if (result.data?.__type?.enumValues) {
      console.log('Enum values:');
      for (const v of result.data.__type.enumValues) {
        console.log(`  - ${v.name}`);
      }
    }
  } catch (e) {
    console.log('Error:', e.message);
  }
}

exploreAPI().catch(console.error);
