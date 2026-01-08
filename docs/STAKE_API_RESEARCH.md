# Stake.ac API Research

## Overview

This document describes the research done on Stake.ac sportsbook API for building a sports betting screener similar to the JetTon implementation.

## API Architecture

Stake.ac uses a **GraphQL API** with **WebSocket subscriptions** for real-time data updates.

### Endpoints

| Type | URL |
|------|-----|
| GraphQL HTTP | `https://stake.ac/_api/graphql` |
| WebSocket | `wss://stake.ac/_api/websockets` |

### Authentication

WebSocket connection requires:
```json
{
  "type": "connection_init",
  "payload": {
    "language": "ru",
    "lockdownToken": "<token>"
  }
}
```

The `lockdownToken` appears to be session-based and may rotate.

## Data Provider

Stake uses **Betradar** as their odds provider (same as many other sportsbooks).

## Discovered GraphQL Operations

### 1. SportFixture Subscription (Real-time updates)

Used for getting real-time updates on individual fixtures:

```graphql
subscription SportFixtureDataMatch_SportFixture($fixtureId: String!, $provider: SportsbookOddsProviderEnum!) {
  sportFixture(fixtureId: $fixtureId, provider: $provider) {
    id
    provider
    status
    slug
    marketCount(status: [active, suspended])
    tournament {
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
        }
      }
    }
    data {
      ... on SportFixtureDataMatch {
        competitors {
          name
          abbreviation
          extId
          iconPath
          countryCode
        }
        startTime
      }
    }
    eventStatus {
      ... on SportFixtureEventStatusData {
        homeScore
        awayScore
        matchStatus
        periodScores {
          homeScore
          awayScore
        }
      }
    }
  }
}
```

Variables:
```json
{
  "fixtureId": "fc4d4a32-2274-4a50-b14a-4b9ed1f49bc5",
  "provider": "betradar"
}
```

### 2. SportMarket Subscription (Odds updates)

Used for getting real-time odds updates:

```graphql
subscription SportMarket($marketId: String!) {
  sportMarket(marketId: $marketId) {
    id
    name
    status
    extId
    specifiers
    customBetAvailable
    provider
    outcomes {
      id
      name
      odds
      active
    }
  }
}
```

### 3. SportsMinBet Query

```graphql
query SportsMinBet {
  info {
    currencies {
      name
      sportBetMin {
        value
      }
    }
  }
}
```

## Data Structures

### SportFixture

```typescript
interface SportFixture {
  id: string;                    // UUID
  provider: string;              // "betradar"
  status: string;                // "live", "active", "ended"
  slug: string;                  // URL-friendly name
  name: string;                  // Match name
  marketCount: number;           // Number of available markets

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
        slug: string;              // "soccer", "tennis", "basketball", etc.
      }
    }
  };

  data: {
    competitors: Array<{
      name: string;
      abbreviation: string;
      extId: string;
      iconPath: string;
      countryCode: string;
    }>;
    startTime: string;            // ISO date
  };

  eventStatus: {
    homeScore: number;
    awayScore: number;
    matchStatus: string;          // "not_started", "1p", "2p", "ht", "ended"
    periodScores: Array<{
      homeScore: number;
      awayScore: number;
    }>;
  };
}
```

### SportMarket

```typescript
interface SportMarket {
  id: string;
  name: string;                   // "Winner", "1X2", "Total", etc.
  status: string;                 // "active", "suspended"
  extId: string;                  // Market type ID (e.g., "186" for Winner)
  specifiers: string;             // Additional params like "total=2.5"
  provider: string;
  outcomes: Array<{
    id: string;
    name: string;                 // "Home", "Away", "Over", "Under"
    odds: string;                 // Decimal odds as string
    active: boolean;
  }>;
}
```

## What's Working

1. **WebSocket Connection** - Successfully connects and receives data
2. **Fixture Subscriptions** - Real-time fixture updates work
3. **Market Subscriptions** - Real-time odds updates work
4. **Data Structure** - Understood the main data models

## What Needs Investigation

### 1. Initial Data Load Query

**Problem:** We haven't found the query that loads the initial list of fixtures. The WebSocket only provides subscriptions for individual fixtures.

**Possible approaches:**
- Look for `sportFixtures` or `sportEvents` query
- Check for `SportLiveEventsBySlug` or similar
- May need to intercept more network requests during page load

### 2. Sports List Query

**Need to find:** Query to get list of all available sports with fixture counts.

Possible query names:
- `sports`
- `sportCategories`
- `sportsNavigation`

### 3. Market Types Query

**Need to find:** Query to get available market types and their IDs.

Known market extIds:
- `186` - Winner (2-way)
- `1` - 1X2 (3-way for soccer)

### 4. Lockdown Token

**Question:** How is the `lockdownToken` generated? Is it:
- From cookies?
- From initial page load?
- From a separate auth endpoint?

## Next Steps

1. **Run extended analysis** - Keep the analyzer running longer to capture more queries
2. **Capture page navigation** - Click through different sports/pages to see more queries
3. **Check browser localStorage/cookies** - May contain auth tokens
4. **Look for REST endpoints** - Some data might come from REST instead of GraphQL

## Implementation Strategy

### Option A: Full GraphQL (Recommended if we find all queries)
1. Create GraphQL client
2. Fetch initial fixtures list via query
3. Subscribe to live updates via WebSocket
4. Process and display data

### Option B: Hybrid Approach
1. Use HTTP polling for initial data
2. Use WebSocket for real-time updates only
3. More reliable but less efficient

### Option C: Puppeteer/Playwright Scraping
1. Use headless browser to load page
2. Extract data from DOM
3. Most reliable but resource-intensive

## Files Created

- `scripts/analyze-stake.js` - Playwright script for API analysis
- `scripts/stake-graphql-queries.json` - Captured GraphQL queries
- `scripts/stake-ws-messages.json` - Captured WebSocket messages
- `scripts/stake-api-requests.json` - All API requests

## References

- Stake Sports: https://stake.ac/sports/home
- GraphQL Subscriptions: Uses `graphql-ws` protocol
- Provider: Betradar (common sportsbook data provider)
