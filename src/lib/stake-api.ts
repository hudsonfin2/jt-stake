import axios from 'axios';

const STAKE_API_URL = 'https://stake.ac/_api/graphql';

// Sport IDs for Stake.com
export const STAKE_SPORTS = {
  SOCCER: 'soccer',
  BASKETBALL: 'basketball',
  TENNIS: 'tennis',
  ICE_HOCKEY: 'ice-hockey',
  AMERICAN_FOOTBALL: 'american-football',
  BASEBALL: 'baseball',
  MMA: 'mma',
  BOXING: 'boxing',
  ESPORTS_DOTA: 'dota-2',
  ESPORTS_CS: 'counter-strike',
  ESPORTS_LOL: 'league-of-legends',
  VOLLEYBALL: 'volleyball',
  HANDBALL: 'handball',
  TABLE_TENNIS: 'table-tennis',
};

const HEADERS = {
  'accept': '*/*',
  'x-language': 'en',
  'content-type': 'application/json',
  'Origin': 'https://stake.ac',
  'Referer': 'https://stake.ac/',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

// GraphQL query for upcoming fixtures
const UPCOMING_FIXTURES_QUERY = `
query SportFixtureList($type: SportSearchEnum!, $sportId: String!, $groups: String!, $limit: Int!, $offset: Int!) {
  sport(sportId: $sportId) {
    id
    name
    fixtureCount(type: $type)
    fixtureList(type: $type, limit: $limit, offset: $offset) {
      ...FixturePreview
      groups(groups: [$groups], status: [active, suspended, deactivated]) {
        ...GroupFixture
        __typename
      }
      __typename
    }
    __typename
  }
}

fragment FixturePreview on SportFixture {
  id
  status
  slug
  marketCount(status: [active, suspended])
  data {
    ...FixtureDataMatch
    __typename
  }
  tournament {
    ...TournamentTree
    __typename
  }
  eventStatus {
    ...FixtureEventStatus
    __typename
  }
  __typename
}

fragment FixtureDataMatch on SportFixtureDataMatch {
  startTime
  competitors {
    ...Competitor
    __typename
  }
  __typename
}

fragment Competitor on SportFixtureCompetitor {
  name
  extId
  countryCode
  abbreviation
  __typename
}

fragment TournamentTree on SportTournament {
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
      __typename
    }
    __typename
  }
  __typename
}

fragment FixtureEventStatus on SportFixtureEventStatus {
  homeScore
  awayScore
  matchStatus
  clock {
    matchTime
    remainingTime
    __typename
  }
  periodScores {
    homeScore
    awayScore
    matchStatus
    __typename
  }
  __typename
}

fragment GroupFixture on SportGroup {
  ...Group
  templates {
    ...Template
    markets {
      ...MarketFragment
      __typename
    }
    __typename
  }
  __typename
}

fragment Group on SportGroup {
  name
  translation
  rank
  __typename
}

fragment Template on SportGroupTemplate {
  extId
  rank
  __typename
}

fragment MarketFragment on SportMarket {
  id
  name
  status
  extId
  specifiers
  outcomes {
    id
    active
    name
    odds
    __typename
  }
  __typename
}
`;

// GraphQL query for live fixtures
const LIVE_FIXTURES_QUERY = `
query liveSportFixtureList($sportId: String!, $groups: String!, $tournamentLimit: Int = 25) {
  sport(sportId: $sportId) {
    id
    tournamentList(type: live, limit: $tournamentLimit) {
      ...TournamentTreeFragment
      fixtureList(type: live) {
        ...FixturePreviewFragment
        groups(groups: [$groups], status: [active, suspended, deactivated]) {
          ...GroupFixtureFragment
          __typename
        }
        __typename
      }
      __typename
    }
    __typename
  }
}

fragment GroupFixtureFragment on SportGroup {
  ...Group
  templates {
    ...TemplateFragment
    markets {
      ...MarketFragment
      __typename
    }
    __typename
  }
  __typename
}

fragment MarketFragment on SportMarket {
  id
  name
  status
  extId
  specifiers
  outcomes {
    id
    active
    name
    odds
    __typename
  }
  __typename
}

fragment TemplateFragment on SportGroupTemplate {
  extId
  rank
  __typename
}

fragment Group on SportGroup {
  name
  translation
  rank
  __typename
}

fragment FixturePreviewFragment on SportFixture {
  id
  extId
  status
  slug
  marketCount(status: [active, suspended])
  data {
    ...FixtureDataMatchFragment
    __typename
  }
  eventStatus {
    ...FixtureEventStatus
    __typename
  }
  tournament {
    ...TournamentTreeFragment
    __typename
  }
  __typename
}

fragment FixtureDataMatchFragment on SportFixtureDataMatch {
  startTime
  competitors {
    ...CompetitorFragment
    __typename
  }
  __typename
}

fragment CompetitorFragment on SportFixtureCompetitor {
  name
  extId
  countryCode
  abbreviation
  __typename
}

fragment FixtureEventStatus on SportFixtureEventStatus {
  homeScore
  awayScore
  matchStatus
  clock {
    matchTime
    remainingTime
    __typename
  }
  periodScores {
    homeScore
    awayScore
    matchStatus
    __typename
  }
  __typename
}

fragment TournamentTreeFragment on SportTournament {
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
      __typename
    }
    __typename
  }
  __typename
}
`;

// Query to get all sports with fixture counts
const SPORTS_LIST_QUERY = `
query SportList {
  sports {
    id
    name
    slug
    position
    fixtureCount(type: upcoming)
    liveFixtureCount: fixtureCount(type: live)
    __typename
  }
}
`;

export interface StakeCompetitor {
  name: string;
  extId: string;
  countryCode: string;
  abbreviation: string;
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
  extId: string;
  specifiers: string;
  outcomes: StakeOutcome[];
}

export interface StakeFixture {
  id: string;
  status: string;
  slug: string;
  marketCount: number;
  data: {
    startTime: string;
    competitors: StakeCompetitor[];
  };
  tournament: {
    id: string;
    name: string;
    slug: string;
    category: {
      id: string;
      name: string;
      slug: string;
      sport: {
        id: string;
        name: string;
        slug: string;
      };
    };
  };
  eventStatus?: {
    homeScore: number;
    awayScore: number;
    matchStatus: string;
    clock?: {
      matchTime: string;
      remainingTime: string;
    };
    periodScores?: {
      homeScore: number;
      awayScore: number;
      matchStatus: string;
    }[];
  };
  groups?: {
    name: string;
    templates: {
      markets: StakeMarket[];
    }[];
  }[];
}

export interface StakeSport {
  id: string;
  name: string;
  slug: string;
  position: number;
  fixtureCount: number;
  liveFixtureCount: number;
}

export async function fetchStakeSports(): Promise<StakeSport[]> {
  try {
    const response = await axios.post(
      STAKE_API_URL,
      {
        operationName: 'SportList',
        variables: {},
        query: SPORTS_LIST_QUERY,
      },
      { headers: HEADERS, timeout: 10000 }
    );

    return response.data?.data?.sports || [];
  } catch (error) {
    console.error('Error fetching Stake sports:', error);
    return [];
  }
}

export async function fetchStakeUpcomingFixtures(
  sportId: string,
  limit: number = 50,
  offset: number = 0
): Promise<StakeFixture[]> {
  try {
    const response = await axios.post(
      STAKE_API_URL,
      {
        operationName: 'SportFixtureList',
        variables: {
          type: 'upcoming',
          sportId,
          groups: 'winner',
          limit,
          offset,
        },
        query: UPCOMING_FIXTURES_QUERY,
      },
      { headers: HEADERS, timeout: 15000 }
    );

    return response.data?.data?.sport?.fixtureList || [];
  } catch (error) {
    console.error(`Error fetching Stake upcoming fixtures for ${sportId}:`, error);
    return [];
  }
}

export async function fetchStakeLiveFixtures(sportId: string): Promise<StakeFixture[]> {
  try {
    const response = await axios.post(
      STAKE_API_URL,
      {
        operationName: 'liveSportFixtureList',
        variables: {
          sportId,
          groups: 'winner',
          tournamentLimit: 50,
        },
        query: LIVE_FIXTURES_QUERY,
      },
      { headers: HEADERS, timeout: 15000 }
    );

    const tournaments = response.data?.data?.sport?.tournamentList || [];
    const fixtures: StakeFixture[] = [];

    for (const tournament of tournaments) {
      if (tournament.fixtureList) {
        for (const fixture of tournament.fixtureList) {
          fixtures.push({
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

    return fixtures;
  } catch (error) {
    console.error(`Error fetching Stake live fixtures for ${sportId}:`, error);
    return [];
  }
}

// Fetch fixtures for multiple sports at once
export async function fetchAllStakeFixtures(
  type: 'upcoming' | 'live' | 'all' = 'all',
  sportSlugs?: string[]
): Promise<{ fixtures: StakeFixture[]; sports: StakeSport[] }> {
  try {
    // First get list of available sports
    const allSports = await fetchStakeSports();

    // Filter sports if specific ones are requested
    const sportsToFetch = sportSlugs
      ? allSports.filter(s => sportSlugs.includes(s.slug))
      : allSports.filter(s => s.fixtureCount > 0 || s.liveFixtureCount > 0);

    const allFixtures: StakeFixture[] = [];

    // Fetch fixtures for each sport in parallel
    const fetchPromises: Promise<StakeFixture[]>[] = [];

    for (const sport of sportsToFetch.slice(0, 10)) { // Limit to top 10 sports
      if (type === 'upcoming' || type === 'all') {
        if (sport.fixtureCount > 0) {
          fetchPromises.push(fetchStakeUpcomingFixtures(sport.slug, 30));
        }
      }
      if (type === 'live' || type === 'all') {
        if (sport.liveFixtureCount > 0) {
          fetchPromises.push(fetchStakeLiveFixtures(sport.slug));
        }
      }
    }

    const results = await Promise.all(fetchPromises);

    for (const fixtures of results) {
      allFixtures.push(...fixtures);
    }

    return { fixtures: allFixtures, sports: allSports };
  } catch (error) {
    console.error('Error fetching all Stake fixtures:', error);
    return { fixtures: [], sports: [] };
  }
}
