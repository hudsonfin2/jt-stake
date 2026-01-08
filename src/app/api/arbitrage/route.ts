import { NextResponse } from 'next/server';
import {
  findMatchingEvents,
  findArbitrageOpportunities,
  EventData,
} from '@/lib/matching';
import { fetchAllStakeFixtures, StakeFixture } from '@/lib/stake-api';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Cache for data
let stakeCache: { data: EventData[]; timestamp: number } | null = null;
const CACHE_TTL = 300000; // 5 minutes

// Fetch JetTon events from internal API
async function fetchJettonEvents(requestUrl: string): Promise<EventData[]> {
  try {
    // Get base URL from the incoming request to handle dynamic ports
    const url = new URL(requestUrl);
    const baseUrl = `${url.protocol}//${url.host}`;
    const response = await fetch(`${baseUrl}/api/events?type=prematch`, {
      cache: 'no-store',
    });

    if (!response.ok) {
      console.error('Failed to fetch JetTon events:', response.status);
      return [];
    }

    const data = await response.json();

    if (!data.success || !data.events) {
      return [];
    }

    return data.events.map((e: any) => ({
      id: e.id,
      homeTeam: e.homeTeam,
      awayTeam: e.awayTeam,
      sport: e.sport,
      sportSlug: e.sportSlug,
      tournament: e.tournament,
      scheduled: e.scheduled,
      markets: e.markets || [],
      link: e.link,
      source: 'jetton' as const,
    }));
  } catch (error) {
    console.error('Error fetching JetTon events:', error);
    return [];
  }
}

// Convert Stake fixture to EventData format
function convertStakeFixture(fixture: StakeFixture): EventData | null {
  try {
    if (!fixture.data?.competitors || fixture.data.competitors.length < 2) {
      return null;
    }

    const homeTeam = fixture.data.competitors[0]?.name || 'Unknown';
    const awayTeam = fixture.data.competitors[1]?.name || 'Unknown';
    const startTime = fixture.data.startTime
      ? new Date(fixture.data.startTime).getTime() / 1000
      : 0;

    // Extract markets from groups
    const markets: { name: string; outcomes: { name: string; odds: string | number }[] }[] = [];

    if (fixture.groups) {
      for (const group of fixture.groups) {
        if (group.templates) {
          for (const template of group.templates) {
            if (template.markets) {
              for (const market of template.markets) {
                if (market.status === 'active' && market.outcomes?.length > 0) {
                  markets.push({
                    name: market.name || 'Winner',
                    outcomes: market.outcomes
                      .filter(o => o.active)
                      .map(o => ({
                        name: o.name,
                        odds: parseFloat(o.odds) || 0,
                      })),
                  });
                }
              }
            }
          }
        }
      }
    }

    const sportSlug = fixture.tournament?.category?.sport?.slug || 'unknown';
    const sportName = fixture.tournament?.category?.sport?.name || 'Unknown';

    return {
      id: fixture.id,
      homeTeam,
      awayTeam,
      sport: sportName,
      sportSlug,
      tournament: fixture.tournament?.name || 'Unknown',
      scheduled: startTime,
      markets,
      link: `https://stake.ac/sports/${sportSlug}/${fixture.tournament?.category?.slug || 'unknown'}/${fixture.tournament?.slug || 'unknown'}/${fixture.slug}`,
      source: 'stake' as const,
    };
  } catch (error) {
    console.error('Error converting Stake fixture:', error);
    return null;
  }
}

