import axios from 'axios';

const BRAND_ID = '2467728453932290048';
const BASE_URL = 'https://sp.btspcloud.xyz';

export interface Competitor {
  id: string;
  sport_id: string;
  name: string;
  abbreviation: string;
}

export interface EventDescription {
  scheduled: number;
  type: string;
  slug: string;
  sport: string;
  category: string;
  tournament: string;
  competitors: Competitor[];
}

export interface MarketOutcome {
  k: string; // odds/coefficient
  s?: number; // suspended
}

export interface MarketVariant {
  [outcomeId: string]: MarketOutcome;
}

export interface Market {
  [specifier: string]: MarketVariant;
}

export interface Event {
  desc: EventDescription;
  markets: {
    [marketId: string]: Market;
  };
}

export interface Sport {
  name: string;
  slug: string;
  inside_out: boolean;
  priority: number;
}

export interface Tournament {
  name: string;
  slug: string;
  priority: number;
}

export interface Category {
  name: string;
  slug: string;
  priority: number;
}

export interface PrematchData {
  epoch: number;
  version: number;
  generated: number;
  sports: { [id: string]: Sport };
  categories: { [id: string]: Category };
  tournaments: { [id: string]: Tournament };
  events: { [id: string]: Event };
}

export interface MarketDescription {
  id: string;
  name: string;
  order: { [sportId: string]: number };
  variants?: { [key: string]: any[] };
  specifiers?: string[];
}

export interface MarketsData {
  [marketId: string]: MarketDescription;
}

// Market outcome names
export const OUTCOME_NAMES: { [key: string]: string } = {
  '1': 'Home',
  '2': 'Draw',
  '3': 'Away',
  '4': 'Team 1',
  '5': 'Team 2',
  '9': '1X',
  '10': 'X2',
  '11': '12',
  '12': 'Over',
  '13': 'Under',
  '1714': 'Home',
  '1715': 'Away',
};

export async function fetchPrematchData(includeAllEvents = true): Promise<PrematchData> {
  // First get the version info
  const versionResp = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/0`, {
    headers: { 'Accept-Encoding': 'gzip, deflate' },
    decompress: true,
  });
  const topVersions = versionResp.data.top_events_versions || [];
  const restVersions = versionResp.data.rest_events_versions || [];

  if (topVersions.length === 0) {
    throw new Error('No prematch versions available');
  }

  // Get top events first
  const dataResp = await axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/${topVersions[0]}`, {
    headers: { 'Accept-Encoding': 'gzip, deflate' },
    decompress: true,
  });
  const result: PrematchData = dataResp.data;

  // Also fetch rest events if requested
  if (includeAllEvents && restVersions.length > 0) {
    const restPromises = restVersions.map((version: number) =>
      axios.get(`${BASE_URL}/api/v4/prematch/brand/${BRAND_ID}/en/${version}`, {
        headers: { 'Accept-Encoding': 'gzip, deflate' },
        decompress: true,
      }).catch(() => null) // Ignore errors for individual chunks
    );

    const restResponses = await Promise.all(restPromises);

    for (const resp of restResponses) {
      if (resp?.data) {
        // Merge events, sports, categories, tournaments
        if (resp.data.events) {
          result.events = { ...result.events, ...resp.data.events };
        }
        if (resp.data.sports) {
          result.sports = { ...result.sports, ...resp.data.sports };
        }
        if (resp.data.categories) {
          result.categories = { ...result.categories, ...resp.data.categories };
        }
        if (resp.data.tournaments) {
          result.tournaments = { ...result.tournaments, ...resp.data.tournaments };
        }
      }
    }
  }

  return result;
}

export async function fetchLiveData(): Promise<PrematchData> {
  const versionResp = await axios.get(`${BASE_URL}/api/v4/live/brand/${BRAND_ID}/en/0`, {
    headers: { 'Accept-Encoding': 'gzip, deflate' },
    decompress: true,
  });
  const versions = versionResp.data.top_events_versions || [];

  if (versions.length === 0) {
    throw new Error('No live versions available');
  }

  const dataResp = await axios.get(`${BASE_URL}/api/v4/live/brand/${BRAND_ID}/en/${versions[0]}`, {
    headers: { 'Accept-Encoding': 'gzip, deflate' },
    decompress: true,
  });
  return dataResp.data;
}

export async function fetchMarkets(): Promise<MarketsData> {
  const resp = await axios.get(`${BASE_URL}/api/v3/descriptions/brand/${BRAND_ID}/markets/en`, {
    headers: { 'Accept-Encoding': 'gzip, deflate' },
    decompress: true,
  });
  return resp.data;
}

// Popular sports IDs
export const SPORTS = {
  SOCCER: '1',
  BASKETBALL: '2',
  BASEBALL: '3',
  ICE_HOCKEY: '4',
  TENNIS: '5',
  HANDBALL: '6',
  AMERICAN_FOOTBALL: '16',
  MMA: '117',
  ESPORTS_DOTA: '111',
  ESPORTS_CS: '109',
  ESPORTS_LOL: '110',
};

// Main market IDs for different sports
export const MAIN_MARKETS = {
  '1x2': '1',          // 1X2 (soccer)
  'winner': '186',     // Winner (esports, tennis)
  'total': '18',       // Total goals
  'handicap': '16',    // Asian handicap
  'doubleChance': '10', // Double chance
  'btts': '29',        // Both teams to score
  'mapHandicap': '327', // Map handicap (esports)
  'totalMaps': '328',  // Total maps (esports)
};
