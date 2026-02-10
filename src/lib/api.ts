/**
 * Bookmaker API client - placeholder
 *
 * This file previously contained the JetTon (BTS Cloud) API integration.
 * It has been stripped to serve as a template for plugging in a different
 * bookmaker. Implement the three fetch functions below to connect a new
 * data source; the events route and arbitrage pipeline will pick it up
 * automatically.
 */

// -- Types (generic, reuse for any bookmaker) ---------------------------------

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

// -- Outcome label map --------------------------------------------------------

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

// -- Stubs (replace with a real bookmaker implementation) ---------------------

const EMPTY_DATA: PrematchData = {
  epoch: 0,
  version: 0,
  generated: 0,
  sports: {},
  categories: {},
  tournaments: {},
  events: {},
};

export async function fetchPrematchData(_includeAllEvents = true): Promise<PrematchData> {
  // TODO: implement for your bookmaker
  return EMPTY_DATA;
}

export async function fetchLiveData(): Promise<PrematchData> {
  // TODO: implement for your bookmaker
  return EMPTY_DATA;
}

export async function fetchMarkets(): Promise<MarketsData> {
  // TODO: implement for your bookmaker
  return {};
}

// -- Sport / market ID maps (adjust per bookmaker) ----------------------------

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

export const MAIN_MARKETS = {
  '1x2': '1',
  'winner': '186',
  'total': '18',
  'handicap': '16',
  'doubleChance': '10',
  'btts': '29',
  'mapHandicap': '327',
  'totalMaps': '328',
};
