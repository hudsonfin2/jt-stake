/**
 * Test cloudscraper with Stake.ac - with cookie jar
 */

import cloudscraper from 'cloudscraper';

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

async function testWithCookieJar() {
  console.log('Testing cloudscraper with stake.ac using cookie jar...\n');

  // Create a cookie jar for session persistence
  const jar = cloudscraper.jar();

  try {
    // Step 1: Visit main page first to get cookies
    console.log('Step 1: Getting cookies from main page...');
    await cloudscraper({
      method: 'GET',
      url: 'https://stake.ac/',
      jar: jar,
      followAllRedirects: true,
      cloudflareMaxTimeout: 30000,
    });
    console.log('✓ Got cookies from main page');

    // Wait a bit
    await new Promise(r => setTimeout(r, 2000));

    // Step 2: Make GraphQL request with cookies
    console.log('\nStep 2: Making GraphQL request...');
    const result = await cloudscraper({
      method: 'POST',
      url: STAKE_API_URL,
      jar: jar,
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
      cloudflareMaxTimeout: 30000,
    });

    console.log('Response received!');
    console.log('Response length:', result.length);
    console.log('First 500 chars:', result.slice(0, 500));

    // Try to parse
    try {
      const data = JSON.parse(result);
      if (data?.data?.sportList) {
        console.log('\n✅ SUCCESS! Found', data.data.sportList.length, 'sports');
        data.data.sportList.slice(0, 5).forEach(s => {
          console.log(`  - ${s.name} (${s.slug})`);
        });
      } else if (data?.errors) {
        console.log('GraphQL errors:', JSON.stringify(data.errors, null, 2));
      } else {
        console.log('Full response:', JSON.stringify(data, null, 2));
      }
    } catch (e) {
      console.log('Could not parse as JSON');
    }

  } catch (error) {
    console.error('Error:', error.message?.slice(0, 200) || error);

    // Check error type
    if (error.errorType === 1) {
      console.log('\n⚠️ Cloudflare JS challenge - cloudscraper could not solve it');
    } else if (error.errorType === 2) {
      console.log('\n⚠️ Captcha challenge - cannot bypass');
    } else if (error.errorType === 3) {
      console.log('\n⚠️ Empty response from Cloudflare');
    }
  }
}

testWithCookieJar().catch(console.error);