// Fetch Stake events
async function fetchStakeEvents(): Promise<EventData[]> {
  try {
    // Check cache
    if (stakeCache && Date.now() - stakeCache.timestamp < CACHE_TTL) {
      console.log('Using cached Stake data');
      return stakeCache.data;
    }

    console.log('Fetching fresh Stake data...');
    const { fixtures } = await fetchAllStakeFixtures('all');

    const events: EventData[] = [];
    for (const fixture of fixtures) {
      const event = convertStakeFixture(fixture);
      if (event && event.markets.length > 0) {
        events.push(event);
      }
    }

    // Update cache
    stakeCache = { data: events, timestamp: Date.now() };

    console.log(`Fetched ${events.length} Stake events with markets`);
    return events;
  } catch (error) {
    console.error('Error fetching Stake events:', error);
    if (stakeCache) {
      console.log('Returning stale cache due to error');
      return stakeCache.data;
    }
    return [];
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sportFilter = searchParams.get('sport');
    const maxSpread = parseFloat(searchParams.get('maxSpread') || '5');

    // Fetch events from both bookmakers in parallel
    const [jettonEvents, stakeEvents] = await Promise.all([
      fetchJettonEvents(request.url),
      fetchStakeEvents(),
    ]);

    // Apply sport filter if specified
    let filteredJetton = jettonEvents;
    let filteredStake = stakeEvents;

    if (sportFilter) {
      filteredJetton = jettonEvents.filter(
        (e) => e.sportSlug === sportFilter
      );
      filteredStake = stakeEvents.filter(
        (e) => e.sportSlug === sportFilter
      );
    }

    // Find matching events
    const matchedEvents = findMatchingEvents(filteredJetton, filteredStake);

    // Find arbitrage opportunities
    const opportunities = findArbitrageOpportunities(matchedEvents, maxSpread);

    // Get unique sports from matched events
    const sportsSet = new Map<string, { slug: string; name: string; count: number }>();

    for (const match of matchedEvents) {
      const sport = match.sport;
      const slug = match.jetton?.sportSlug || match.stake?.sportSlug || '';
      const existing = sportsSet.get(slug);

      if (existing) {
        existing.count++;
      } else {
        sportsSet.set(slug, { slug, name: sport, count: 1 });
      }
    }

    const sports = Array.from(sportsSet.values()).sort((a, b) => b.count - a.count);

    // Data metadata
    const stakeDataMeta = {
      lastUpdated: stakeCache ? new Date(stakeCache.timestamp).toISOString() : new Date().toISOString(),
      dataAgeMinutes: stakeCache ? Math.round((Date.now() - stakeCache.timestamp) / 60000) : 0,
    };

    return NextResponse.json({
      success: true,
      summary: {
        jettonEvents: jettonEvents.length,
        stakeEvents: stakeEvents.length,
        matchedEvents: matchedEvents.length,
        opportunities: opportunities.length,
        arbitrageCount: opportunities.filter((o) => o.isArbitrage).length,
      },
      sports,
      matchedEvents: matchedEvents.map((m) => ({
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        sport: m.sport,
        scheduled: m.scheduled,
        confidence: m.matchConfidence,
        jettonLink: m.jetton?.link,
        stakeLink: m.stake?.link,
      })),
      opportunities: opportunities.map((o) => ({
        homeTeam: o.match.homeTeam,
        awayTeam: o.match.awayTeam,
        sport: o.match.sport,
        scheduled: o.match.scheduled,
        marketType: o.marketType,
        outcome1: o.outcome1,
        outcome2: o.outcome2,
        spread: parseFloat(o.spread.toFixed(2)),
        impliedProbability: parseFloat(o.impliedProbability.toFixed(2)),
        profit: parseFloat(o.profit.toFixed(2)),
        isArbitrage: o.isArbitrage,
      })),
      meta: {
        stakeData: stakeDataMeta,
        maxSpread,
      },
    });
  } catch (error) {
    console.error('Error in arbitrage API:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to process arbitrage data',
        summary: {
          jettonEvents: 0,
          stakeEvents: 0,
          matchedEvents: 0,
          opportunities: 0,
          arbitrageCount: 0,
        },
        sports: [],
        matchedEvents: [],
        opportunities: [],
      },
      { status: 500 }
    );
  }
}
