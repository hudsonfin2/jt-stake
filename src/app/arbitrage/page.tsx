'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

interface Outcome {
  name: string;
  odds: number;
  source: 'jetton' | 'stake';
  link?: string;
}

interface Opportunity {
  homeTeam: string;
  awayTeam: string;
  sport: string;
  scheduled: number;
  marketType: string;
  outcome1: Outcome;
  outcome2: Outcome;
  spread: number;
  impliedProbability: number;
  profit: number;
  isArbitrage: boolean;
}

interface MatchedEvent {
  homeTeam: string;
  awayTeam: string;
  sport: string;
  scheduled: number;
  confidence: number;
  jettonLink?: string;
  stakeLink?: string;
}

interface SportFilter {
  slug: string;
  name: string;
  count: number;
}

interface ArbitrageResponse {
  success: boolean;
  summary: {
    jettonEvents: number;
    stakeEvents: number;
    matchedEvents: number;
    opportunities: number;
    arbitrageCount: number;
  };
  sports: SportFilter[];
  matchedEvents: MatchedEvent[];
  opportunities: Opportunity[];
  meta: {
    stakeData: {
      lastUpdated: string;
      dataAgeMinutes: number;
    };
    maxSpread: number;
  };
}

const SPORT_ICONS: { [key: string]: string } = {
  soccer: '⚽',
  basketball: '🏀',
  tennis: '🎾',
  'ice-hockey': '🏒',
  baseball: '⚾',
  handball: '🤾',
  volleyball: '🏐',
  'table-tennis': '🏓',
  'american-football': '🏈',
  esports: '🎮',
  default: '🏆',
};

function formatTime(timestamp: number): string {
  const date = new Date(timestamp * 1000);
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ProfitBadge({ profit, isArbitrage }: { profit: number; isArbitrage: boolean }) {
  if (isArbitrage) {
    // Гарантированный профит - зеленый
    return (
      <div className="flex flex-col items-center gap-0.5">
        <span className="px-2 py-1 text-xs font-bold rounded border bg-green-600 text-white border-green-500 animate-pulse">
          +{profit.toFixed(2)}%
        </span>
        <span className="text-[10px] text-green-400 font-medium">ВИЛКА!</span>
      </div>
    );
  }

  // Убыток - показываем насколько близко к вилке
  const loss = -profit;
  const bgColor =
    loss <= 1
      ? 'bg-yellow-900/70 text-yellow-300 border-yellow-700'
      : loss <= 3
      ? 'bg-orange-900/70 text-orange-300 border-orange-700'
      : 'bg-red-900/70 text-red-300 border-red-700';

  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className={`px-2 py-1 text-xs font-bold rounded border ${bgColor}`}>
        {profit.toFixed(2)}%
      </span>
      <span className="text-[10px] text-gray-500">убыток</span>
    </div>
  );
}

// Функция расчета оптимального распределения ставок
function calculateBetDistribution(
  totalStake: number,
  odds1: number,
  odds2: number
): {
  stake1: number;
  stake2: number;
  return1: number;
  return2: number;
  profit: number;
  profitPercent: number;
} {
  // Оптимальное распределение для минимизации убытка / максимизации профита
  // stake1 / stake2 = odds2 / odds1 (чтобы выигрыш был одинаковым)
  const prob1 = 1 / odds1;
  const prob2 = 1 / odds2;
  const totalProb = prob1 + prob2;

  // Распределяем пропорционально обратным коэффициентам
  const stake1 = totalStake * (prob1 / totalProb);
  const stake2 = totalStake * (prob2 / totalProb);

  // Возврат при каждом исходе (одинаковый при правильном распределении)
  const return1 = stake1 * odds1;
  const return2 = stake2 * odds2;

  // Профит = возврат - общая ставка
  const profit = return1 - totalStake; // return1 === return2
  const profitPercent = (profit / totalStake) * 100;

  return {
    stake1: Math.round(stake1 * 100) / 100,
    stake2: Math.round(stake2 * 100) / 100,
    return1: Math.round(return1 * 100) / 100,
    return2: Math.round(return2 * 100) / 100,
    profit: Math.round(profit * 100) / 100,
    profitPercent: Math.round(profitPercent * 100) / 100,
  };
}

