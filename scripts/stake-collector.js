/**
 * Stake.ac Data Collector
 * Uses Puppeteer with stealth to bypass Cloudflare protection
 * Run this script periodically to update stake-data.json
 */

import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

puppeteer.use(StealthPlugin());

const STAKE_URL = 'https://stake.ac/sports/home';
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'stake-data.json');

// Sports to collect
const SPORTS_TO_COLLECT = [
  'soccer',
  'basketball',
  'tennis',
  'ice-hockey',
  'american-football',
  'baseball',
  'volleyball',
  'handball',
  'table-tennis',
];

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function collectStakeData() {
  console.log('🚀 Starting Stake data collection...');

  // Ensure data directory exists
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    headless: false, // Set to false for debugging
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1920,1080',
    ],
  });

  try {
    const page = await browser.newPage();

    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );

    await page.setViewport({ width: 1920, height: 1080 });

    // Intercept GraphQL responses
    const collectedFixtures = [];
    const collectedSports = [];

    page.on('response', async (response) => {
      const url = response.url();
      if (url.includes('/_api/graphql')) {
        try {
          const json = await response.json();

          // Collect sports list
          if (json.data?.sports) {
            for (const sport of json.data.sports) {
              if (!collectedSports.find(s => s.id === sport.id)) {
                collectedSports.push(sport);
              }
            }
          }

          // Collect fixtures from sport queries
          if (json.data?.sport?.fixtureList) {
            for (const fixture of json.data.sport.fixtureList) {
              if (!collectedFixtures.find(f => f.id === fixture.id)) {
                collectedFixtures.push(fixture);
              }
            }
          }

          // Collect from tournament lists (live events)
          if (json.data?.sport?.tournamentList) {
            for (const tournament of json.data.sport.tournamentList) {
              if (tournament.fixtureList) {
                for (const fixture of tournament.fixtureList) {
                  if (!collectedFixtures.find(f => f.id === fixture.id)) {
                    collectedFixtures.push({
                      ...fixture,
                      tournament: {
                        id: tournament.id,
                        name: tournament.name,
                        slug: tournament.slug,
                        category: tournament.category,
                      },
                    });
                  }
                }
              }
            }
          }
        } catch (e) {
          // Ignore non-JSON responses
        }
      }
    });

    console.log('📌 Navigating to Stake sports...');
    await page.goto(STAKE_URL, { waitUntil: 'networkidle2', timeout: 60000 });

    // Wait for Cloudflare challenge if present
    await delay(5000);

    // Check if we passed Cloudflare
    const content = await page.content();
    if (content.includes('Just a moment')) {
      console.log('⏳ Waiting for Cloudflare challenge...');
      await delay(10000);
    }

    console.log('✅ Page loaded, collecting data...');

    // Navigate to each sport to trigger data loading
    for (const sport of SPORTS_TO_COLLECT) {
      try {
        console.log(`📊 Collecting ${sport}...`);
        await page.goto(`https://stake.ac/sports/${sport}`, {
          waitUntil: 'networkidle2',
          timeout: 30000
        });
        await delay(3000);
      } catch (e) {
        console.log(`⚠️ Error collecting ${sport}: ${e.message}`);
      }
    }

    // Process collected fixtures
    const processedFixtures = collectedFixtures
      .filter(f => f.data?.competitors?.length >= 2)
      .map(fixture => {
        const homeTeam = fixture.data.competitors[0]?.name || 'Unknown';
        const awayTeam = fixture.data.competitors[1]?.name || 'Unknown';

        // Extract markets/odds
        let odds = null;
        if (fixture.groups) {
          for (const group of fixture.groups) {
            if (group.templates) {
              for (const template of group.templates) {
                if (template.markets) {
                  for (const market of template.markets) {
                    if (market.status === 'active' && market.outcomes?.length > 0) {
                      odds = {
                        marketName: market.name || 'Winner',
                        outcomes: market.outcomes
                          .filter(o => o.active)
                          .map(o => ({
                            name: o.name,
                            odds: parseFloat(o.odds) || 0,
                          })),
                      };
                      break;
                    }
                  }
                }
                if (odds) break;
              }
            }
            if (odds) break;
          }
        }

        return {
          id: fixture.id,
          slug: fixture.slug,
          status: fixture.status,
          homeTeam,
          awayTeam,
          startTimestamp: new Date(fixture.data.startTime).getTime() / 1000,
          sport: fixture.tournament?.category?.sport?.name || 'Unknown',
          sportSlug: fixture.tournament?.category?.sport?.slug || 'unknown',
          tournament: fixture.tournament?.name || 'Unknown',
          category: fixture.tournament?.category?.name || 'Unknown',
          link: `https://stake.ac/sports/${fixture.tournament?.category?.sport?.slug || 'soccer'}/${fixture.tournament?.category?.slug || 'unknown'}/${fixture.tournament?.slug || 'unknown'}/${fixture.slug}`,
          odds,
          eventStatus: fixture.eventStatus,
        };
      });

    // Save data
    const data = {
      timestamp: Date.now(),
      lastUpdated: new Date().toISOString(),
      fixturesCount: processedFixtures.length,
      sportsCount: collectedSports.length,
      fixtures: processedFixtures,
      sports: collectedSports,
    };

    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

    console.log('\n' + '='.repeat(50));
    console.log('📊 COLLECTION COMPLETE');
    console.log(`   Fixtures: ${processedFixtures.length}`);
    console.log(`   Sports: ${collectedSports.length}`);
    console.log(`   Saved to: ${DATA_FILE}`);
    console.log('='.repeat(50));

    return data;
  } catch (error) {
    console.error('❌ Collection error:', error);
    throw error;
  } finally {
    await browser.close();
  }
}

// Run if called directly
collectStakeData()
  .then(() => {
    console.log('✅ Done!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Failed:', error);
    process.exit(1);
  });
