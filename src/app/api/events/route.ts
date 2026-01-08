import { NextResponse } from 'next/server';
import { fetchPrematchData, fetchLiveData, fetchMarkets, SPORTS, MAIN_MARKETS, OUTCOME_NAMES } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface ProcessedEvent {
  id: string;
  homeTeam: string;
  awayTeam: string;
  scheduled: number;
  scheduledFormatted: string;
  sport: string;
  sportId: string;
  sportSlug: string;
  tournament: string;
  category: string;
  isLive: boolean;
  markets: {
    name: string;
    outcomes: {
      name: string;
      odds: string;
      specifier?: string;
    }[];
  }[];
  link?: string;
  source?: 'jetton' | 'stake';
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp * 1000);
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function processEvents(
  data: any,
  markets: any,
  isLive: boolean
): ProcessedEvent[] {
  const events: ProcessedEvent[] = [];

  if (!data.events) return events;

  for (const [eventId, event] of Object.entries(data.events) as [string, any][]) {
    if (!event.desc?.competitors?.length) continue;
    if (!event.markets) continue;

    const sportId = event.desc.sport;
    const sport = data.sports?.[sportId];
    const tournament = data.tournaments?.[event.desc.tournament];
    const category = data.categories?.[event.desc.category];

    const processedMarkets: ProcessedEvent['markets'] = [];

    // Process 1x2 / Winner market
    const winnerMarketId = event.markets['1'] ? '1' : (event.markets['186'] ? '186' : null);
    if (winnerMarketId && event.markets[winnerMarketId]) {
      const marketData = event.markets[winnerMarketId];
      const marketDesc = markets[winnerMarketId];
      const outcomes: ProcessedEvent['markets'][0]['outcomes'] = [];

      // Get the default variant (empty string key or first variant)
      const variant = marketData[''] || Object.values(marketData)[0];
      if (variant) {
        for (const [outcomeId, outcomeData] of Object.entries(variant) as [string, any][]) {
          if (outcomeData.k && !outcomeData.s) {
            outcomes.push({
              name: OUTCOME_NAMES[outcomeId] || outcomeId,
              odds: outcomeData.k,
            });
          }
        }
      }

      if (outcomes.length > 0) {
        processedMarkets.push({
          name: marketDesc?.name || (winnerMarketId === '1' ? '1X2' : 'Winner'),
          outcomes,
        });
      }
    }

    // Process Total market
    if (event.markets['18']) {
      const marketData = event.markets['18'];
      const outcomes: ProcessedEvent['markets'][0]['outcomes'] = [];

      // Get main total line (usually 2.5 for soccer)
      for (const [specifier, variantData] of Object.entries(marketData) as [string, any][]) {
        const totalMatch = specifier.match(/total=(\d+\.?\d*)/);
        if (totalMatch) {
          const totalLine = totalMatch[1];
          for (const [outcomeId, outcomeData] of Object.entries(variantData) as [string, any][]) {
            if (outcomeData.k && !outcomeData.s) {
              outcomes.push({
                name: `${OUTCOME_NAMES[outcomeId] || outcomeId} ${totalLine}`,
                odds: outcomeData.k,
                specifier: totalLine,
              });
            }
          }
        }
      }

      // Sort by specifier and take main lines
      const mainTotals = outcomes
        .filter(o => o.specifier === '2.5' || o.specifier === '3.5')
        .slice(0, 4);

      if (mainTotals.length > 0) {
        processedMarkets.push({
          name: 'Total',
          outcomes: mainTotals,
        });
      }
    }

    // Process Double Chance
    if (event.markets['10']) {
      const marketData = event.markets['10'];
      const variant = marketData[''] || Object.values(marketData)[0];
      const outcomes: ProcessedEvent['markets'][0]['outcomes'] = [];

      if (variant) {
        for (const [outcomeId, outcomeData] of Object.entries(variant) as [string, any][]) {
          if (outcomeData.k && !outcomeData.s) {
            outcomes.push({
              name: OUTCOME_NAMES[outcomeId] || outcomeId,
              odds: outcomeData.k,
            });
          }
        }
      }

      if (outcomes.length > 0) {
        processedMarkets.push({
          name: 'Double Chance',
          outcomes,
        });
      }
    }

    // Process BTTS
    if (event.markets['29']) {
      const marketData = event.markets['29'];
      const variant = marketData[''] || Object.values(marketData)[0];
      const outcomes: ProcessedEvent['markets'][0]['outcomes'] = [];

      if (variant) {
        for (const [outcomeId, outcomeData] of Object.entries(variant) as [string, any][]) {
          if (outcomeData.k && !outcomeData.s) {
            const bttsNames: { [key: string]: string } = { '74': 'Yes', '76': 'No' };
            outcomes.push({
              name: bttsNames[outcomeId] || outcomeId,
              odds: outcomeData.k,
            });
          }
        }
      }

      if (outcomes.length > 0) {
        processedMarkets.push({
          name: 'BTTS',
          outcomes,
        });
      }
    }

    // For esports - Map Handicap
    if (event.markets['327']) {
      const marketData = event.markets['327'];
      const outcomes: ProcessedEvent['markets'][0]['outcomes'] = [];

      for (const [specifier, variantData] of Object.entries(marketData) as [string, any][]) {
        const hcpMatch = specifier.match(/hcp=(-?\d+\.?\d*)/);
        if (hcpMatch) {
          const hcp = hcpMatch[1];
          for (const [outcomeId, outcomeData] of Object.entries(variantData) as [string, any][]) {
            if (outcomeData.k && !outcomeData.s) {
              outcomes.push({
                name: `${OUTCOME_NAMES[outcomeId] || outcomeId} (${hcp})`,
                odds: outcomeData.k,
                specifier: hcp,
              });
            }
          }
        }
      }

      if (outcomes.length > 0) {
        processedMarkets.push({
          name: 'Map Handicap',
          outcomes: outcomes.slice(0, 4),
        });
      }
    }

    // For esports - Total Maps
    if (event.markets['328']) {
      const marketData = event.markets['328'];
      const outcomes: ProcessedEvent['markets'][0]['outcomes'] = [];

      for (const [specifier, variantData] of Object.entries(marketData) as [string, any][]) {
        const totalMatch = specifier.match(/total=(\d+\.?\d*)/);
        if (totalMatch) {
          const total = totalMatch[1];
          for (const [outcomeId, outcomeData] of Object.entries(variantData) as [string, any][]) {
            if (outcomeData.k && !outcomeData.s) {
              outcomes.push({
                name: `${OUTCOME_NAMES[outcomeId] || outcomeId} ${total}`,
                odds: outcomeData.k,
                specifier: total,
              });
            }
          }
        }
      }

      if (outcomes.length > 0) {
        processedMarkets.push({
          name: 'Total Maps',
          outcomes: outcomes.slice(0, 4),
        });
      }
    }

    if (processedMarkets.length === 0) continue;

    events.push({
      id: eventId,
      homeTeam: event.desc.competitors[0]?.name || 'Team 1',
      awayTeam: event.desc.competitors[1]?.name || 'Team 2',
      scheduled: event.desc.scheduled,
      scheduledFormatted: formatDate(event.desc.scheduled),
      sport: sport?.name || 'Unknown',
      sportId,
      sportSlug: sport?.slug || 'unknown',
      tournament: tournament?.name || 'Unknown',
      category: category?.name || 'Unknown',
      isLive,
      markets: processedMarkets,
      link: `https://jt-rocket.life/en/sportsbook/event/${eventId}`,
      source: 'jetton' as const,
    });
  }

  // Sort by scheduled time
  events.sort((a, b) => a.scheduled - b.scheduled);

  return events;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sportFilter = searchParams.get('sport');
    const type = searchParams.get('type') || 'prematch'; // prematch | live | all

    const [markets, prematchData, liveData] = await Promise.all([
      fetchMarkets(),
      type !== 'live' ? fetchPrematchData() : Promise.resolve(null),
      type !== 'prematch' ? fetchLiveData() : Promise.resolve(null),
    ]);

    let events: ProcessedEvent[] = [];

    if (prematchData) {
      events = [...events, ...processEvents(prematchData, markets, false)];
    }

    if (liveData) {
      events = [...events, ...processEvents(liveData, markets, true)];
    }

    // Filter by sport if specified
    if (sportFilter) {
      events = events.filter(e =>
        e.sportSlug === sportFilter || e.sportId === sportFilter
      );
    }

    // Get unique sports for filter
    const sportsSet = new Map<string, { id: string; name: string; slug: string; count: number }>();
    events.forEach(e => {
      const existing = sportsSet.get(e.sportId);
      if (existing) {
        existing.count++;
      } else {
        sportsSet.set(e.sportId, { id: e.sportId, name: e.sport, slug: e.sportSlug, count: 1 });
      }
    });

    const sports = Array.from(sportsSet.values()).sort((a, b) => b.count - a.count);

    return NextResponse.json({
      success: true,
      count: events.length,
      sports,
      events,
    });
  } catch (error) {
    console.error('Error fetching events:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch events' },
      { status: 500 }
    );
  }
}
