import { chromium } from 'patchright';

const PROXY = {
  server: 'http://82.41.250.68:45336',
  username: 'D3gQ4slMag8gdvX',
  password: '4mdgD7nZgPtb0dv',
};

// Direct game URL from the NBA listing
const GAME_URL = 'https://stake.ac/sports/basketball/usa/nba/46229716-new-york-knicks-indiana-pacers';

async function main() {
  console.log('=== INTERCEPT NBA PLAYER PROPS ===\n');

  const browser = await chromium.launch({ headless: false, proxy: PROXY });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  const allCaptures = [];

  // Intercept ALL GraphQL traffic (HTTP + WS)
  page.on('request', req => {
    if (req.url().includes('graphql') && req.method() === 'POST') {
      try {
        const body = JSON.parse(req.postData());
        const opName = body.operationName || body.query?.match(/(?:query|mutation|subscription)\s+(\w+)/)?.[1] || 'anon';
        allCaptures.push({ type: 'gql_req', opName, query: body.query, variables: body.variables, ts: Date.now() });
        console.log(`  → [HTTP] ${opName}`);
      } catch {}
    }
  });

  page.on('response', async resp => {
    if (resp.url().includes('graphql') && resp.request().method() === 'POST') {
      try {
        const body = await resp.json();
        const reqBody = JSON.parse(resp.request().postData());
        const opName = reqBody.operationName || 'anon';
        allCaptures.push({ type: 'gql_resp', opName, data: body, ts: Date.now() });
      } catch {}
    }
  });

  page.on('websocket', ws => {
    console.log(`  [WS OPEN] ${ws.url()}`);
    ws.on('framesent', frame => {
      try {
        const data = JSON.parse(frame.payload);
        if (data.type === 'subscribe') {
          const op = data.payload?.operationName || data.payload?.query?.match(/(?:query|mutation|subscription)\s+(\w+)/)?.[1] || '?';
          allCaptures.push({ type: 'ws_sub', id: data.id, op, query: data.payload?.query, variables: data.payload?.variables, ts: Date.now() });
          console.log(`  → [WS SUB] ${op} id=${data.id} vars=${JSON.stringify(data.payload?.variables || {}).slice(0, 150)}`);
        }
      } catch {}
    });
    ws.on('framereceived', frame => {
      try {
        const data = JSON.parse(frame.payload);
        if (data.type === 'next' || data.type === 'data') {
          allCaptures.push({ type: 'ws_data', id: data.id, payload: data.payload, ts: Date.now() });
          const keys = Object.keys(data.payload?.data || {});
          const preview = JSON.stringify(data.payload?.data).slice(0, 150);
          console.log(`  ← [WS DATA] id=${data.id} keys=[${keys}] ${preview}`);
        }
      } catch {}
    });
  });

  try {
    // First pass Cloudflare
    console.log('Passing Cloudflare...');
    await page.goto('https://stake.ac/sports/home', { waitUntil: 'domcontentloaded', timeout: 60000 });
    for (let i = 0; i < 30; i++) {
      const content = await page.content();
      if (!content.includes('Just a moment') && !content.includes('Checking your browser')) break;
      console.log(`  CF check... (${i + 1}s)`);
      await page.waitForTimeout(1000);
    }
    await page.waitForTimeout(3000);
    console.log('CF cleared.\n');

    // Go directly to game page
    console.log(`Navigating to game: ${GAME_URL}\n`);
    allCaptures.length = 0;
    await page.goto(GAME_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(8000);

    const afterLoad = allCaptures.length;
    console.log(`\n--- Game page loaded. ${afterLoad} captures ---\n`);

    // Find all tabs
    const tabs = await page.evaluate(() => {
      // Get all text content of potential tab elements
      const candidates = Array.from(document.querySelectorAll('button, a, [role="tab"], [role="tablist"] > *'));
      return candidates
        .map(el => ({
          tag: el.tagName,
          text: el.textContent?.trim(),
          href: el.href || null,
          cls: (el.className || '').toString().slice(0, 80),
        }))
        .filter(el => el.text && el.text.length > 2 && el.text.length < 30)
        .filter(el => {
          const t = el.text.toLowerCase();
          return t.includes('main') || t.includes('player') || t.includes('prop') ||
                 t.includes('combo') || t.includes('half') || t.includes('team') ||
                 t.includes('quick') || t.includes('sgm') || t.includes('same game') ||
                 t.includes('match') || t.includes('all');
        });
    });

    console.log('Market tabs found:');
    for (const t of tabs) console.log(`  [${t.tag}] "${t.text}" ${t.href || ''}`);

    // Click Player Props tab
    console.log('\n--- Clicking Player Props ---\n');
    allCaptures.length = 0;

    const clickResult = await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('button, a, [role="tab"], [role="tablist"] > *, span'));
      // First try exact match
      for (const el of all) {
        if (el.textContent?.trim() === 'Player Props') {
          el.click();
          return { found: true, text: el.textContent.trim(), tag: el.tagName };
        }
      }
      // Try with href containing player-props
      for (const el of all) {
        if (el.href?.includes('player-props') || el.href?.includes('playerprops')) {
          el.click();
          return { found: true, text: el.textContent?.trim(), href: el.href, tag: el.tagName };
        }
      }
      // Try clicking link with ?tab=pp or similar
      const links = Array.from(document.querySelectorAll('a'));
      for (const a of links) {
        if (a.href?.includes('tab=pp') || a.href?.includes('tab=player')) {
          a.click();
          return { found: true, text: a.textContent?.trim(), href: a.href };
        }
      }
      return { found: false, tabTexts: all.filter(e => e.textContent?.trim().length < 25).map(e => e.textContent?.trim()).filter((v,i,a) => a.indexOf(v) === i).slice(0, 40) };
    });

    console.log('Click result:', JSON.stringify(clickResult, null, 2));
    await page.waitForTimeout(8000);

    console.log(`\n--- After Player Props click: ${allCaptures.length} new captures ---\n`);

    // Dump everything
    console.log('\n' + '═'.repeat(70));
    console.log('  ALL CAPTURES AFTER PLAYER PROPS CLICK');
    console.log('═'.repeat(70));

    for (const c of allCaptures) {
      if (c.type === 'gql_req') {
        console.log(`\n── [HTTP REQUEST] ${c.opName} ──`);
        console.log(`Variables: ${JSON.stringify(c.variables, null, 2)}`);
        console.log(`Query:\n${c.query}`);
      } else if (c.type === 'ws_sub') {
        console.log(`\n── [WS SUBSCRIBE] ${c.op} (id: ${c.id}) ──`);
        console.log(`Variables: ${JSON.stringify(c.variables, null, 2)}`);
        console.log(`Query:\n${c.query}`);
      } else if (c.type === 'ws_data') {
        const keys = Object.keys(c.payload?.data || {});
        const str = JSON.stringify(c.payload?.data);
        // Only show if it looks player-related or is a new subscription response
        if (str.toLowerCase().includes('player') || str.toLowerCase().includes('prop') || str.toLowerCase().includes('points')) {
          console.log(`\n── [WS DATA] id=${c.id} keys=[${keys}] ──`);
          console.log(str.slice(0, 5000));
        }
      } else if (c.type === 'gql_resp') {
        const str = JSON.stringify(c.data);
        if (str.toLowerCase().includes('player') || str.toLowerCase().includes('prop')) {
          console.log(`\n── [HTTP RESPONSE] ${c.opName} ──`);
          console.log(str.slice(0, 5000));
        }
      }
    }

    // Fallback: dump ALL ws_sub queries if nothing player-related found
    const playerCaptures = allCaptures.filter(c => {
      const str = JSON.stringify(c);
      return str.toLowerCase().includes('player') || str.toLowerCase().includes('prop');
    });

    if (playerCaptures.length === 0) {
      console.log('\n\n⚠ No player-related captures found. Dumping ALL subscription queries:\n');
      for (const c of allCaptures.filter(x => x.type === 'ws_sub' || x.type === 'gql_req')) {
        console.log(`\n── ${c.type}: ${c.opName || c.op} ──`);
        console.log(`Vars: ${JSON.stringify(c.variables)}`);
        console.log(`Query: ${(c.query || '').slice(0, 500)}`);
      }
    }

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await browser.close();
  }
}

main().catch(console.error);
