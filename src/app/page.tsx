'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

interface Outcome {
  name: string;
  odds: string;
  specifier?: string;
}

interface Market {
  name: string;
  outcomes: Outcome[];
}

interface Event {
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
  markets: Market[];
  source?: 'jetton' | 'stake';
  link?: string;
}

interface Sport {
  id: string;
  name: string;
  slug: string;
  count: number;
}

interface ApiResponse {
  success: boolean;
  count: number;
  sports: Sport[];
  events: Event[];
  error?: string;
  meta?: {
    source: string;
    lastUpdated?: string;
    isStale?: boolean;
    dataAgeMinutes?: number;
  };
}

type DataSource = 'jetton' | 'stake';

const SPORT_ICONS: { [key: string]: string } = {
  soccer: '\u26BD',
  basketball: '\uD83C\uDFC0',
  tennis: '\uD83C\uDFBE',
  'ice-hockey': '\uD83C\uDFD2',
  baseball: '\u26BE',
  handball: '\uD83E\uDD3E',
  volleyball: '\uD83C\uDFD0',
  'table-tennis': '\uD83C\uDFD3',
  'american-football': '\uD83C\uDFC8',
  mma: '\uD83E\uDD4A',
  boxing: '\uD83E\uDD4A',
  esoccer: '\uD83C\uDFAE',
  ebasketball: '\uD83C\uDFAE',
  dota2: '\uD83C\uDFAE',
  csgo: '\uD83C\uDFAE',
  lol: '\uD83C\uDFAE',
  default: '\uD83C\uDFC6',
};

function getSportIcon(slug: string): string {
  return SPORT_ICONS[slug] || SPORT_ICONS.default;
}

function OddsButton({ odds, name }: { odds: string; name: string }) {
  const oddsNum = parseFloat(odds);
  const bgColor =
    oddsNum >= 3.0
      ? 'bg-red-900/50 hover:bg-red-800/50'
      : oddsNum >= 2.0
      ? 'bg-yellow-900/50 hover:bg-yellow-800/50'
      : 'bg-green-900/50 hover:bg-green-800/50';

  return (
    <button
      className={`px-2 py-1 rounded text-xs font-mono ${bgColor} transition-colors border border-gray-700 hover:border-gray-500`}
      title={name}
    >
      <span className="text-gray-400 text-[10px] block">{name}</span>
      <span className="text-white font-bold">{odds}</span>
    </button>
  );
}

