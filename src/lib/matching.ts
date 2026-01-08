/**
 * Team name normalization and event matching utilities
 * Used for finding the same matches across different bookmakers
 */

/**
 * Aggressively normalize a team name for comparison
 * Removes all suffixes, prefixes, country codes, and normalizes Arabic names
 */
export function normalizeTeamName(name: string): string {
  let normalized = name
    .toLowerCase()
    .trim()
    // Remove player names in parentheses for esports like "Toulouse FC (Lucas)"
    .replace(/\s*\([^)]+\)\s*/g, ' ')
    // Remove common suffixes at end
    .replace(/\s+(fc|sc|cf|afc|sfc|ssc|bc|ac|ss|as|vfl|vfb|rb|sv|tsg|fk|sk|nk|bk|if|aik|cfc|utd|united|city|town|wanderers|rovers|athletic|sporting|racing|real|dynamo|lokomotiv|spartak|cska|zenit|shakhtar|olimpik|olimpia|club|de futbol|calcio|1\.?\s*fc|women|w)\.?\s*$/gi, '')
    // Remove common prefixes at start
    .replace(/^(fc|sc|cf|afc|sfc|bc|ac|ss|as|vfl|vfb|rb|sv|tsg|fk|sk|nk|bk|if|aik|cd|ud|sd|rcd|ca|ce|rc|us|uc|asd|afc|ssd|usd|ks|gks|mks|oks|rks|wks|zks|lks|ts|tus|tsv|usv|spvgg|sg|djk|bsc|bsv|bfc|1\.)\.?\s+/gi, '')
    // Normalize Arabic team names: Al-X, Al X, AL X -> alx
    .replace(/\bal[\s\-]*/gi, 'al')
    // Remove special characters and hyphens
    .replace(/['".,\-_:;!?]/g, ' ')
    // Normalize whitespace
    .replace(/\s+/g, ' ')
    .trim();

  // Apply known aliases
  const canonical = TEAM_ALIASES_MAP.get(normalized);
  if (canonical) {
    return canonical;
  }

  // Try without spaces for short names
  const noSpaces = normalized.replace(/\s/g, '');
  const canonicalNoSpaces = TEAM_ALIASES_MAP.get(noSpaces);
  if (canonicalNoSpaces) {
    return canonicalNoSpaces;
  }

  return normalized;
}

// Common team name variations and aliases
const TEAM_ALIASES: { [key: string]: string[] } = {
  // Arabic teams (Saudi, UAE, etc.)
  'alhilal': ['al hilal', 'al hilal sfc', 'al hilal ksa', 'hilal'],
  'alnassr': ['al nassr', 'al nassr fc', 'nassr'],
  'alahli': ['al ahli', 'al ahli fc', 'al ahli saudi', 'al ahli saudi fc', 'ahli'],
  'alittihad': ['al ittihad', 'al ittihad fc', 'ittihad'],
  'alshabab': ['al shabab', 'al shabab fc', 'al shabab ksa', 'al shabbab', 'shabab'],
  'alettifaq': ['al ettifaq', 'al ettifaq fc', 'ettifaq'],
  'alfateh': ['al fateh', 'al fateh fc', 'fateh'],
  'alhazm': ['al hazm', 'al hazem', 'al hazem fc', 'hazm', 'hazem'],
  'altaawoun': ['al taawoun', 'al taawoun fc', 'taawoun'],
  'alqadisiyah': ['al qadisiyah', 'al qadisiya', 'qadisiyah'],
  'alkhaleej': ['al khaleej', 'al khaleej fc', 'al khaleej saihat', 'khaleej'],
  'alain': ['al ain', 'al ain fc', 'ain'],
  'alwasl': ['al wasl', 'al wasl fc', 'wasl'],
  'alnajma': ['al najma', 'al najma fc', 'najma'],
  'alriyadh': ['al riyadh', 'al riyadh fc', 'riyadh'],
  'alfayha': ['al fayha', 'al fayha fc', 'fayha'],
  'alakhdood': ['al akhdood', 'al akhdoud', 'akhdood'],
  'alkhlood': ['al khlood', 'al khulood', 'khlood'],
  'aldamac': ['damac', 'damac fc'],

  // English Premier League
  'manchester united': ['man utd', 'man united', 'manchester utd', 'mufc', 'man u'],
  'manchester city': ['man city', 'mcfc', 'man c'],
  'tottenham': ['tottenham hotspur', 'spurs', 'thfc', 'tottenham hotspurs'],
  'arsenal': ['arsenal fc', 'afc arsenal', 'gunners'],
  'chelsea': ['chelsea fc', 'cfc chelsea', 'blues'],
  'liverpool': ['liverpool fc', 'lfc', 'reds'],
  'newcastle': ['newcastle united', 'nufc', 'newcastle utd'],
  'west ham': ['west ham united', 'whu', 'whfc', 'west ham utd'],
  'aston villa': ['villa', 'avfc'],
  'brighton': ['brighton & hove albion', 'brighton hove albion', 'bha', 'brighton hove'],
  'wolverhampton': ['wolves', 'wolverhampton wanderers', 'wolverhampton w'],
  'nottingham forest': ['notts forest', 'nffc', 'nottm forest'],
  'crystal palace': ['cpfc', 'palace'],
  'bournemouth': ['afc bournemouth', 'bou'],
  'brentford': ['brentford fc'],
  'fulham': ['fulham fc'],
  'everton': ['everton fc', 'efc', 'toffees'],

  // La Liga
  'real madrid': ['r madrid', 'real madrid cf', 'rmadrid', 'madrid'],
  'barcelona': ['fc barcelona', 'barca', 'fcb', 'fcbarcelona'],
  'atletico madrid': ['atl madrid', 'atletico', 'atleti', 'atm', 'atletico de madrid'],
  'real sociedad': ['r sociedad', 'la real', 'sociedad'],
  'athletic bilbao': ['athletic club', 'ath bilbao', 'bilbao'],
  'real betis': ['betis', 'r betis', 'real betis seville', 'betis seville'],
  'villarreal': ['villarreal cf', 'yellow submarine'],
  'sevilla': ['sevilla fc', 'sfc sevilla'],
  'valencia': ['valencia cf'],
  'getafe': ['getafe cf'],
  'rayo vallecano': ['vallecano', 'rayo'],

  // Serie A
  'inter milan': ['inter', 'internazionale', 'inter milano', 'fc inter', 'inter m'],
  'ac milan': ['milan', 'ac milano', 'acm'],
  'juventus': ['juve', 'juventus fc', 'jfc'],
  'napoli': ['ssc napoli', 'napoli fc'],
  'as roma': ['roma', 'roma fc', 'asroma'],
  'lazio': ['ss lazio', 'lazio roma'],
  'atalanta': ['atalanta bc', 'atalanta bergamo'],
  'fiorentina': ['acf fiorentina', 'ac fiorentina', 'viola'],
  'torino': ['torino fc'],
  'genoa': ['genoa cfc', 'genova'],
  'udinese': ['udinese calcio'],
  'cagliari': ['cagliari calcio'],
  'cremonese': ['us cremonese'],

  // Bundesliga
  'bayern munich': ['bayern', 'fc bayern', 'bayern munchen', 'fc bayern munchen', 'bayern m'],
  'borussia dortmund': ['dortmund', 'bvb', 'bor dortmund'],
  'rb leipzig': ['leipzig', 'rasenballsport leipzig'],
  'bayer leverkusen': ['leverkusen', 'b leverkusen', 'b04'],
  'borussia monchengladbach': ['monchengladbach', 'gladbach', 'bmg', 'bor monchengladbach'],
  'eintracht frankfurt': ['frankfurt', 'sge', 'eintr frankfurt'],
  'vfb stuttgart': ['stuttgart'],
  'wolfsburg': ['vfl wolfsburg'],

  // Ligue 1
  'paris saint germain': ['psg', 'paris sg', 'paris saint-germain', 'paris', 'paris saintgermain'],
  'olympique marseille': ['marseille', 'om', 'marseilles'],
  'olympique lyon': ['lyon', 'ol', 'olympique lyonnais'],
  'monaco': ['as monaco', 'asm'],
  'lille': ['losc lille', 'losc'],

  // Turkish
  'galatasaray': ['gala', 'galatasaray sk'],
  'fenerbahce': ['fener', 'fenerbahce sk'],
  'besiktas': ['bjk', 'besiktas jk'],

  // Portuguese
  'porto': ['fc porto'],
  'benfica': ['sl benfica', 'sport lisboa'],
  'sporting': ['sporting cp', 'sporting lisbon'],

  // Dutch
  'ajax': ['afc ajax', 'ajax amsterdam'],
  'psv': ['psv eindhoven'],
  'feyenoord': ['feyenoord rotterdam'],
  'az alkmaar': ['az', 'alkmaar'],

  // Australian
  'melbourne victory': ['melbourne victory fc', 'mvfc'],
  'sydney fc': ['sydney'],
  'brisbane roar': ['brisbane roar fc'],
  'perth glory': ['perth glory fc'],
  'macarthur': ['macarthur fc'],
  'western sydney': ['western sydney wanderers', 'western sydney wanderers fc', 'wsw'],
  'central coast': ['central coast mariners', 'central coast mariners fc', 'ccm'],
  'auckland': ['auckland fc'],

  // NBA
  'los angeles lakers': ['la lakers', 'lakers', 'lalakers'],
  'los angeles clippers': ['la clippers', 'clippers', 'laclippers'],
  'golden state warriors': ['warriors', 'gs warriors', 'gsw'],
  'boston celtics': ['celtics'],
  'brooklyn nets': ['nets'],
  'new york knicks': ['knicks', 'ny knicks'],
  'chicago bulls': ['bulls'],
  'miami heat': ['heat'],
  'philadelphia 76ers': ['76ers', 'sixers', 'phila 76ers'],
  'denver nuggets': ['nuggets'],
  'phoenix suns': ['suns'],
  'milwaukee bucks': ['bucks'],
  'dallas mavericks': ['mavericks', 'mavs'],
  'san antonio spurs': ['spurs'],

  // International
  'cameroon': ['cameroun'],
  'morocco': ['maroc', 'marokko'],
  'senegal': ['senegalese'],
  'nigeria': ['super eagles'],
  'algeria': ['algerie'],
  'mali': ['malian'],
  'kyrgyzstan': ['kyrgyz'],
  'vietnam': ['viet nam'],
};

// Build reverse lookup map
const TEAM_ALIASES_MAP: Map<string, string> = new Map();
for (const [canonical, aliases] of Object.entries(TEAM_ALIASES)) {
  TEAM_ALIASES_MAP.set(canonical, canonical);
  TEAM_ALIASES_MAP.set(canonical.replace(/\s/g, ''), canonical);
  for (const alias of aliases) {
    TEAM_ALIASES_MAP.set(alias, canonical);
    TEAM_ALIASES_MAP.set(alias.replace(/\s/g, ''), canonical);
  }
}

/**
 * Calculate similarity between two strings using Levenshtein distance
 */
export function stringSimilarity(str1: string, str2: string): number {
  const s1 = str1.toLowerCase();
  const s2 = str2.toLowerCase();

  if (s1 === s2) return 1;
  if (s1.length === 0 || s2.length === 0) return 0;

  // Check if one contains the other
  if (s1.includes(s2) || s2.includes(s1)) {
    return 0.9;
  }

  const matrix: number[][] = [];

  for (let i = 0; i <= s1.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= s2.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= s1.length; i++) {
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  const maxLen = Math.max(s1.length, s2.length);
  return 1 - matrix[s1.length][s2.length] / maxLen;
}

/**
 * Check if two team names likely refer to the same team
 */
export function teamsMatch(team1: string, team2: string, threshold = 0.75): boolean {
  const norm1 = normalizeTeamName(team1);
  const norm2 = normalizeTeamName(team2);

  // Exact match after normalization
  if (norm1 === norm2) return true;

  // Check similarity
  const similarity = stringSimilarity(norm1, norm2);
  if (similarity >= threshold) return true;

  // Check word overlap
  const words1 = norm1.split(' ').filter(w => w.length > 2);
  const words2 = norm2.split(' ').filter(w => w.length > 2);
  const words2Set = new Set(words2);

  if (words1.length > 0 && words2.length > 0) {
    const intersection = words1.filter(w => words2Set.has(w));
    const overlap = intersection.length / Math.min(words1.length, words2.length);
    if (overlap >= 0.5) return true;
  }

  return false;
}

export interface EventData {
  id: string;
  homeTeam: string;
  awayTeam: string;
  sport: string;
  sportSlug: string;
  tournament: string;
  scheduled: number;
  markets: {
    name: string;
    outcomes: { name: string; odds: string | number }[];
  }[];
  link?: string;
  source: 'jetton' | 'stake';
}

export interface MatchedEvent {
  jetton: EventData | null;
  stake: EventData | null;
  homeTeam: string;
  awayTeam: string;
  sport: string;
  scheduled: number;
  matchConfidence: number;
}

// Sport slug mapping between bookmakers
const SPORT_MAPPING: { [key: string]: string[] } = {
  'soccer': ['soccer', 'football'],
  'basketball': ['basketball', 'nba', 'euroleague'],
  'tennis': ['tennis', 'atp', 'wta'],
  'ice-hockey': ['ice-hockey', 'hockey', 'nhl'],
  'american-football': ['american-football', 'nfl'],
  'baseball': ['baseball', 'mlb'],
  'volleyball': ['volleyball'],
  'handball': ['handball'],
  'table-tennis': ['table-tennis', 'tabletennis', 'ping-pong'],
  'esports': ['esports', 'esoccer', 'ebasketball', 'dota-2', 'csgo', 'lol', 'cs2', 'counter-strike'],
  'mma': ['mma', 'ufc'],
  'boxing': ['boxing'],
};

// Build reverse mapping
const SPORT_TO_CANONICAL: Map<string, string> = new Map();
for (const [canonical, variants] of Object.entries(SPORT_MAPPING)) {
  for (const variant of variants) {
    SPORT_TO_CANONICAL.set(variant, canonical);
  }
  SPORT_TO_CANONICAL.set(canonical, canonical);
}

function normalizeSport(sportSlug: string): string {
  const slug = sportSlug.toLowerCase();
  return SPORT_TO_CANONICAL.get(slug) || slug;
}

/**
 * Find matching events between two bookmakers
 */
export function findMatchingEvents(
  jettonEvents: EventData[],
  stakeEvents: EventData[],
  timeWindowMs = 7200000 // 2 hours tolerance (increased)
): MatchedEvent[] {
  const matched: MatchedEvent[] = [];
  const usedStakeIds = new Set<string>();

  for (const jetton of jettonEvents) {
    let bestMatch: EventData | null = null;
    let bestConfidence = 0;

    for (const stake of stakeEvents) {
      // Skip already matched
      if (usedStakeIds.has(stake.id)) continue;

      // Check sport match (normalize sport names)
      const jettonSport = normalizeSport(jetton.sportSlug);
      const stakeSport = normalizeSport(stake.sportSlug);
      if (jettonSport !== stakeSport) continue;

      // Check time proximity
      // JetTon uses seconds, Stake uses milliseconds - normalize to ms
      const jettonTimeMs = jetton.scheduled < 10000000000 ? jetton.scheduled * 1000 : jetton.scheduled;
      const stakeTimeMs = stake.scheduled < 10000000000 ? stake.scheduled * 1000 : stake.scheduled;
      const timeDiff = Math.abs(jettonTimeMs - stakeTimeMs);
      if (timeDiff > timeWindowMs) continue;

      // Check team names
      const homeMatch = teamsMatch(jetton.homeTeam, stake.homeTeam);
      const awayMatch = teamsMatch(jetton.awayTeam, stake.awayTeam);

      // Also check reversed (some BKs flip home/away)
      const homeMatchReversed = teamsMatch(jetton.homeTeam, stake.awayTeam);
      const awayMatchReversed = teamsMatch(jetton.awayTeam, stake.homeTeam);

      let confidence = 0;

      if (homeMatch && awayMatch) {
        // Both teams match normally
        confidence = 0.5 +
          stringSimilarity(normalizeTeamName(jetton.homeTeam), normalizeTeamName(stake.homeTeam)) * 0.25 +
          stringSimilarity(normalizeTeamName(jetton.awayTeam), normalizeTeamName(stake.awayTeam)) * 0.25;
      } else if (homeMatchReversed && awayMatchReversed) {
        // Teams are swapped
        confidence = 0.4 +
          stringSimilarity(normalizeTeamName(jetton.homeTeam), normalizeTeamName(stake.awayTeam)) * 0.25 +
          stringSimilarity(normalizeTeamName(jetton.awayTeam), normalizeTeamName(stake.homeTeam)) * 0.25;
      }

      // Time proximity bonus
      if (timeDiff < 600000) { // Within 10 minutes
        confidence += 0.15;
      } else if (timeDiff < 1800000) { // Within 30 minutes
        confidence += 0.1;
      }

      if (confidence > bestConfidence && confidence >= 0.6) {
        bestConfidence = confidence;
        bestMatch = stake;
      }
    }

    if (bestMatch) {
      usedStakeIds.add(bestMatch.id);
      matched.push({
        jetton,
        stake: bestMatch,
        homeTeam: jetton.homeTeam,
        awayTeam: jetton.awayTeam,
        sport: jetton.sport,
        scheduled: jetton.scheduled,
        matchConfidence: bestConfidence,
      });
    }
  }

  return matched;
}

export interface ArbitrageOpportunity {
  match: MatchedEvent;
  marketType: string;
  outcome1: {
    name: string;
    odds: number;
    source: 'jetton' | 'stake';
    link?: string;
  };
  outcome2: {
    name: string;
    odds: number;
    source: 'jetton' | 'stake';
    link?: string;
  };
  spread: number; // Percentage spread (negative = arbitrage)
  impliedProbability: number; // Total implied probability (< 100% = arbitrage)
  profit: number; // Profit percentage if arbitrage
  isArbitrage: boolean;
}

/**
 * Calculate spread between two opposite outcomes
 * For 2-way markets: P1 vs P2, Over vs Under
 */
export function calculateSpread(odds1: number, odds2: number): {
  spread: number;
  impliedProbability: number;
  profit: number;
  isArbitrage: boolean;
} {
  const prob1 = 1 / odds1;
  const prob2 = 1 / odds2;
  const impliedProbability = (prob1 + prob2) * 100;
  const isArbitrage = impliedProbability < 100;
  const profit = isArbitrage ? (100 / impliedProbability - 1) * 100 : 0;
  const spread = impliedProbability - 100;

  return { spread, impliedProbability, profit, isArbitrage };
}

/**
 * Найти вилки (арбитраж) между БК
 * Ищем ПРОТИВОПОЛОЖНЫЕ исходы: П1 в одной БК vs П2 в другой БК
 * Только 2-way рынки (без ничьей): Winner, Total Over/Under, Handicap
 *
 * Формула: impliedProb = (1/odds1 + 1/odds2) * 100
 * Если < 100% - гарантированный профит
 * Если > 100% - убыток (но показываем если небольшой)
 */
export function findArbitrageOpportunities(
  matchedEvents: MatchedEvent[],
  maxLoss = 5 // Показывать вилки с убытком до 5%
): ArbitrageOpportunity[] {
  const opportunities: ArbitrageOpportunity[] = [];

  for (const match of matchedEvents) {
    if (!match.jetton || !match.stake) continue;

    // === 1. Winner market (только 2-way - теннис, баскетбол, киберспорт) ===
    const jettonWinner = match.jetton.markets.find(m =>
      ['winner', 'moneyline'].includes(m.name.toLowerCase())
    );
    const stakeWinner = match.stake.markets.find(m =>
      ['winner', 'moneyline'].includes(m.name.toLowerCase())
    );

    if (jettonWinner && stakeWinner) {
      // Проверяем что это 2-way market (только 2 исхода, без ничьей)
      const jHas2Outcomes = jettonWinner.outcomes.length === 2;
      const sHas2Outcomes = stakeWinner.outcomes.length === 2;

      if (jHas2Outcomes && sHas2Outcomes) {
        // JetTon outcomes
        const jOutcomes: { home?: number; away?: number } = {};
        for (const jOut of jettonWinner.outcomes) {
          const name = jOut.name.toLowerCase().trim();
          const odds = parseFloat(String(jOut.odds));
          if (name === 'home' || name === 'team 1' || name === '1') {
            jOutcomes.home = odds;
          } else if (name === 'away' || name === 'team 2' || name === '2') {
            jOutcomes.away = odds;
          }
        }

        // Stake outcomes
        const sOutcomes: { home?: number; away?: number } = {};
        for (const sOut of stakeWinner.outcomes) {
          const odds = parseFloat(String(sOut.odds));
          const normOutcome = normalizeTeamName(sOut.name);
          const normHome = normalizeTeamName(match.stake.homeTeam);
          const normAway = normalizeTeamName(match.stake.awayTeam);
          const homeSim = stringSimilarity(normOutcome, normHome);
          const awaySim = stringSimilarity(normOutcome, normAway);

          if (homeSim > awaySim && homeSim > 0.7) {
            sOutcomes.home = odds;
          } else if (awaySim > homeSim && awaySim > 0.7) {
            sOutcomes.away = odds;
          }
        }

        // Вилка 1: JetTon П1 vs Stake П2
        if (jOutcomes.home && sOutcomes.away) {
          const arb = calculateArbitrage(jOutcomes.home, sOutcomes.away);
          if (arb.loss <= maxLoss) {
            opportunities.push({
              match,
              marketType: 'Winner',
              outcome1: {
                name: `П1 (${match.homeTeam})`,
                odds: jOutcomes.home,
                source: 'jetton',
                link: match.jetton?.link,
              },
              outcome2: {
                name: `П2 (${match.awayTeam})`,
                odds: sOutcomes.away,
                source: 'stake',
                link: match.stake?.link,
              },
              spread: arb.margin,
              impliedProbability: arb.impliedProb,
              profit: arb.profit,
              isArbitrage: arb.isArbitrage,
            });
          }
        }

        // Вилка 2: JetTon П2 vs Stake П1
        if (jOutcomes.away && sOutcomes.home) {
          const arb = calculateArbitrage(jOutcomes.away, sOutcomes.home);
          if (arb.loss <= maxLoss) {
            opportunities.push({
              match,
              marketType: 'Winner',
              outcome1: {
                name: `П2 (${match.awayTeam})`,
                odds: jOutcomes.away,
                source: 'jetton',
                link: match.jetton?.link,
              },
              outcome2: {
                name: `П1 (${match.homeTeam})`,
                odds: sOutcomes.home,
                source: 'stake',
                link: match.stake?.link,
              },
              spread: arb.margin,
              impliedProbability: arb.impliedProb,
              profit: arb.profit,
              isArbitrage: arb.isArbitrage,
            });
          }
        }
      }
    }

    // === 2. Total Over/Under (2-way market) ===
    const jettonTotal = match.jetton.markets.find(m =>
      m.name.toLowerCase().includes('total')
    );
    const stakeTotal = match.stake.markets.find(m =>
      m.name.toLowerCase().includes('total')
    );

    if (jettonTotal && stakeTotal) {
      // Группируем по линии
      const jByLine: Map<string, { over?: number; under?: number }> = new Map();
      const sByLine: Map<string, { over?: number; under?: number }> = new Map();

      for (const jOut of jettonTotal.outcomes) {
        const line = extractTotalLine(jOut.name);
        if (!line) continue;
        if (!jByLine.has(line)) jByLine.set(line, {});
        const odds = parseFloat(String(jOut.odds));
        if (jOut.name.toLowerCase().includes('over')) {
          jByLine.get(line)!.over = odds;
        } else if (jOut.name.toLowerCase().includes('under')) {
          jByLine.get(line)!.under = odds;
        }
      }

      for (const sOut of stakeTotal.outcomes) {
        const line = extractTotalLine(sOut.name);
        if (!line) continue;
        if (!sByLine.has(line)) sByLine.set(line, {});
        const odds = parseFloat(String(sOut.odds));
        if (sOut.name.toLowerCase().includes('over')) {
          sByLine.get(line)!.over = odds;
        } else if (sOut.name.toLowerCase().includes('under')) {
          sByLine.get(line)!.under = odds;
        }
      }

      // Ищем вилки на тоталах с одинаковой линией
      for (const [line, jTotals] of Array.from(jByLine.entries())) {
        const sTotals = sByLine.get(line);
        if (!sTotals) continue;

        // Вилка: JetTon Over vs Stake Under
        if (jTotals.over && sTotals.under) {
          const arb = calculateArbitrage(jTotals.over, sTotals.under);
          if (arb.loss <= maxLoss) {
            opportunities.push({
              match,
              marketType: `Тотал ${line}`,
              outcome1: {
                name: `Больше ${line}`,
                odds: jTotals.over,
                source: 'jetton',
                link: match.jetton?.link,
              },
              outcome2: {
                name: `Меньше ${line}`,
                odds: sTotals.under,
                source: 'stake',
                link: match.stake?.link,
              },
              spread: arb.margin,
              impliedProbability: arb.impliedProb,
              profit: arb.profit,
              isArbitrage: arb.isArbitrage,
            });
          }
        }

        // Вилка: JetTon Under vs Stake Over
        if (jTotals.under && sTotals.over) {
          const arb = calculateArbitrage(jTotals.under, sTotals.over);
          if (arb.loss <= maxLoss) {
            opportunities.push({
              match,
              marketType: `Тотал ${line}`,
              outcome1: {
                name: `Меньше ${line}`,
                odds: jTotals.under,
                source: 'jetton',
                link: match.jetton?.link,
              },
              outcome2: {
                name: `Больше ${line}`,
                odds: sTotals.over,
                source: 'stake',
                link: match.stake?.link,
              },
              spread: arb.margin,
              impliedProbability: arb.impliedProb,
              profit: arb.profit,
              isArbitrage: arb.isArbitrage,
            });
          }
        }
      }
    }
  }

  // Сортировка: сначала профитные вилки (profit > 0), потом по убыванию профита
  opportunities.sort((a, b) => {
    // Арбитраж всегда выше
    if (a.isArbitrage && !b.isArbitrage) return -1;
    if (!a.isArbitrage && b.isArbitrage) return 1;
    // Потом по профиту (или минимальному убытку)
    return b.profit - a.profit;
  });

  return opportunities;
}

/**
 * Рассчитать арбитраж между двумя противоположными исходами
 */
function calculateArbitrage(odds1: number, odds2: number): {
  impliedProb: number;
  margin: number;
  profit: number;
  loss: number;
  isArbitrage: boolean;
} {
  const prob1 = 1 / odds1;
  const prob2 = 1 / odds2;
  const impliedProb = (prob1 + prob2) * 100;
  const margin = impliedProb - 100;
  const isArbitrage = impliedProb < 100;

  // Профит если арбитраж, иначе отрицательный (убыток)
  const profit = isArbitrage ? (100 / impliedProb - 1) * 100 : -margin;
  const loss = isArbitrage ? 0 : margin;

  return { impliedProb, margin, profit, loss, isArbitrage };
}

/**
 * Extract total line from outcome name (e.g., "Over 2.5" -> "2.5")
 */
function extractTotalLine(name: string): string | null {
  const match = name.match(/(\d+\.?\d*)/);
  return match ? match[1] : null;
}
