import { gotScraping } from 'got-scraping';

async function compareSports() {
  // Get Stake sports
  const stakeResponse = await gotScraping({
    url: 'https://stake.ac/_api/graphql',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'x-language': 'en',
      'Origin': 'https://stake.ac',
      'Referer': 'https://stake.ac/sports/home',
    },
    body: JSON.stringify({
      query: 'query { sportList { id name slug } }'
    }),
    headerGeneratorOptions: { browsers: ['chrome'], operatingSystems: ['windows'], devices: ['desktop'] },
  });
  const stakeData = JSON.parse(stakeResponse.body);
  const stakeSports = stakeData.data.sportList;

  console.log('=== Stake Sports (10 total) ===');
  stakeSports.forEach(s => console.log(`  ${s.slug} - ${s.name}`));

  // Get JetTon sports
  const jettonResponse = await fetch('http://localhost:3000/api/events?type=prematch');
  const jettonData = await jettonResponse.json();

  const jettonSports = {};
  jettonData.events?.forEach(e => {
    const key = e.sportSlug || 'unknown';
    if (!jettonSports[key]) jettonSports[key] = { name: e.sport, count: 0 };
    jettonSports[key].count++;
  });

  console.log('\n=== JetTon Sports ===');
  const sortedJetton = Object.entries(jettonSports).sort((a, b) => b[1].count - a[1].count);
  sortedJetton.forEach(([slug, info]) => console.log(`  ${slug} - ${info.name} (${info.count})`));

  // Compare
  const stakeSlugSet = new Set(stakeSports.map(s => s.slug));
  const jettonSlugSet = new Set(Object.keys(jettonSports));

  console.log('\n=== Sports in JetTon but NOT in Stake ===');
  for (const [slug, info] of sortedJetton) {
    if (!stakeSlugSet.has(slug)) {
      console.log(`  ${slug} - ${info.name} (${info.count} events)`);
    }
  }

  console.log('\n=== Sports in BOTH (matched) ===');
  for (const [slug, info] of sortedJetton) {
    if (stakeSlugSet.has(slug)) {
      console.log(`  ${slug} - ${info.name} (${info.count} JetTon events)`);
    }
  }
}

compareSports().catch(console.error);
