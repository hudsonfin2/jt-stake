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
  console.log('=== Looking for Ice Hockey on Stake ===\n');

  // 1. Check schema for sport query args
  console.log('1. Checking sport query arguments...');
  const schemaResult = await makeRequest({
    query: `{
      __type(name: "Query") {
        fields {
          name
          args { name type { name kind ofType { name } } }
        }
      }
    }`
  });

  const sportField = schemaResult.data?.__type?.fields?.find(f => f.name === 'sport');
  if (sportField) {
    console.log('sport() arguments:');
    sportField.args.forEach(a => {
      const typeName = a.type.name || a.type.ofType?.name || a.type.kind;
      console.log(`  - ${a.name}: ${typeName}`);
    });
  }

  // 2. Try different ways to get ice-hockey
  console.log('\n2. Trying to access ice-hockey...');

  // Try with slug in different formats
  const slugsToTry = ['ice-hockey', 'icehockey', 'hockey', 'nhl'];

  for (const slug of slugsToTry) {
    // Try as sportId (maybe it accepts slug as ID?)
    const result = await makeRequest({
      query: `query {
        sport(sportId: "${slug}") {
          id name slug
          fixtureList(type: all, limit: 5, offset: 0) { id }
        }
      }`
    });

    if (result.data?.sport) {
      console.log(`✅ Found with sportId="${slug}":`, result.data.sport.name);
    } else {
      console.log(`❌ sportId="${slug}": ${result.errors?.[0]?.message || 'Not found'}`);
    }

    await new Promise(r => setTimeout(r, 200));
  }

  // 3. Check if there's a different endpoint for all sports
  console.log('\n3. Looking for alternative sport list queries...');
  const queryResult = await makeRequest({
    query: `{
      __schema {
        queryType {
          fields { name }
        }
      }
    }`
  });

  const allQueries = queryResult.data?.__schema?.queryType?.fields?.map(f => f.name) || [];
  const sportRelated = allQueries.filter(n =>
    n.toLowerCase().includes('sport') ||
    n.toLowerCase().includes('categor') ||
    n.toLowerCase().includes('list')
  );
  console.log('Sport-related queries:', sportRelated.join(', '));

  // 4. Try sportCategories or similar
  console.log('\n4. Trying alternative queries...');

  const queriesToTry = ['sportCategories', 'allSports', 'sports', 'categories'];
  for (const queryName of queriesToTry) {
    try {
      const result = await makeRequest({
        query: `query { ${queryName} { id name slug } }`
      });
      if (result.data?.[queryName]) {
        console.log(`✅ ${queryName} works!`);
      } else if (result.errors) {
        console.log(`❌ ${queryName}: ${result.errors[0]?.message?.slice(0, 50)}`);
      }
    } catch (e) {
      console.log(`❌ ${queryName}: error`);
    }
  }

  // 5. Get full sportList introspection
  console.log('\n5. Checking sportList return type...');
  const sportListType = await makeRequest({
    query: `{
      __type(name: "SportListQuery") {
        fields { name }
      }
    }`
  });
  console.log('SportListQuery fields:', sportListType.data?.__type?.fields || 'not found');

  // 6. Try getting sports with different parameters
  console.log('\n6. Trying sportList with parameters...');
  const paramResult = await makeRequest({
    query: `query {
      sportList {
        id name slug
      }
    }`
  });
  console.log('Total sports from sportList:', paramResult.data?.sportList?.length);

  // Check if there's a hidden parameter
  const withParamResult = await makeRequest({
    query: `{
      __type(name: "Query") {
        fields(includeDeprecated: true) {
          name
          args {
            name
            type { name kind ofType { name } }
            defaultValue
          }
        }
      }
    }`
  });

  const sportListField = withParamResult.data?.__type?.fields?.find(f => f.name === 'sportList');
  if (sportListField?.args?.length > 0) {
    console.log('sportList arguments:', sportListField.args);
  } else {
    console.log('sportList has no arguments');
  }
}

findHockey().catch(console.error);
