import puppeteer from 'puppeteer';

const TARGET_URL = 'https://jt-rocket.life/en/sportsbook';

async function analyzeAPI() {
  console.log('🚀 Launching browser...');

  const browser = await puppeteer.launch({
    headless: false, // Show browser for debugging
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  // Array for collecting API requests
  const apiRequests = [];
  const wsMessages = [];

  // Intercept all network requests
  await page.setRequestInterception(true);

  page.on('request', request => {
    const url = request.url();
    const method = request.method();
    const headers = request.headers();
    const postData = request.postData();

    // Filter only API requests (not static assets)
    if (!url.includes('.js') &&
        !url.includes('.css') &&
        !url.includes('.png') &&
        !url.includes('.jpg') &&
        !url.includes('.svg') &&
        !url.includes('.woff') &&
        !url.includes('fonts') &&
        !url.includes('analytics') &&
        !url.includes('google')) {

      apiRequests.push({
        url,
        method,
        headers: headers,
        postData: postData ? postData.substring(0, 500) : null
      });

      console.log(`\n📡 REQUEST: ${method} ${url}`);
      if (postData) {
        console.log(`   Body: ${postData.substring(0, 200)}...`);
      }
    }

    request.continue();
  });

  // Intercept responses
  page.on('response', async response => {
    const url = response.url();
    const status = response.status();

    // Log API responses
    if (url.includes('api') ||
        url.includes('feed') ||
        url.includes('sport') ||
        url.includes('event') ||
        url.includes('match') ||
        url.includes('odds') ||
        url.includes('line') ||
        url.includes('bet')) {

      try {
        const contentType = response.headers()['content-type'] || '';
        if (contentType.includes('json')) {
          const json = await response.json();
          console.log(`\n✅ RESPONSE ${status}: ${url}`);
          console.log(`   Data: ${JSON.stringify(json).substring(0, 500)}...`);
        }
      } catch (e) {
        // Ignore parsing errors
      }
    }
  });

  // Listen for WebSocket messages
  const cdp = await page.target().createCDPSession();
  await cdp.send('Network.enable');

  cdp.on('Network.webSocketFrameReceived', ({ response }) => {
    console.log(`\n🔌 WS RECEIVED: ${response.payloadData.substring(0, 300)}...`);
    wsMessages.push({ type: 'received', data: response.payloadData });
  });

  cdp.on('Network.webSocketFrameSent', ({ response }) => {
    console.log(`\n🔌 WS SENT: ${response.payloadData}`);
    wsMessages.push({ type: 'sent', data: response.payloadData });
  });

  cdp.on('Network.webSocketCreated', ({ url }) => {
    console.log(`\n🔌 WS CREATED: ${url}`);
  });

  console.log(`\n📌 Navigating to ${TARGET_URL}...`);

  try {
    await page.goto(TARGET_URL, {
      waitUntil: 'networkidle0',
      timeout: 60000
    });

    console.log('\n✅ Page loaded!');

    // Wait for additional data loading
    await new Promise(resolve => setTimeout(resolve, 10000));

    // Try clicking on different sections
    console.log('\n🔍 Looking for sportsbook elements...');

    // Get page HTML for analysis
    const html = await page.content();

    // Look for links to sport sections
    const links = await page.evaluate(() => {
      const allLinks = Array.from(document.querySelectorAll('a'));
      return allLinks
        .filter(a => a.href.includes('sport') || a.href.includes('football') || a.href.includes('tennis'))
        .map(a => ({ href: a.href, text: a.innerText }));
    });

    console.log('\n📋 Found links:', links);

    // Try to find iframes
    const iframes = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('iframe')).map(f => f.src);
    });

    console.log('\n📋 Found iframes:', iframes);

  } catch (error) {
    console.error('❌ Error:', error.message);
  }

  console.log('\n\n📊 TOTAL REQUESTS COLLECTED:', apiRequests.length);
  console.log('\n📊 TOTAL WS MESSAGES:', wsMessages.length);

  // Save results
  const fs = await import('fs');
  fs.writeFileSync('api-requests.json', JSON.stringify(apiRequests, null, 2));
  fs.writeFileSync('ws-messages.json', JSON.stringify(wsMessages, null, 2));

  console.log('\n💾 Results saved to api-requests.json and ws-messages.json');

  // Keep browser open for manual exploration
  console.log('\n⏳ Browser remains open. Press Ctrl+C to exit.');

  // Keep script active
  await new Promise(() => {});
}

analyzeAPI().catch(console.error);