function OpportunityRow({ opportunity }: { opportunity: Opportunity }) {
  const [showCalc, setShowCalc] = useState(false);
  const [stake, setStake] = useState<string>('100');

  const stakeNum = parseFloat(stake) || 0;
  const distribution = calculateBetDistribution(
    stakeNum,
    opportunity.outcome1.odds,
    opportunity.outcome2.odds
  );

  return (
    <>
      <tr
        className="border-b border-gray-800 hover:bg-gray-900/50 transition-colors cursor-pointer"
        onClick={() => setShowCalc(!showCalc)}
      >
        <td className="py-3 px-4">
          <span className="text-gray-500 text-sm">{formatTime(opportunity.scheduled)}</span>
        </td>
        <td className="py-3 px-4">
          <div className="flex items-center gap-2">
            <span className="text-lg">
              {SPORT_ICONS[opportunity.sport.toLowerCase()] || SPORT_ICONS.default}
            </span>
            <span className="text-gray-400 text-sm">{opportunity.sport}</span>
          </div>
        </td>
        <td className="py-3 px-4">
          <div className="font-medium">
            <div className="text-white">{opportunity.homeTeam}</div>
            <div className="text-gray-400">{opportunity.awayTeam}</div>
          </div>
        </td>
        <td className="py-3 px-4">
          <span className="text-gray-400 text-sm">{opportunity.marketType}</span>
        </td>
        <td className="py-3 px-4">
          <div className="space-y-1">
            <a
              href={opportunity.outcome1.link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2 hover:bg-gray-800 rounded px-2 py-1 transition-colors"
            >
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded ${
                  opportunity.outcome1.source === 'stake'
                    ? 'bg-purple-900/50 text-purple-300'
                    : 'bg-blue-900/50 text-blue-300'
                }`}
              >
                {opportunity.outcome1.source === 'stake' ? 'S' : 'JT'}
              </span>
              <span className="text-gray-300 text-sm">{opportunity.outcome1.name}</span>
              <span className="text-green-400 font-mono font-bold">
                {opportunity.outcome1.odds.toFixed(2)}
              </span>
            </a>
            <a
              href={opportunity.outcome2.link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2 hover:bg-gray-800 rounded px-2 py-1 transition-colors"
            >
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded ${
                  opportunity.outcome2.source === 'stake'
                    ? 'bg-purple-900/50 text-purple-300'
                    : 'bg-blue-900/50 text-blue-300'
                }`}
              >
                {opportunity.outcome2.source === 'stake' ? 'S' : 'JT'}
              </span>
              <span className="text-gray-300 text-sm">{opportunity.outcome2.name}</span>
              <span className="text-green-400 font-mono font-bold">
                {opportunity.outcome2.odds.toFixed(2)}
              </span>
            </a>
          </div>
        </td>
        <td className="py-3 px-4">
          <ProfitBadge profit={opportunity.profit} isArbitrage={opportunity.isArbitrage} />
        </td>
        <td className="py-3 px-4 text-center">
          <div className="flex items-center justify-center gap-2">
            <span className="text-gray-400 text-sm">{opportunity.impliedProbability.toFixed(1)}%</span>
            <span className="text-gray-600 text-xs">{showCalc ? '▲' : '▼'}</span>
          </div>
        </td>
      </tr>
      {/* Калькулятор */}
      {showCalc && (
        <tr className="bg-gray-900/80 border-b border-gray-700">
          <td colSpan={7} className="py-4 px-6">
            <div className="flex flex-wrap items-start gap-6">
              {/* Ввод суммы */}
              <div className="flex flex-col gap-2">
                <label className="text-xs text-gray-500 uppercase">Общая сумма</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={stake}
                    onChange={(e) => setStake(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-32 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white font-mono text-lg focus:outline-none focus:border-blue-500"
                    placeholder="100"
                    min="0"
                    step="10"
                  />
                  <span className="text-gray-500">$</span>
                </div>
              </div>

              {/* Распределение ставок */}
              <div className="flex gap-4">
                {/* Ставка 1 */}
                <div className="flex flex-col gap-1 p-3 bg-gray-800/50 rounded-lg border border-gray-700">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded ${
                        opportunity.outcome1.source === 'stake'
                          ? 'bg-purple-900/50 text-purple-300'
                          : 'bg-blue-900/50 text-blue-300'
                      }`}
                    >
                      {opportunity.outcome1.source === 'stake' ? 'Stake' : 'JetTon'}
                    </span>
                    <span className="text-gray-400 text-sm">{opportunity.outcome1.name}</span>
                  </div>
                  <div className="text-2xl font-bold text-white font-mono">
                    ${distribution.stake1.toFixed(2)}
                  </div>
                  <div className="text-xs text-gray-500">
                    @ {opportunity.outcome1.odds.toFixed(2)} → ${distribution.return1.toFixed(2)}
                  </div>
                </div>

                {/* Ставка 2 */}
                <div className="flex flex-col gap-1 p-3 bg-gray-800/50 rounded-lg border border-gray-700">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded ${
                        opportunity.outcome2.source === 'stake'
                          ? 'bg-purple-900/50 text-purple-300'
                          : 'bg-blue-900/50 text-blue-300'
                      }`}
                    >
                      {opportunity.outcome2.source === 'stake' ? 'Stake' : 'JetTon'}
                    </span>
                    <span className="text-gray-400 text-sm">{opportunity.outcome2.name}</span>
                  </div>
                  <div className="text-2xl font-bold text-white font-mono">
                    ${distribution.stake2.toFixed(2)}
                  </div>
                  <div className="text-xs text-gray-500">
                    @ {opportunity.outcome2.odds.toFixed(2)} → ${distribution.return2.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Итог */}
              <div className="flex flex-col gap-1 p-3 rounded-lg border ml-auto"
                style={{
                  backgroundColor: distribution.profit >= 0 ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                  borderColor: distribution.profit >= 0 ? 'rgba(34, 197, 94, 0.5)' : 'rgba(239, 68, 68, 0.5)',
                }}
              >
                <span className="text-xs text-gray-500 uppercase">Гарантированный результат</span>
                <div className={`text-3xl font-bold font-mono ${distribution.profit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {distribution.profit >= 0 ? '+' : ''}{distribution.profit.toFixed(2)}$
                </div>
                <div className={`text-sm ${distribution.profit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  ({distribution.profitPercent >= 0 ? '+' : ''}{distribution.profitPercent.toFixed(2)}%)
                </div>
              </div>
            </div>

            {/* Подсказка */}
            <div className="mt-3 text-xs text-gray-600">
              Распределение рассчитано для одинакового возврата при любом исходе.
              {opportunity.isArbitrage
                ? ' Это гарантированный профит (вилка)!'
                : ` Убыток ${(-distribution.profitPercent).toFixed(2)}% при любом исходе.`
              }
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function MatchedEventRow({ event }: { event: MatchedEvent }) {
  return (
    <tr className="border-b border-gray-800 hover:bg-gray-900/50 transition-colors">
      <td className="py-2 px-4">
        <span className="text-gray-500 text-sm">{formatTime(event.scheduled)}</span>
      </td>
      <td className="py-2 px-4">
        <span className="text-gray-400 text-sm">{event.sport}</span>
      </td>
      <td className="py-2 px-4">
        <div className="text-sm">
          <span className="text-white">{event.homeTeam}</span>
          <span className="text-gray-600 mx-2">vs</span>
          <span className="text-white">{event.awayTeam}</span>
        </div>
      </td>
      <td className="py-2 px-4">
        <span
          className={`text-xs px-2 py-0.5 rounded ${
            event.confidence >= 0.9
              ? 'bg-green-900/50 text-green-400'
              : event.confidence >= 0.7
              ? 'bg-yellow-900/50 text-yellow-400'
              : 'bg-red-900/50 text-red-400'
          }`}
        >
          {(event.confidence * 100).toFixed(0)}%
        </span>
      </td>
      <td className="py-2 px-4">
        <div className="flex gap-2">
          {event.jettonLink && (
            <a
              href={event.jettonLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:text-blue-300 text-xs"
            >
              JetTon
            </a>
          )}
          {event.stakeLink && (
            <a
              href={event.stakeLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-purple-400 hover:text-purple-300 text-xs"
            >
              Stake
            </a>
          )}
        </div>
      </td>
    </tr>
  );
}

export default function ArbitragePage() {
  const [data, setData] = useState<ArbitrageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSport, setSelectedSport] = useState<string | null>(null);
  const [maxSpread, setMaxSpread] = useState<number>(5);
  const [showMatched, setShowMatched] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedSport) params.set('sport', selectedSport);
      params.set('maxSpread', maxSpread.toString());

      const response = await fetch(`/api/arbitrage?${params}`);
      const result: ArbitrageResponse = await response.json();

      if (result.success) {
        setData(result);
        setError(null);
        setLastUpdate(new Date());
      } else {
        setError('Failed to fetch arbitrage data');
      }
    } catch (err) {
      setError('Connection error');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [selectedSport, maxSpread]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 60000); // Refresh every minute
    return () => clearInterval(interval);
  }, [fetchData]);

  const filteredOpportunities = selectedSport
    ? data?.opportunities.filter((o) => o.sport.toLowerCase() === selectedSport)
    : data?.opportunities;

  return (
    <main className="min-h-screen bg-[#0a0a0a]">
      {/* Header */}
      <header className="bg-[#111] border-b border-gray-800 sticky top-0 z-50">
        <div className="max-w-[1800px] mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/" className="text-gray-400 hover:text-white transition-colors">
                &larr; Back
              </Link>
              <h1 className="text-xl font-bold text-white">Сканер Вилок JT/Stake</h1>
              {data && data.summary.arbitrageCount > 0 && (
                <span className="px-2 py-1 bg-green-600 text-white text-sm font-bold rounded animate-pulse">
                  {data.summary.arbitrageCount} ВИЛОК!
                </span>
              )}
              {data && data.summary.opportunities > 0 && (
                <span className="px-2 py-1 bg-gray-700 text-gray-300 text-sm font-medium rounded">
                  {data.summary.opportunities} возможностей
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-gray-400 text-sm">Макс. убыток:</label>
                <select
                  value={maxSpread}
                  onChange={(e) => setMaxSpread(Number(e.target.value))}
                  className="bg-gray-800 text-white border border-gray-700 rounded px-2 py-1 text-sm"
                >
                  <option value={1}>1%</option>
                  <option value={2}>2%</option>
                  <option value={3}>3%</option>
                  <option value={5}>5%</option>
                  <option value={10}>10%</option>
                </select>
              </div>
              <button
                onClick={() => setShowMatched(!showMatched)}
                className={`px-3 py-1 rounded text-sm ${
                  showMatched ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                {showMatched ? 'Hide' : 'Show'} Matched Events
              </button>
              <button
                onClick={fetchData}
                disabled={loading}
                className="px-4 py-1 bg-gray-800 hover:bg-gray-700 rounded text-sm text-white disabled:opacity-50"
              >
                {loading ? 'Loading...' : 'Refresh'}
              </button>
              {lastUpdate && (
                <span className="text-xs text-gray-500">Updated: {lastUpdate.toLocaleTimeString()}</span>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-[1800px] mx-auto px-4 py-6">
        {/* Summary Cards */}
        {data && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
            <div className="bg-[#111] border border-gray-800 rounded-lg p-4">
              <div className="text-2xl font-bold text-blue-400">{data.summary.jettonEvents}</div>
              <div className="text-xs text-gray-500">JetTon Events</div>
            </div>
            <div className="bg-[#111] border border-gray-800 rounded-lg p-4">
              <div className="text-2xl font-bold text-purple-400">{data.summary.stakeEvents}</div>
              <div className="text-xs text-gray-500">Stake Events</div>
            </div>
            <div className="bg-[#111] border border-gray-800 rounded-lg p-4">
              <div className="text-2xl font-bold text-yellow-400">{data.summary.matchedEvents}</div>
              <div className="text-xs text-gray-500">Matched Events</div>
            </div>
            <div className="bg-[#111] border border-gray-800 rounded-lg p-4">
              <div className="text-2xl font-bold text-white">{data.summary.opportunities}</div>
              <div className="text-xs text-gray-500">Opportunities</div>
            </div>
            <div className="bg-[#111] border border-green-800 rounded-lg p-4">
              <div className="text-2xl font-bold text-green-400">{data.summary.arbitrageCount}</div>
              <div className="text-xs text-gray-500">Arbitrage</div>
            </div>
          </div>
        )}

        {/* Sports Filter */}
        {data && data.sports.length > 0 && (
          <div className="mb-6 flex gap-2 flex-wrap">
            <button
              onClick={() => setSelectedSport(null)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                !selectedSport ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
              }`}
            >
              All Sports ({data.opportunities.length})
            </button>
            {data.sports.map((sport) => (
              <button
                key={sport.slug}
                onClick={() => setSelectedSport(sport.slug)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                  selectedSport === sport.slug
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                <span>{SPORT_ICONS[sport.slug] || SPORT_ICONS.default}</span>
                {sport.name} ({sport.count})
              </button>
            ))}
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="bg-red-900/50 border border-red-700 rounded-lg p-4 mb-6">
            <p className="text-red-400">{error}</p>
            <button
              onClick={fetchData}
              className="mt-2 px-4 py-1 bg-red-700 hover:bg-red-600 rounded text-white text-sm"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && !data && (
          <div className="text-center py-20">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
            <p className="mt-4 text-gray-500">Analyzing events from both bookmakers...</p>
          </div>
        )}

        {/* Matched Events Table (Collapsed) */}
        {showMatched && data && data.matchedEvents.length > 0 && (
          <div className="bg-[#111] rounded-lg border border-gray-800 overflow-hidden mb-6">
            <div className="px-4 py-3 border-b border-gray-800 bg-gray-900/50">
              <h2 className="text-sm font-medium text-gray-400">
                Matched Events ({data.matchedEvents.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-900/30 border-b border-gray-800">
                    <th className="py-2 px-4 text-left text-xs font-medium text-gray-500">Time</th>
                    <th className="py-2 px-4 text-left text-xs font-medium text-gray-500">Sport</th>
                    <th className="py-2 px-4 text-left text-xs font-medium text-gray-500">Match</th>
                    <th className="py-2 px-4 text-left text-xs font-medium text-gray-500">Confidence</th>
                    <th className="py-2 px-4 text-left text-xs font-medium text-gray-500">Links</th>
                  </tr>
                </thead>
                <tbody>
                  {data.matchedEvents.slice(0, 50).map((event, i) => (
                    <MatchedEventRow key={i} event={event} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Opportunities Table */}
        {filteredOpportunities && filteredOpportunities.length > 0 && (
          <div className="bg-[#111] rounded-lg border border-gray-800 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-800 bg-gray-900/50">
              <h2 className="text-sm font-medium text-gray-400">
                Вилки (противоположные исходы между БК)
              </h2>
              <p className="text-xs text-gray-600 mt-1">
                П1 в JetTon + П2 в Stake = гарантированный профит если сумма % &lt; 100%
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-900/50 border-b border-gray-800">
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">
                      Time
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">
                      Sport
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">
                      Match
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">
                      Market
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">
                      Outcomes / Odds
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">
                      Профит
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">
                      Сумма %
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOpportunities.map((opportunity, i) => (
                    <OpportunityRow key={i} opportunity={opportunity} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && data && filteredOpportunities?.length === 0 && (
          <div className="text-center py-20">
            <p className="text-gray-500">No opportunities found with spread &le; {maxSpread}%</p>
            <p className="text-gray-600 text-sm mt-2">Try increasing the max spread filter</p>
          </div>
        )}

        {/* Info */}
        {data && (
          <div className="mt-6 text-center text-sm text-gray-600">
            <p>
              Stake data updated: {data.meta.stakeData.lastUpdated || 'N/A'}
              {data.meta.stakeData.dataAgeMinutes > 30 && (
                <span className="text-yellow-500 ml-2">
                  (Data is {data.meta.stakeData.dataAgeMinutes}m old - run{' '}
                  <code className="bg-gray-800 px-1 rounded">npm run stake:scrape</code> to refresh)
                </span>
              )}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
