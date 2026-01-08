import axios from 'axios';
import fs from 'fs';

const BRAND_ID = '2467728453932290048';
const BASE_URL = 'https://sp.btspcloud.xyz';

async function testAPI() {
  console.log('Testing sp.btspcloud.xyz API...\n');

  try {
    // 1. Get prematch events
    console.log('1. Fetching prematch events...');
    const prematchResp = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/0`);
    console.log('Prematch response keys:', Object.keys(prematchResp.data));
    fs.writeFileSync('prematch-sample.json', JSON.stringify(prematchResp.data, null, 2));
    console.log('Saved to prematch-sample.json\n');

    // Get detailed prematch data
    const versions = prematchResp.data.top_events_versions || [];
    if (versions.length > 0) {
      console.log(`2. Fetching detailed prematch (version ${versions[0]})...`);
      const detailedResp = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/${versions[0]}`);
      fs.writeFileSync('prematch-detailed.json', JSON.stringify(detailedResp.data, null, 2));
      console.log('Saved to prematch-detailed.json\n');
    }

    // 2. Get live events
    console.log('3. Fetching live events...');
    const liveResp = await axios.get(`${BASE_URL}/api/v4/live/brand/${BRAND_ID}/en/0`);
    console.log('Live response keys:', Object.keys(liveResp.data));
    fs.writeFileSync('live-sample.json', JSON.stringify(liveResp.data, null, 2));
    console.log('Saved to live-sample.json\n');

    // 3. Get market descriptions
    console.log('4. Fetching market descriptions...');
    const marketsResp = await axios.get(`${BASE_URL}/api/v3/descriptions/brand/${BRAND_ID}/markets/en`);
    fs.writeFileSync('markets.json', JSON.stringify(marketsResp.data, null, 2));
    console.log('Saved to markets.json\n');

    // 4. Get status descriptions
    console.log('5. Fetching status descriptions...');
    const statusResp = await axios.get(`${BASE_URL}/api/v1/descriptions/statuses/en`);
    fs.writeFileSync('statuses.json', JSON.stringify(statusResp.data, null, 2));
    console.log('Saved to statuses.json\n');

    // 5. Get sidebar/sports list
    console.log('6. Fetching side data (sports list)...');
    const sideResp = await axios.get(`${BASE_URL}/api/v1/side/brand/${BRAND_ID}/0`);
    fs.writeFileSync('side-data.json', JSON.stringify(sideResp.data, null, 2));
    console.log('Saved to side-data.json\n');

    // 6. Get settings
    console.log('7. Fetching settings...');
    const settingsResp = await axios.get(`${BASE_URL}/api/v2/auth/brand/${BRAND_ID}/settings?lang=en`);
    fs.writeFileSync('settings.json', JSON.stringify(settingsResp.data, null, 2));
    console.log('Saved to settings.json\n');

    // 7. Get top events
    console.log('8. Fetching top events...');
    const topResp = await axios.get(`${BASE_URL}/api/v1/top/events/${BRAND_ID}/country/SE/currency/USD/lang/en`);
    fs.writeFileSync('top-events.json', JSON.stringify(topResp.data, null, 2));
    console.log('Saved to top-events.json\n');

    console.log('=== ALL DONE ===');
    console.log('Check the JSON files for data structure');

  } catch (error) {
    console.error('Error:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

testAPI();
