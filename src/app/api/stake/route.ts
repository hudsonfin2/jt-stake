import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface StakeFixture {
  id: string;
  slug: string;
  name: string;
  homeTeam: string;
  awayTeam: string;
  startTime: string;
  startTimestamp: number;
  tournament: string;
  category: string;
  sport: string;
  sportSlug: string;
  isLive: boolean;
  score: {
    home: number;
    away: number;
    status: string;
  } | null;
  odds: {
    marketName: string;
    outcomes: { name: string; odds: number }[];
  } | null;
  marketCount: number;
}

interface StakeData {
  timestamp: number;
  lastUpdated: string;
  source: string;
  count: number;
  fixtures: StakeFixture[];
}

// Transform Stake fixture to unified format
function transformFixture(fixture: StakeFixture) {
  return {
    id: fixture.id,
    homeTeam: fixture.homeTeam,
    awayTeam: fixture.awayTeam,
    scheduled: Math.floor(fixture.startTimestamp / 1000),
    scheduledFormatted: fixture.startTime
      ? new Date(fixture.startTime).toLocaleString('en-GB', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'TBD',
    sport: fixture.sport,
    sportId: fixture.sportSlug,
    sportSlug: fixture.sportSlug,
    tournament: fixture.tournament,
    category: fixture.category,
    isLive: fixture.isLive,
    score: fixture.score,
    markets: fixture.odds
      ? [
          {
            name: fixture.odds.marketName,
            outcomes: fixture.odds.outcomes.map((o) => ({
              name: o.name,
              odds: o.odds.toFixed(2),
            })),
          },
        ]
      : [],
    source: 'stake',
    link: `https://stake.ac/sports/${fixture.sportSlug}/${fixture.slug}`,
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sportFilter = searchParams.get('sport');
    const type = searchParams.get('type') || 'all';

    // Read cached data from file
    const dataPath = path.join(process.cwd(), 'data', 'stake-data.json');

    if (!fs.existsSync(dataPath)) {
      return NextResponse.json({
        success: false,
        error: 'No Stake data available. Run: npm run stake:collect',
        events: [],
        sports: [],
      });
    }

    const rawData: StakeData = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));

    // Check if data is stale (older than 1 hour)
    const dataAge = Date.now() - rawData.timestamp;
    const isStale = dataAge > 60 * 60 * 1000;

    // Transform fixtures
    let events = rawData.fixtures.map(transformFixture);

    // Filter by type
    if (type === 'live') {
      events = events.filter((e) => e.isLive);
    } else if (type === 'prematch') {
      events = events.filter((e) => !e.isLive);
    }

    // Filter by sport
    if (sportFilter) {
      events = events.filter(
        (e) => e.sportSlug === sportFilter || e.sportId === sportFilter
      );
    }

    // Get unique sports
    const sportsMap = new Map<
      string,
      { id: string; name: string; slug: string; count: number }
    >();

    for (const event of rawData.fixtures.map(transformFixture)) {
      const existing = sportsMap.get(event.sportSlug);
      if (existing) {
        existing.count++;
      } else {
        sportsMap.set(event.sportSlug, {
          id: event.sportSlug,
          name: event.sport,
          slug: event.sportSlug,
          count: 1,
        });
      }
    }

    const sports = Array.from(sportsMap.values()).sort(
      (a, b) => b.count - a.count
    );

    return NextResponse.json({
      success: true,
      count: events.length,
      sports,
      events,
      meta: {
        source: 'stake.ac',
        lastUpdated: rawData.lastUpdated,
        isStale,
        dataAgeMinutes: Math.round(dataAge / 60000),
      },
    });
  } catch (error) {
    console.error('Error reading Stake data:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to read Stake data', events: [], sports: [] },
      { status: 500 }
    );
  }
}
