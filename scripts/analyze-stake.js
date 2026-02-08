import { chromium } from 'playwright';
import fs from 'fs';

const TARGET_URL = 'https://stake.ac/sports/home';

async function analyzeStakeAPI() {
  console.log('🚀 Launching browser to analyze Stake.ac...');

  const browser = await chromium.launch({
    headless: false, // Show browser for debugging
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });

  const page = await context.newPage();

  // Arrays for collecting data
  const apiRequests = [];
  const graphqlQueries = [];
  const wsMessages = [];

  // Intercept all network requests
  page.on('request', request => {
    const url = request.url();
    const method = request.method();
    const postData = request.postData();

    // Look for GraphQL requests
    if (url.includes('graphql') || url.includes('_api')) {
      const requestData = {
        url,
        method,
        postData: postData || null
      };

      apiRequests.push(requestData);

      console.log(`\n📡 GRAPHQL REQUEST: ${method} ${url}`);
      if (postData) {
        try {
          const parsed = JSON.parse(postData);
          console.log(`   Operation: ${parsed.operationName || 'unknown'}`);
          console.log(`   Query: ${(parsed.query || '').substring(0, 200)}...`);

          graphqlQueries.push({
            operationName: parsed.operationName,
            query: parsed.query,
            variables: parsed.variables
          });
        } catch (e) {
          console.log(`   Body: ${postData.substring(0, 300)}...`);
        }
      }
    }
    // Look for sport-related API requests
    else if (url.includes('sport') ||
             url.includes('fixture') ||
             url.includes('event') ||
             url.includes('match') ||
             url.includes('odds') ||
             url.includes('market') ||
             url.includes('bet')) {

      apiRequests.push({
        url,
        method,
        postData: postData ? postData.substring(0, 1000) : null
      });

      console.log(`\n📡 API REQUEST: ${method} ${url}`);
    }
  });

  // Intercept responses
  page.on('response', async response => {
    const url = response.url();
    const status = response.status();

    // Log GraphQL and API responses
    if (url.includes('graphql') || url.includes('_api')) {
      try {
        const contentType = response.headers()['content-type'] || '';
        if (contentType.includes('json')) {
          const json = await response.json();
          console.log(`\n✅ GRAPHQL RESPONSE ${status}: ${url}`);

          // Save data structure
          const dataKeys = json.data ? Object.keys(json.data) : [];
          console.log(`   Data keys: ${dataKeys.join(', ')}`);
          console.log(`   Sample: ${JSON.stringify(json).substring(0, 500)}...`);

          // Save full response for analysis
          const filename = `stake-response-${Date.now()}.json`;
          fs.writeFileSync(`scripts/${filename}`, JSON.stringify(json, null, 2));
          console.log(`   💾 Saved to ${filename}`);
        }
      } catch (e) {
        // Ignore parsing errors
      }
    }
  });

  // Listen for WebSocket messages
  page.on('websocket', ws => {
    console.log(`\n🔌 WS CREATED: ${ws.url()}`);
    wsMessages.push({ type: 'created', url: ws.url(), timestamp: Date.now() });

    ws.on('framereceived', ({ payload }) => {
      const data = typeof payload === 'string' ? payload : payload.toString();
      console.log(`\n🔌 WS RECEIVED: ${data.substring(0, 300)}...`);
      wsMessages.push({ type: 'received', data, timestamp: Date.now() });
    });

    ws.on('framesent', ({ payload }) => {
      const data = typeof payload === 'string' ? payload : payload.toString();
      console.log(`\n🔌 WS SENT: ${data}`);
      wsMessages.push({ type: 'sent', data, timestamp: Date.now() });
    });
  });

  console.log(`\n📌 Navigating to ${TARGET_URL}...`);

  try {
    await page.goto(TARGET_URL, {
      waitUntil: 'networkidle',
      timeout: 60000
    });

    console.log('\n✅ Page loaded!');

    // Wait for additional data loading
    console.log('\n⏳ Waiting for data to load (15 seconds)...');
    await page.waitForTimeout(15000);

    // Try clicking on different sport sections
    console.log('\n🔍 Looking for sportsbook elements...');

    // Look for links to different sports
    const sportLinks = await page.evaluate(() => {
      const links = [];
      // Look for links with /sports/ in the path
      document.querySelectorAll('a[href*="/sports/"]').forEach(a => {
        links.push({ href: a.href, text: a.innerText.trim() });
      });
      return links.slice(0, 20);
    });

    console.log('\n📋 Found sport links:', sportLinks);

    // Try clicking on football if found
    const footballLink = sportLinks.find(l =>
      l.text.toLowerCase().includes('football') ||
      l.text.toLowerCase().includes('soccer') ||
      l.href.includes('soccer') ||
      l.href.includes('football')
    );

    if (footballLink) {
      console.log(`\n🔍 Navigating to football: ${footballLink.href}`);
      await page.goto(footballLink.href, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(10000);
    }

    // Try clicking on Live
    const liveLink = sportLinks.find(l =>
      l.text.toLowerCase().includes('live') ||
      l.href.includes('live')
    );

    if (liveLink) {
      console.log(`\n🔍 Navigating to Live: ${liveLink.href}`);
      await page.goto(liveLink.href, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(10000);
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
  }

  console.log('\n\n' + '='.repeat(60));
  console.log('📊 TOTAL COLLECTED:');
  console.log(`   API requests: ${apiRequests.length}`);
  console.log(`   GraphQL queries: ${graphqlQueries.length}`);
  console.log(`   WS messages: ${wsMessages.length}`);
  console.log('='.repeat(60));

  // Save results
  fs.writeFileSync('scripts/stake-api-requests.json', JSON.stringify(apiRequests, null, 2));
  fs.writeFileSync('scripts/stake-graphql-queries.json', JSON.stringify(graphqlQueries, null, 2));
  fs.writeFileSync('scripts/stake-ws-messages.json', JSON.stringify(wsMessages, null, 2));

  console.log('\n💾 Results saved:');
  console.log('   - scripts/stake-api-requests.json');
  console.log('   - scripts/stake-graphql-queries.json');
  console.log('   - scripts/stake-ws-messages.json');

  // Display found GraphQL operations
  if (graphqlQueries.length > 0) {
    console.log('\n📋 Found GraphQL operations:');
    const operations = [...new Set(graphqlQueries.map(q => q.operationName))];
    operations.forEach(op => console.log(`   - ${op}`));
  }

  console.log('\n⏳ Browser remains open for manual exploration.');
  console.log('   You can click around the site to collect more requests.');
  console.log('   Press Ctrl+C to exit.');

  // Keep script active
  await new Promise(() => {});
}

analyzeStakeAPI().catch(console.error);
