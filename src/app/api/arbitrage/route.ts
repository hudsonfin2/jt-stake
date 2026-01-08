import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import {
  findMatchingEvents,
  findArbitrageOpportunities,
  EventData,
  ArbitrageOpportunity,
  MatchedEvent,
} from '@/lib/matching';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Fetch JetTon events from internal API
async function fetchJettonEvents(): Promise<EventData[]> {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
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

// Fetch Stake events from cached data
function fetchStakeEvents(): EventData[] {
  try {
    const dataPath = path.join(process.cwd(), 'data', 'stake-data.json');

    if (!fs.existsSync(dataPath)) {
      console.error('Stake data file not found');
      return [];
    }

    const rawData = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));

    return rawData.fixtures.map((f: any) => ({
      id: f.id,
      homeTeam: f.homeTeam,
      awayTeam: f.awayTeam,
      sport: f.sport,
      sportSlug: f.sportSlug,
      tournament: f.tournament,
      scheduled: f.startTimestamp,
      markets: f.odds
        ? [
            {
              name: f.odds.marketName,
              outcomes: f.odds.outcomes.map((o: any) => ({
                name: o.name,
                odds: o.odds,
              })),
            },
          ]
        : [],
      link: f.link || `https://stake.ac/sports/${f.sportSlug}/${f.slug}`,
      source: 'stake' as const,
    }));
  } catch (error) {
    console.error('Error reading Stake data:', error);
    return [];
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sportFilter = searchParams.get('sport');
    const maxSpread = parseFloat(searchParams.get('maxSpread') || '5');

    // Fetch events from both bookmakers
    const [jettonEvents, stakeEvents] = await Promise.all([
      fetchJettonEvents(),
      Promise.resolve(fetchStakeEvents()),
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

    // Get Stake data metadata
    let stakeDataMeta = { lastUpdated: '', dataAgeMinutes: 0 };
    try {
      const dataPath = path.join(process.cwd(), 'data', 'stake-data.json');
      if (fs.existsSync(dataPath)) {
        const rawData = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
        const dataAge = Date.now() - rawData.timestamp;
        stakeDataMeta = {
          lastUpdated: rawData.lastUpdated,
          dataAgeMinutes: Math.round(dataAge / 60000),
        };
      }
    } catch {}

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
