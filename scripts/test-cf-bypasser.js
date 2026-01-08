/**
 * Test cloudflare-bypasser with Stake.ac
 */

import CloudflareBypasser from 'cloudflare-bypasser';

const STAKE_API_URL = 'https://stake.ac/_api/graphql';

const SPORTS_LIST_QUERY = `
query SportList {
  sportList {
    id
    name
    slug
    position
  }
}
`;

async function testByPasser() {
  console.log('Testing cloudflare-bypasser with stake.ac...\n');

  const cf = new CloudflareBypasser({
    delay: 6000, // Wait 6 seconds for challenge
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });

  try {
    // First GET request to main page to solve challenge and get cookies
    console.log('Step 1: GET request to main page (solving challenge)...');
    const getResult = await cf.request({
      url: 'https://stake.ac/',
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      }
    });
    console.log('GET status:', getResult.statusCode);
    console.log('Cookies obtained:', cf.jar.getCookies('https://stake.ac/').length);

    // Now try POST GraphQL with the same jar (cookies)
    console.log('\nStep 2: POST GraphQL request...');
    const postResult = await cf.request({
      method: 'POST',
      url: STAKE_API_URL,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'x-language': 'en',
        'Origin': 'https://stake.ac',
        'Referer': 'https://stake.ac/sports/home',
      },
      body: JSON.stringify({
        operationName: 'SportList',
        variables: {},
        query: SPORTS_LIST_QUERY,
      }),
    });

    console.log('POST status:', postResult.statusCode);
    console.log('POST body length:', postResult.body?.length);
    console.log('POST response preview:', postResult.body?.slice(0, 500));

    if (postResult.body) {
      try {
        const data = JSON.parse(postResult.body);
        if (data?.data?.sportList) {
          console.log('\n✅ SUCCESS! Found', data.data.sportList.length, 'sports');
          data.data.sportList.slice(0, 5).forEach(s => {
            console.log(`  - ${s.name} (${s.slug})`);
          });
        } else if (data?.errors) {
          console.log('GraphQL errors:', JSON.stringify(data.errors, null, 2));
        } else {
          console.log('Response data:', JSON.stringify(data, null, 2).slice(0, 500));
        }
      } catch (e) {
        if (postResult.body.includes('Just a moment')) {
          console.log('⚠️ Still getting Cloudflare challenge page');
        } else {
          console.log('Not JSON response');
        }
      }
    }

  } catch (error) {
    console.error('Error:', error.message || error);
  }
}

testByPasser().catch(console.error);
