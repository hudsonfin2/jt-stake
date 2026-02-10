import { gotScraping } from 'got-scraping';

const STAKE_API_URL = 'https://stake.ac/_api/graphql';
const STAKE_PROXY_URL = 'http://D3gQ4slMag8gdvX:4mdgD7nZgPtb0dv@82.41.250.68:45336';

// GraphQL Queries
const SPORTS_LIST_QUERY = `
query SportList {
  sportList {
    id
    name
    slug
  }
}
`;

const FIXTURES_QUERY = `
query SportFixtures($sportId: String!, $limit: Int!, $offset: Int!) {
  sport(sportId: $sportId) {
    id
    name
    slug
    fixtureList(type: all, limit: $limit, offset: $offset) {
      id
      slug
      status
      data {
        ... on SportFixtureDataMatch {
          startTime
          competitors {
            name
          }
        }
      }
      groups(groups: ["winner"]) {
        templates {
          markets {
            id
            name
            status
            outcomes {
              id
              name
              odds
              active
            }
          }
        }
      }
      tournament {
        id
        name
        slug
        category {
          id
          name
          slug
          sport {
            id
            name
            slug
          }
        }
      }
    }
  }
}
`;

// Types
export interface StakeCompetitor {
  name: string;
}

export interface StakeOutcome {
  id: string;
  active: boolean;
  name: string;
  odds: string;
}

export interface StakeMarket {
  id: string;
  name: string;
  status: string;
  outcomes: StakeOutcome[];
}

export interface StakeFixture {
  id: string;
  status: string;
  slug: string;
  data?: {
    startTime?: string;
    competitors?: StakeCompetitor[];
  };
  groups?: {
    templates?: {
      markets?: StakeMarket[];
    }[];
  }[];
  tournament?: {
    id: string;
    name: string;
    slug: string;
    category?: {
      id: string;
      name: string;
      slug: string;
      sport?: {
        id: string;
        name: string;
        slug: string;
      };
    };
  };
}

export interface StakeSport {
  id: string;
  name: string;
  slug: string;
}

// Only main sports to scan (user requested)
// Soccer, Ice Hockey, Tennis, Basketball, CS2
const ALL_STAKE_SPORTS: StakeSport[] = [
  { id: '5b4b60b9-ed95-41e7-97e3-f33aa172cf12', name: 'Soccer', slug: 'soccer' },
  { id: 'e048e3a5-3742-490f-ac00-5b5f0d40b031', name: 'Ice Hockey', slug: 'ice-hockey' },
  { id: '8c7aea57-e9b1-414f-a095-206740716b4f', name: 'Tennis', slug: 'tennis' },
  { id: '285d2c11-61ff-4d65-97e8-1bad9fdfa2c0', name: 'Basketball', slug: 'basketball' },
  { id: '0159ee25-ef86-49f4-a01c-1b5040a98e05', name: 'CS2', slug: 'counter-strike' },
];

// Make GraphQL request using got-scraping
async function makeRequest(body: object): Promise<any> {
  const response = await gotScraping({
    url: STAKE_API_URL,
    method: 'POST',
    proxyUrl: STAKE_PROXY_URL,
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
    timeout: {
      request: 30000,
    },
  });

  if (response.body.includes('Just a moment')) {
    throw new Error('Cloudflare challenge detected');
  }

  return JSON.parse(response.body);
}

// Fetch sports list
export async function fetchStakeSports(): Promise<StakeSport[]> {
  try {
    const result = await makeRequest({
      operationName: 'SportList',
      variables: {},
      query: SPORTS_LIST_QUERY,
    });

    return result?.data?.sportList || [];
  } catch (error) {
    console.error('Error fetching Stake sports:', error);
    return [];
  }
}

// Fetch fixtures for a sport with pagination
export async function fetchStakeFixtures(
  sportId: string,
  maxFixtures: number = 200
): Promise<StakeFixture[]> {
  const allFixtures: StakeFixture[] = [];
  const pageSize = 50; // API max limit
  let offset = 0;

  try {
    while (allFixtures.length < maxFixtures) {
      const result = await makeRequest({
        operationName: 'SportFixtures',
        variables: {
          sportId,
          limit: pageSize,
          offset,
        },
        query: FIXTURES_QUERY,
      });

      if (result?.errors) {
        console.error(`GraphQL errors for ${sportId}:`, result.errors);
        break;
      }

      const fixtures = result?.data?.sport?.fixtureList || [];
      if (fixtures.length === 0) {
        break; // No more fixtures
      }

      allFixtures.push(...fixtures);
      offset += pageSize;

      // Stop if we got less than a full page (no more data)
      if (fixtures.length < pageSize) {
        break;
      }

      // Small delay between pagination requests
      await new Promise(r => setTimeout(r, 100));
    }

    return allFixtures.slice(0, maxFixtures);
  } catch (error) {
    console.error(`Error fetching Stake fixtures for ${sportId}:`, error);
    return allFixtures; // Return what we have
  }
}

// Fetch all fixtures from all sports
export async function fetchAllStakeFixtures(
  type: 'upcoming' | 'live' | 'all' = 'all',
  sportSlugs?: string[]
): Promise<{ fixtures: StakeFixture[]; sports: StakeSport[] }> {
  try {
    // Use hardcoded list of all discovered sports (sportList API only returns 10)
    const allSports = ALL_STAKE_SPORTS;

    console.log(`Using ${allSports.length} sports from Stake:`, allSports.map(s => s.slug).join(', '));

    // Use specified sports or ALL available sports (no filtering)
    const sportsToFetch = sportSlugs
      ? allSports.filter(s => sportSlugs.includes(s.slug))
      : allSports;

    const allFixtures: StakeFixture[] = [];

    // Fetch fixtures sequentially to avoid rate limiting
    for (const sport of sportsToFetch) {
      console.log(`Fetching ${sport.name} fixtures...`);

      try {
        // Fetch up to 300 fixtures per sport with pagination
        const fixtures = await fetchStakeFixtures(sport.id, 300);
        console.log(`  Got ${fixtures.length} fixtures for ${sport.name}`);
        allFixtures.push(...fixtures);
      } catch (err) {
        console.error(`Failed to fetch ${sport.name}:`, err);
      }

      // Small delay between sports
      await new Promise(r => setTimeout(r, 150));
    }

    console.log(`Total fixtures fetched: ${allFixtures.length}`);
    return { fixtures: allFixtures, sports: allSports };
  } catch (error) {
    console.error('Error fetching all Stake fixtures:', error);
    return { fixtures: [], sports: [] };
  }
}

// Get data info (for API response)
export function getStakeDataInfo(): { lastUpdated: string; fixturesCount: number; ageMinutes: number } | null {
  return {
    lastUpdated: new Date().toISOString(),
    fixturesCount: 0,
    ageMinutes: 0,
  };
}