function EventRow({ event }: { event: Event }) {
  const mainMarket = event.markets[0];
  const otherMarkets = event.markets.slice(1);

  return (
    <tr className="border-b border-gray-800 hover:bg-gray-900/50 transition-colors">
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          {event.isLive && (
            <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded-full animate-pulse">
              LIVE
            </span>
          )}
          <span className="text-gray-500 text-sm">{event.scheduledFormatted}</span>
        </div>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          <span className="text-lg">{getSportIcon(event.sportSlug)}</span>
          <div>
            <div className="text-sm text-gray-400">{event.tournament}</div>
            <div className="text-sm text-gray-500">{event.category}</div>
          </div>
        </div>
      </td>
      <td className="py-3 px-4">
        <div className="font-medium">
          <div className="text-white">{event.homeTeam}</div>
          <div className="text-gray-400">{event.awayTeam}</div>
        </div>
      </td>
      <td className="py-3 px-4">
        {mainMarket && (
          <div>
            <div className="text-xs text-gray-500 mb-1">{mainMarket.name}</div>
            <div className="flex gap-1 flex-wrap">
              {mainMarket.outcomes.map((outcome, i) => (
                <OddsButton key={i} odds={outcome.odds} name={outcome.name} />
              ))}
            </div>
          </div>
        )}
      </td>
      <td className="py-3 px-4">
        <div className="flex gap-4">
          {otherMarkets.slice(0, 2).map((market, i) => (
            <div key={i}>
              <div className="text-xs text-gray-500 mb-1">{market.name}</div>
              <div className="flex gap-1 flex-wrap">
                {market.outcomes.slice(0, 2).map((outcome, j) => (
                  <OddsButton key={j} odds={outcome.odds} name={outcome.name} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          <a
            href={event.link || `https://jt-rocket.life/en/sportsbook/event/${event.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:text-blue-300 text-sm"
          >
            View &rarr;
          </a>
          {event.source && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded ${
              event.source === 'stake' ? 'bg-purple-900/50 text-purple-300' : 'bg-blue-900/50 text-blue-300'
            }`}>
              {event.source === 'stake' ? 'S' : 'JT'}
            </span>
          )}
        </div>
      </td>
    </tr>
  );
}

export default function Home() {
  const [events, setEvents] = useState<Event[]>([]);
  const [sports, setSports] = useState<Sport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSport, setSelectedSport] = useState<string | null>(null);
  const [eventType, setEventType] = useState<'all' | 'prematch' | 'live'>('all');
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [dataSource, setDataSource] = useState<DataSource>('jetton');
  const [meta, setMeta] = useState<ApiResponse['meta']>();

  const fetchEvents = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedSport) params.set('sport', selectedSport);
      params.set('type', eventType);

      const endpoint = dataSource === 'stake' ? '/api/stake' : '/api/events';
      const response = await fetch(`${endpoint}?${params}`);
      const data: ApiResponse = await response.json();

      if (data.success) {
        setEvents(data.events);
        setSports(data.sports);
        setMeta(data.meta);
        setError(null);
        setLastUpdate(new Date());
      } else {
        setError(data.error || 'Failed to fetch events');
      }
    } catch (err) {
      setError('Connection error');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [selectedSport, eventType, dataSource]);

  useEffect(() => {
    fetchEvents();
    const interval = setInterval(fetchEvents, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, [fetchEvents]);

  const filteredEvents = selectedSport
    ? events.filter((e) => e.sportSlug === selectedSport || e.sportId === selectedSport)
    : events;

  return (
    <main className="min-h-screen bg-[#0a0a0a]">
      {/* Header */}
      <header className="bg-[#111] border-b border-gray-800 sticky top-0 z-50">
        <div className="max-w-[1800px] mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-white">
                Sports Screener
              </h1>
              <Link
                href="/arbitrage"
                className="px-3 py-1 bg-green-600 hover:bg-green-500 text-white text-sm font-medium rounded transition-colors"
              >
                Arbitrage Scanner
              </Link>
              {/* Data Source Selector */}
              <div className="flex rounded-lg overflow-hidden border border-gray-700">
                <button
                  onClick={() => setDataSource('jetton')}
                  className={`px-3 py-1 text-sm font-medium transition-colors ${
                    dataSource === 'jetton'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                >
                  JetTon
                </button>
                <button
                  onClick={() => setDataSource('stake')}
                  className={`px-3 py-1 text-sm font-medium transition-colors ${
                    dataSource === 'stake'
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                >
                  Stake
                </button>
              </div>
              {meta?.isStale && (
                <span className="text-xs text-yellow-500 bg-yellow-900/30 px-2 py-0.5 rounded">
                  Data is {meta.dataAgeMinutes}m old
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              <div className="flex gap-2">
                <button
                  onClick={() => setEventType('all')}
                  className={`px-3 py-1 rounded text-sm ${
                    eventType === 'all'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setEventType('prematch')}
                  className={`px-3 py-1 rounded text-sm ${
                    eventType === 'prematch'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                >
                  Prematch
                </button>
                <button
                  onClick={() => setEventType('live')}
                  className={`px-3 py-1 rounded text-sm ${
                    eventType === 'live'
                      ? 'bg-red-600 text-white'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                >
                  Live
                </button>
              </div>
              <button
                onClick={fetchEvents}
                disabled={loading}
                className="px-4 py-1 bg-gray-800 hover:bg-gray-700 rounded text-sm text-white disabled:opacity-50"
              >
                {loading ? 'Loading...' : 'Refresh'}
              </button>
              {lastUpdate && (
                <span className="text-xs text-gray-500">
                  Updated: {lastUpdate.toLocaleTimeString()}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-[1800px] mx-auto px-4 py-6">
        {/* Sports Filter */}
        <div className="mb-6 flex gap-2 flex-wrap">
          <button
            onClick={() => setSelectedSport(null)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              !selectedSport
                ? 'bg-blue-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
          >
            All Sports ({events.length})
          </button>
          {sports.slice(0, 15).map((sport) => (
            <button
              key={sport.id}
              onClick={() => setSelectedSport(sport.slug)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                selectedSport === sport.slug
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
              }`}
            >
              <span>{getSportIcon(sport.slug)}</span>
              {sport.name} ({sport.count})
            </button>
          ))}
        </div>

        {/* Error State */}
        {error && (
          <div className="bg-red-900/50 border border-red-700 rounded-lg p-4 mb-6">
            <p className="text-red-400">{error}</p>
            <button
              onClick={fetchEvents}
              className="mt-2 px-4 py-1 bg-red-700 hover:bg-red-600 rounded text-white text-sm"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && events.length === 0 && (
          <div className="text-center py-20">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
            <p className="mt-4 text-gray-500">Loading events...</p>
          </div>
        )}

        {/* Events Table */}
        {filteredEvents.length > 0 && (
          <div className="bg-[#111] rounded-lg border border-gray-800 overflow-hidden">
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-900/50 border-b border-gray-800">
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Time
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Event
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Teams
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Main Market
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Other Markets
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Link
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.map((event) => (
                    <EventRow key={event.id} event={event} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && filteredEvents.length === 0 && !error && (
          <div className="text-center py-20">
            <p className="text-gray-500">No events found</p>
          </div>
        )}

        {/* Stats */}
        <div className="mt-6 text-center text-sm text-gray-600">
          Showing {filteredEvents.length} of {events.length} events
          {selectedSport && ` (filtered by ${selectedSport})`}
        </div>
      </div>
    </main>
  );
}
