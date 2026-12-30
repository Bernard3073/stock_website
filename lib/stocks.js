import { estimateFairValue } from "./fair-value";
import { buildSignal, readHeadlines } from "./signal";
import { buildDividends, buildEarningsOutlook, buildRatings } from "./factor-grades";

const FALLBACK_STOCKS = [
  {
    symbol: "NVDA",
    shortName: "NVIDIA Corporation",
    regularMarketPrice: 116.52,
    marketChangePercent: 3.82,
    regularMarketVolume: 48215000,
    regularMarketDayLow: 112.3,
    regularMarketDayHigh: 117.18
  },
  {
    symbol: "AAPL",
    shortName: "Apple Inc.",
    regularMarketPrice: 211.48,
    marketChangePercent: 1.16,
    regularMarketVolume: 57310000,
    regularMarketDayLow: 208.67,
    regularMarketDayHigh: 212.02
  },
  {
    symbol: "TSLA",
    shortName: "Tesla, Inc.",
    regularMarketPrice: 177.61,
    marketChangePercent: 2.77,
    regularMarketVolume: 91822000,
    regularMarketDayLow: 173.55,
    regularMarketDayHigh: 179.4
  },
  {
    symbol: "AMD",
    shortName: "Advanced Micro Devices, Inc.",
    regularMarketPrice: 152.13,
    marketChangePercent: 2.04,
    regularMarketVolume: 44783000,
    regularMarketDayLow: 149.84,
    regularMarketDayHigh: 153.01
  },
  {
    symbol: "MSFT",
    shortName: "Microsoft Corporation",
    regularMarketPrice: 428.1,
    marketChangePercent: 0.94,
    regularMarketVolume: 22894000,
    regularMarketDayLow: 424.72,
    regularMarketDayHigh: 429.52
  },
  {
    symbol: "META",
    shortName: "Meta Platforms, Inc.",
    regularMarketPrice: 488.37,
    marketChangePercent: 1.44,
    regularMarketVolume: 14682000,
    regularMarketDayLow: 481.26,
    regularMarketDayHigh: 489.91
  },
  {
    symbol: "AMZN",
    shortName: "Amazon.com, Inc.",
    regularMarketPrice: 186.54,
    marketChangePercent: 0.81,
    regularMarketVolume: 31442000,
    regularMarketDayLow: 184.01,
    regularMarketDayHigh: 187.28
  },
  {
    symbol: "PLTR",
    shortName: "Palantir Technologies Inc.",
    regularMarketPrice: 25.18,
    marketChangePercent: 4.92,
    regularMarketVolume: 69572000,
    regularMarketDayLow: 23.88,
    regularMarketDayHigh: 25.49
  }
];

const FALLBACK_NEWS = [
  {
    symbol: "NVDA",
    title: "NVIDIA stays in focus as AI spending remains a market driver",
    link: "https://finance.yahoo.com/quote/NVDA",
    publishedAt: "Morning briefing",
    source: "Fallback market brief"
  },
  {
    symbol: "AAPL",
    title: "Apple traders watch hardware demand and services momentum",
    link: "https://finance.yahoo.com/quote/AAPL",
    publishedAt: "Morning briefing",
    source: "Fallback market brief"
  },
  {
    symbol: "TSLA",
    title: "Tesla remains a high-volume name as traders monitor delivery updates",
    link: "https://finance.yahoo.com/quote/TSLA",
    publishedAt: "Morning briefing",
    source: "Fallback market brief"
  },
  {
    symbol: "AMD",
    title: "AMD stays on watchlists as semiconductor names react to data-center demand",
    link: "https://finance.yahoo.com/quote/AMD",
    publishedAt: "Morning briefing",
    source: "Fallback market brief"
  }
];

function toNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toDomain(website) {
  if (!website || typeof website !== "string") return null;
  const trimmed = website.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    return url.hostname.replace(/^www\./i, "") || null;
  } catch {
    return null;
  }
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0"
    },
    next: {
      revalidate: 900
    }
  });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return response.json();
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0"
    }
  });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return response.text();
}

function decodeHtmlEntities(value) {
  return value
    .replace(/<!\[CDATA\[(.*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function stripHtml(value) {
  return decodeHtmlEntities(value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
}

function readNumeric(value) {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "object" && typeof value.raw === "number") {
    return Number.isFinite(value.raw) ? value.raw : null;
  }
  return null;
}

function mapQuoteToStock(quote, index) {
  return {
    rank: index + 1,
    symbol: quote.symbol,
    shortName: quote.shortName || quote.longName || quote.symbol,
    regularMarketPrice: readNumeric(quote.regularMarketPrice),
    marketChangePercent: readNumeric(quote.regularMarketChangePercent),
    regularMarketVolume: readNumeric(quote.regularMarketVolume),
    regularMarketDayLow: readNumeric(quote.regularMarketDayLow),
    regularMarketDayHigh: readNumeric(quote.regularMarketDayHigh)
  };
}

function mapChartToStock(payload, index, override = {}) {
  const result = payload.chart?.result?.[0];
  const meta = result?.meta || {};
  const regularMarketPrice = toNumber(meta.regularMarketPrice);
  const previousClose = toNumber(meta.chartPreviousClose);
  const marketChangePercent =
    regularMarketPrice !== null && previousClose !== null && previousClose !== 0
      ? ((regularMarketPrice - previousClose) / previousClose) * 100
      : null;

  return {
    rank: index + 1,
    symbol: override.symbol || meta.symbol || "--",
    shortName: override.shortName || meta.shortName || meta.longName || meta.symbol || "Unknown",
    regularMarketPrice,
    marketChangePercent,
    regularMarketVolume: toNumber(meta.regularMarketVolume),
    regularMarketDayLow: toNumber(meta.regularMarketDayLow),
    regularMarketDayHigh: toNumber(meta.regularMarketDayHigh)
  };
}

function buildFallbackPayload(reason) {
  return {
    fetchedAt: new Date().toISOString(),
    source: reason,
    news: FALLBACK_NEWS,
    stocks: FALLBACK_STOCKS.map((stock, index) => ({
      rank: index + 1,
      ...stock
    }))
  };
}

async function fetchChartBySymbol(symbol) {
  return fetchJson(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`
  );
}

const YAHOO_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

let crumbCache = null;
let cookieCache = "";
let crumbExpires = 0;

function extractCookies(response) {
  const getter = response.headers.getSetCookie;
  if (typeof getter === "function") {
    const cookies = getter.call(response.headers);
    return cookies.map((c) => c.split(";")[0]).join("; ");
  }
  const raw = response.headers.get("set-cookie");
  if (!raw) return "";
  return raw
    .split(/,(?=\s*[A-Za-z0-9_-]+=)/)
    .map((c) => c.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

async function getCrumbAndCookie() {
  if (crumbCache && Date.now() < crumbExpires) {
    return { crumb: crumbCache, cookie: cookieCache };
  }

  const initRes = await fetch("https://fc.yahoo.com/", {
    method: "GET",
    redirect: "manual",
    headers: { "User-Agent": YAHOO_UA }
  });
  const cookies = extractCookies(initRes);
  if (!cookies) throw new Error("No Yahoo cookies received");

  const crumbRes = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": YAHOO_UA, Cookie: cookies }
  });
  if (!crumbRes.ok) throw new Error(`Crumb fetch failed: ${crumbRes.status}`);

  const crumb = (await crumbRes.text()).trim();
  if (!crumb || crumb.includes("<")) throw new Error("Invalid crumb response");

  crumbCache = crumb;
  cookieCache = cookies;
  crumbExpires = Date.now() + 60 * 60 * 1000;

  return { crumb, cookie: cookies };
}

const FUNDAMENTAL_MODULES =
  "incomeStatementHistory,incomeStatementHistoryQuarterly,earnings,earningsHistory,financialData,recommendationTrend,assetProfile,summaryProfile,defaultKeyStatistics,summaryDetail,earningsTrend,quoteType,calendarEvents";
const RATING_MODULES =
  "financialData,defaultKeyStatistics,summaryDetail,earningsTrend,quoteType";

async function fetchFundamentals(symbol, modules = FUNDAMENTAL_MODULES) {
  async function tryFetch(host, withAuth) {
    let url = `https://${host}/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=${modules}`;
    const headers = { "User-Agent": YAHOO_UA };
    if (withAuth) {
      try {
        const { crumb, cookie } = await getCrumbAndCookie();
        url += `&crumb=${encodeURIComponent(crumb)}`;
        headers.Cookie = cookie;
      } catch {
        return null;
      }
    }
    const res = await fetch(url, { headers });
    if (!res.ok) return null;
    return res.json();
  }

  try {
    let data = await tryFetch("query1.finance.yahoo.com", true);
    if (!data) data = await tryFetch("query2.finance.yahoo.com", true);
    if (!data) data = await tryFetch("query1.finance.yahoo.com", false);
    return data;
  } catch {
    return null;
  }
}

function getRaw(value) {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value.raw === "number") return Number.isFinite(value.raw) ? value.raw : null;
  return null;
}

function mapFundamentals(payload) {
  if (!payload) return null;
  const result = payload.quoteSummary?.result?.[0];
  if (!result) return null;

  const annualStmts = result.incomeStatementHistory?.incomeStatementHistory || [];
  const quarterlyStmts = result.incomeStatementHistoryQuarterly?.incomeStatementHistory || [];
  const earningsChart = result.earnings?.earningsChart;
  const financialsChart = result.earnings?.financialsChart;
  const epsHistory = result.earningsHistory?.history || [];

  const mapStatement = (stmt) => ({
    endDate: stmt.endDate?.fmt || null,
    totalRevenue: getRaw(stmt.totalRevenue),
    // Yahoo sends 0 for figures it does not have.
    grossProfit: getRaw(stmt.grossProfit) || null,
    operatingIncome: getRaw(stmt.operatingIncome) || null,
    netIncome: getRaw(stmt.netIncome)
  });

  const annualIncome = annualStmts.map(mapStatement).filter((s) => s.endDate);
  const quarterlyIncome = quarterlyStmts.map(mapStatement).filter((s) => s.endDate);

  const quarterlyEarnings = (earningsChart?.quarterly || [])
    .map((q) => ({
      date: q.date,
      actual: getRaw(q.actual),
      estimate: getRaw(q.estimate)
    }))
    .filter((q) => q.date);

  const annualFinancials = (financialsChart?.yearly || [])
    .map((y) => ({
      date: String(y.date),
      revenue: getRaw(y.revenue),
      earnings: getRaw(y.earnings)
    }))
    .filter((y) => y.date);

  const quarterlyFinancials = (financialsChart?.quarterly || [])
    .map((q) => ({
      date: q.date,
      revenue: getRaw(q.revenue),
      earnings: getRaw(q.earnings)
    }))
    .filter((q) => q.date);

  const epsHistoryMapped = epsHistory
    .map((h) => ({
      quarter: h.quarter?.fmt || null,
      period: h.period || null,
      actual: getRaw(h.epsActual),
      estimate: getRaw(h.epsEstimate),
      surprisePercent: getRaw(h.surprisePercent)
    }))
    .filter((h) => h.quarter);

  const financialData = result.financialData || {};
  const trendRaw = result.recommendationTrend?.trend || [];

  const trend = trendRaw
    .map((t) => ({
      period: t.period || null,
      strongBuy: getRaw(t.strongBuy) ?? 0,
      buy: getRaw(t.buy) ?? 0,
      hold: getRaw(t.hold) ?? 0,
      sell: getRaw(t.sell) ?? 0,
      strongSell: getRaw(t.strongSell) ?? 0
    }))
    .filter((t) => t.period);

  const analystInsights = {
    recommendationKey:
      typeof financialData.recommendationKey === "string" && financialData.recommendationKey !== "none"
        ? financialData.recommendationKey
        : null,
    recommendationMean: getRaw(financialData.recommendationMean),
    numberOfAnalysts: getRaw(financialData.numberOfAnalystOpinions),
    currentPrice: getRaw(financialData.currentPrice),
    targetMean: getRaw(financialData.targetMeanPrice),
    targetMedian: getRaw(financialData.targetMedianPrice),
    targetHigh: getRaw(financialData.targetHighPrice),
    targetLow: getRaw(financialData.targetLowPrice),
    trend
  };

  const hasAnalystData =
    analystInsights.recommendationKey !== null ||
    analystInsights.recommendationMean !== null ||
    analystInsights.targetMean !== null ||
    trend.length > 0;

  const profileRaw = result.assetProfile || result.summaryProfile || {};
  const companyProfile = {
    sector: profileRaw.sector || null,
    industry: profileRaw.industry || null,
    website: profileRaw.website || null,
    country: profileRaw.country || null,
    city: profileRaw.city || null,
    state: profileRaw.state || null,
    fullTimeEmployees: getRaw(profileRaw.fullTimeEmployees),
    longBusinessSummary: profileRaw.longBusinessSummary || null,
    domain: toDomain(profileRaw.website)
  };
  const hasCompanyProfile = Boolean(
    companyProfile.sector ||
      companyProfile.industry ||
      companyProfile.website ||
      companyProfile.longBusinessSummary ||
      companyProfile.fullTimeEmployees
  );

  if (
    annualIncome.length === 0 &&
    quarterlyEarnings.length === 0 &&
    annualFinancials.length === 0 &&
    epsHistoryMapped.length === 0 &&
    !hasAnalystData &&
    !hasCompanyProfile
  ) {
    return null;
  }

  return {
    annualIncome,
    quarterlyIncome,
    quarterlyEarnings,
    annualFinancials,
    quarterlyFinancials,
    epsHistory: epsHistoryMapped,
    analystInsights: hasAnalystData ? analystInsights : null,
    companyProfile: hasCompanyProfile ? companyProfile : null
  };
}

const INTERVAL_BY_RANGE = {
  "1d": "5m",
  "5d": "30m",
  "1mo": "1d",
  "3mo": "1d",
  "6mo": "1d",
  ytd: "1d",
  "1y": "1d",
  "5y": "1wk",
  max: "1mo"
};

function intervalForRange(range) {
  return INTERVAL_BY_RANGE[range] || "1d";
}

async function fetchChartHistory(symbol, range = "1mo") {
  const interval = intervalForRange(range);
  return fetchJson(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?interval=${interval}&range=${range}`
  );
}

function buildHistoryFromChart(payload) {
  const result = payload?.chart?.result?.[0];
  const timestamps = result?.timestamp || [];
  const quote = result?.indicators?.quote?.[0] || {};
  const adj = result?.indicators?.adjclose?.[0] || {};

  return timestamps.map((time, index) => ({
    time: time * 1000,
    open: toNumber(quote.open?.[index]),
    high: toNumber(quote.high?.[index]),
    low: toNumber(quote.low?.[index]),
    close: toNumber(quote.close?.[index]),
    volume: toNumber(quote.volume?.[index]),
    adjustedClose: toNumber(adj.adjclose?.[index])
  })).filter((entry) => typeof entry.close === "number");
}

async function fetchDividends(symbol) {
  try {
    const payload = await fetchJson(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?range=10y&interval=3mo&events=div`
    );
    const events = payload?.chart?.result?.[0]?.events?.dividends || {};
    return Object.values(events)
      .filter((d) => typeof d.amount === "number" && typeof d.date === "number")
      .sort((a, b) => a.date - b.date);
  } catch {
    return [];
  }
}

const PEER_COUNT = 5;
const US_EXCHANGES = ["NMS", "NYQ", "NGM", "NCM", "ASE"];

/** Year-end P/E ratios for the last few years, plus the latest quarter. */
async function fetchPastPEs(symbol) {
  const now = Math.floor(Date.now() / 1000);
  const encoded = encodeURIComponent(symbol);
  const payload = await fetchJson(
    `https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encoded}` +
      `?symbol=${encoded}&type=annualPeRatio,quarterlyPeRatio&period1=${now - 6 * 366 * 86400}&period2=${now}`
  );
  const series = {};
  for (const entry of payload?.timeseries?.result || []) {
    const type = entry.meta?.type?.[0];
    series[type] = (entry[type] || []).map((p) => getRaw(p?.reportedValue)).filter((v) => v !== null);
  }
  return [...(series.annualPeRatio || []), ...(series.quarterlyPeRatio || []).slice(-1)];
}

// Yahoo divides a dollar market cap by revenue in the reporting currency, so the
// ratio is meaningless for companies that report in another one.
function getPriceToSales(data) {
  const reported = data?.financialData?.financialCurrency;
  const traded = data?.summaryDetail?.currency;
  if (reported && traded && reported !== traded) return null;
  return getRaw(data?.summaryDetail?.priceToSalesTrailing12Months);
}

/** One stock's current key figures in a single Yahoo request. */
export async function getStockSnapshot(symbol) {
  const payload = await fetchFundamentals(symbol, `${RATING_MODULES},assetProfile`);
  const data = payload?.quoteSummary?.result?.[0];
  if (!data?.quoteType?.quoteType) return null;
  const ratings = buildRatings(payload);
  return {
    symbol,
    name: data.quoteType.longName || data.quoteType.shortName || symbol,
    type: data.quoteType.quoteType,
    sector: data.assetProfile?.sector || null,
    industry: data.assetProfile?.industry || null,
    marketCap: getRaw(data.summaryDetail?.marketCap),
    forwardPE: getRaw(data.summaryDetail?.forwardPE),
    beta: getRaw(data.summaryDetail?.beta),
    revenueGrowth: getRaw(data.financialData?.revenueGrowth),
    netMargin: getRaw(data.financialData?.profitMargins),
    yearChange: getRaw(data.defaultKeyStatistics?.["52WeekChange"]),
    rating: ratings?.rating || null,
    grades: Object.fromEntries((ratings?.factors || []).map((f) => [f.id, f.grade]))
  };
}

/** Industry peers with ratings, plus a fair value estimate that builds on them. */
export async function getPeerComparison(symbol, lang = "en") {
  const [comparison, payload, pastPEs, news] = await Promise.all([
    fetchPeers(symbol, lang).catch(() => ({ industry: null, companies: [] })),
    fetchFundamentals(symbol, `${RATING_MODULES},assetProfile`),
    fetchPastPEs(symbol).catch(() => []),
    fetchRecentNews(symbol, 40, "en", 14).catch(() => [])
  ]);
  const data = payload?.quoteSummary?.result?.[0];
  if (!data) throw new Error("No fundamentals");

  const fairValue =
    data.quoteType?.quoteType === "EQUITY"
      ? estimateFairValue({
          price: getRaw(data.financialData?.currentPrice),
          forwardPE: getRaw(data.summaryDetail?.forwardPE),
          trailingPE: getRaw(data.summaryDetail?.trailingPE),
          priceToSales: getPriceToSales(data),
          targetMedian: getRaw(data.financialData?.targetMedianPrice),
          analysts: getRaw(data.financialData?.numberOfAnalystOpinions),
          peerPEs: comparison.companies.filter((c) => c.symbol !== symbol).map((c) => c.forwardPE),
          peerSales: comparison.companies
            .filter((c) => c.symbol !== symbol)
            .map((c) => c.priceToSales),
          pastPEs
        })
      : null;
  const signal = buildSignal({
    fairValue,
    factorScores: buildRatings(payload)?.scores,
    financials: data.financialData,
    sector: data.assetProfile?.sector,
    events: readHeadlines(news, symbol, data.quoteType?.longName || data.quoteType?.shortName)
  });
  return { ...comparison, fairValue, signal };
}

/** The symbol and the largest US-listed companies in its industry, with ratings. */
async function fetchPeers(symbol, lang) {
  const profile = await fetchAssetProfile(symbol, lang);
  if (!profile?.rawIndustry) return { industry: null, companies: [] };

  const eq = (field, value) => ({ operator: "eq", operands: [field, value] });
  const { crumb, cookie } = await getCrumbAndCookie();
  const response = await fetch(
    `https://query1.finance.yahoo.com/v1/finance/screener?crumb=${encodeURIComponent(crumb)}&lang=en-US&region=US`,
    {
      method: "POST",
      headers: { "User-Agent": YAHOO_UA, Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        size: 20,
        offset: 0,
        sortField: "intradaymarketcap",
        sortType: "DESC",
        quoteType: "EQUITY",
        query: {
          operator: "AND",
          operands: [
            // The screener spells "Banks - Diversified" as "Banks—Diversified".
            eq("industry", profile.rawIndustry.replace(/\s+-\s+/g, "—")),
            { operator: "OR", operands: US_EXCHANGES.map((code) => eq("exchange", code)) }
          ]
        },
        userId: "",
        userIdHash: ""
      })
    }
  );
  if (!response.ok) throw new Error(`Screener failed with status ${response.status}`);
  const quotes = (await response.json())?.finance?.result?.[0]?.quotes || [];

  const rootOf = (ticker) => ticker.split("-")[0];
  const own = quotes.find((q) => q.symbol === symbol);
  const names = new Set([own?.shortName || symbol]);
  const peers = [];
  for (const quote of quotes) {
    const name = quote.shortName || quote.symbol;
    // Skip other share classes of a company already listed, and preferred shares (JPM-PC).
    if (rootOf(quote.symbol) === rootOf(symbol) || names.has(name)) continue;
    if (/-P[A-Z]?$/.test(quote.symbol)) continue;
    names.add(name);
    peers.push({ symbol: quote.symbol, shortName: name });
    if (peers.length === PEER_COUNT) break;
  }
  if (peers.length === 0) return { industry: profile.industry, companies: [] };

  const companies = await Promise.all(
    [{ symbol, shortName: own?.shortName || symbol }, ...peers].map(async (company) => {
      const payload = await fetchFundamentals(company.symbol, RATING_MODULES);
      const ratings = buildRatings(payload);
      const data = payload?.quoteSummary?.result?.[0];
      return {
        ...company,
        rating: ratings?.rating || null,
        grades: Object.fromEntries((ratings?.factors || []).map((f) => [f.id, f.grade])),
        marketCap: getRaw(data?.summaryDetail?.marketCap),
        forwardPE: getRaw(data?.summaryDetail?.forwardPE),
        priceToSales: getPriceToSales(data)
      };
    })
  );
  return { industry: profile.industry, companies };
}

async function fetchSearchResults(query, maxResults = 8) {
  const searchResponse = await fetchJson(
    `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=${maxResults}&newsCount=0`
  );

  return searchResponse.quotes || [];
}

// Google's Chinese results include quote pages, forums and option listings.
const ZH_NEWS_JUNK =
  /討論區|股吧|CFD|期權|即時報價|走勢圖|新聞動態|新聞資訊|歷史數據|歷史股價|股票價格|股價、新聞、報價/;

/** Recent Taiwanese coverage that names the ticker, topped up with English news. */
async function fetchChineseNews(symbol, maxItems, days) {
  const query = encodeURIComponent(`"${symbol}" (股價 OR 美股 OR 財報) when:${days}d`);
  const [chinese, english] = await Promise.all([
    fetchNewsFeed(symbol, `q=${query}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`, 100, days),
    fetchRecentNews(symbol, maxItems, "en", days)
  ]);
  const ticker = symbol.replace(/[^A-Z0-9]/g, "[-.^=]");
  // "S" or "KO" also turn up inside unrelated text, so short tickers must be in brackets.
  const named =
    symbol.length <= 2
      ? new RegExp(`[(（]${ticker}(\\.US)?[)）]`)
      : new RegExp(`(^|[^A-Za-z])${ticker}([^A-Za-z]|$)`);
  const relevant = chinese
    .filter(({ title }) => /[\u4e00-\u9fff]/.test(title) && named.test(title) && !ZH_NEWS_JUNK.test(title));
  return [...relevant, ...english].slice(0, maxItems).sort(newestFirst);
}

const companyNames = new Map();

/** "SentinelOne, Inc." as headlines write it: "SentinelOne". */
async function getHeadlineName(symbol) {
  if (!companyNames.has(symbol)) {
    const match = (await fetchSearchResults(symbol, 10)).find((entry) => entry.symbol === symbol);
    const name = (match?.shortname || match?.longname || "")
      .replace(/\(.*?\)/g, " ")
      .replace(/,.*$/, "")
      .replace(/\b(Inc|Corp|Corporation|Company|Co|Ltd|Limited|plc|LP|Holdings?|Group)\b\.?/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!name) return null;
    companyNames.set(symbol, name);
  }
  return companyNames.get(symbol);
}

/** A search for "S stock" matches anything, so one-letter tickers go by company name. */
async function fetchNewsByCompanyName(symbol, maxItems, days) {
  const name = await getHeadlineName(symbol).catch(() => null);
  if (!name) return [];
  const query = encodeURIComponent(`"${name}" stock when:${days}d`);
  const items = await fetchNewsFeed(symbol, `q=${query}&hl=en-US&gl=US&ceid=US:en`, 100, days, false);
  const firstWord = name.split(" ")[0].toLowerCase();
  const ticker = new RegExp(`[(:]\\s?${symbol}\\)`); // "(S)" or "(NYSE:S)"
  return items
    .filter(({ title }) => title.toLowerCase().includes(firstWord) || ticker.test(title))
    .slice(0, maxItems)
    .sort(newestFirst);
}

function fetchRecentNews(symbol, maxItems, lang, days) {
  if (lang === "zh-TW") return fetchChineseNews(symbol, maxItems, days);
  if (symbol.length === 1) return fetchNewsByCompanyName(symbol, maxItems, days);
  const query = encodeURIComponent(`${symbol} stock when:${days}d`);
  return fetchNewsFeed(symbol, `q=${query}&hl=en-US&gl=US&ceid=US:en`, maxItems, days);
}

/** A week of headlines, or a month for companies that rarely make the news. */
async function fetchNewsForSymbol(symbol, maxItems = 6, lang = "en") {
  const week = await fetchRecentNews(symbol, maxItems, lang, 7);
  return week.length >= maxItems ? week : fetchRecentNews(symbol, maxItems, lang, 30);
}

const publishedTime = (item) => Date.parse(item.publishedAt) || 0;
const newestFirst = (a, b) => publishedTime(b) - publishedTime(a);

/** Keeps one copy of a story carried by several publishers ("Title - Publisher"). */
function dropRepeats(items) {
  const seen = new Set();
  return items.filter(({ title, source }) => {
    const suffix = ` - ${source}`;
    const story = title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
    return !seen.has(story) && seen.add(story);
  });
}

// Quote pages that Google lists as news.
const EN_NEWS_JUNK = /stock price, (news|quote)|quote (&|and) history|stock price (today|and data)|company & people|stock forecast and price target/i;

/** The most relevant headlines from the last `days` days, newest first unless `sort` is off. */
async function fetchNewsFeed(symbol, search, maxItems, days, sort = true) {
  try {
    const rss = await fetchText(`https://news.google.com/rss/search?${search}`);
    const itemMatches = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    // Google treats when:Nd loosely, so check the dates too.
    const oldest = Date.now() - days * 86400000;

    const items = itemMatches
      .map((match) => {
        const item = match[1];
        const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/i);
        const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/i);
        const dateMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
        const sourceMatch = item.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

        return {
          symbol,
          title: stripHtml(titleMatch?.[1] || `${symbol} market update`),
          link: decodeHtmlEntities(
            linkMatch?.[1] || `https://finance.yahoo.com/quote/${symbol}`
          ),
          publishedAt: decodeHtmlEntities(dateMatch?.[1] || "Latest"),
          source: stripHtml(sourceMatch?.[1] || "Google News")
        };
      })
      .filter((item) => item.title && item.link && publishedTime(item) >= oldest)
      .filter((item) => !EN_NEWS_JUNK.test(item.title) && !/seeking\s*alpha/i.test(item.source));
    const kept = dropRepeats(items).slice(0, maxItems);
    return sort ? kept.sort(newestFirst) : kept;
  } catch {
    return [];
  }
}

export async function fetchNewsForStocks(stocks, lang = "en") {
  const candidates = stocks.slice(0, 6);

  try {
    // A story about two of these stocks turns up in both searches; keep one.
    const load = async (days) => {
      const groups = await Promise.all(
        candidates.map((stock) => fetchRecentNews(stock.symbol, 2, lang, days))
      );
      return dropRepeats(groups.flat());
    };
    let news = await load(1);
    if (news.length < 6) news = await load(3); // weekends and quiet names
    return news.length ? news.sort(newestFirst) : FALLBACK_NEWS;
  } catch {
    return FALLBACK_NEWS;
  }
}

export async function getStockQuoteBySymbol(symbol) {
  const normalizedSymbol = symbol.trim().toUpperCase();

  if (!normalizedSymbol) {
    throw new Error("Enter a stock symbol.");
  }

  const matches = await fetchSearchResults(normalizedSymbol, 10);
  const match = matches.find((entry) => entry.symbol === normalizedSymbol) || matches[0];

  if (!match) {
    throw new Error(`No market data found for ${normalizedSymbol}.`);
  }

  const chartPayload = await fetchChartBySymbol(match.symbol);

  return mapChartToStock(chartPayload, 0, {
    symbol: match.symbol,
    shortName: match.shortname || match.longname || match.symbol
  });
}

export async function getStockQuoteWithHistory(symbol, range = "1mo", options = {}) {
  const normalizedSymbol = symbol.trim().toUpperCase();

  if (!normalizedSymbol) {
    throw new Error("Enter a stock symbol.");
  }

  const matches = await fetchSearchResults(normalizedSymbol, 10);
  const match = matches.find((entry) => entry.symbol === normalizedSymbol) || matches[0];

  if (!match) {
    throw new Error(`No market data found for ${normalizedSymbol}.`);
  }

  const chartReq = fetchChartBySymbol(match.symbol);
  const historyReq = fetchChartHistory(match.symbol, range);
  const fundamentalsReq = options.skipFundamentals
    ? Promise.resolve(null)
    : fetchFundamentals(match.symbol);
  const newsReq = options.skipNews
    ? Promise.resolve([])
    : fetchNewsForSymbol(match.symbol, 6, options.lang);

  const dividendsReq = options.skipFundamentals ? Promise.resolve([]) : fetchDividends(match.symbol);

  const localProfileReq =
    options.lang === "zh-TW" && !options.skipFundamentals ? fetchAssetProfile(match.symbol, options.lang) : null;

  const [chartPayload, historyPayload, fundamentalsPayload, news, dividends, localProfile] = await Promise.all([
    chartReq,
    historyReq,
    fundamentalsReq,
    newsReq,
    dividendsReq,
    localProfileReq
  ]);

  const stock = mapChartToStock(chartPayload, 0, {
    symbol: match.symbol,
    shortName: match.shortname || match.longname || match.symbol
  });

  const fundamentals = options.skipFundamentals ? undefined : mapFundamentals(fundamentalsPayload);
  if (localProfile && fundamentals?.companyProfile) {
    const { sector, industry } = localProfile;
    Object.assign(fundamentals.companyProfile, { sector, industry });
  }

  return {
    stock,
    history: buildHistoryFromChart(historyPayload),
    chartRange: range,
    fundamentals,
    ratings: options.skipFundamentals ? undefined : buildRatings(fundamentalsPayload),
    dividends: options.skipFundamentals ? undefined : buildDividends(fundamentalsPayload, dividends),
    earnings: options.skipFundamentals ? undefined : buildEarningsOutlook(fundamentalsPayload),
    news: options.skipNews ? undefined : news
  };
}

export async function searchStocks(query) {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    return [];
  }

  try {
    const matches = await fetchSearchResults(normalizedQuery, 8);

    return matches
      .filter((entry) => entry.symbol && (entry.quoteType === "EQUITY" || entry.quoteType === "ETF"))
      .map((entry) => ({
        symbol: entry.symbol,
        shortName: entry.shortname || entry.longname || entry.symbol,
        exchange: entry.exchDisp || entry.exchange || "",
        type: entry.typeDisp || entry.quoteType || ""
      }));
  } catch {
    return FALLBACK_STOCKS.filter((stock) => {
      const value = normalizedQuery.toLowerCase();

      return (
        stock.symbol.toLowerCase().includes(value) || stock.shortName.toLowerCase().includes(value)
      );
    }).slice(0, 8).map((stock) => ({
      symbol: stock.symbol,
      shortName: stock.shortName,
      exchange: "Fallback",
      type: "equity"
    }));
  }
}

export async function getTrendingStocks(lang = "en") {
  let symbols = [];

  try {
    const trendingResponse = await fetchJson(
      "https://query1.finance.yahoo.com/v1/finance/trending/US"
    );

    symbols =
      trendingResponse.finance?.result?.[0]?.quotes
        ?.map((quote) => quote.symbol)
        .filter(Boolean)
        .slice(0, 12) || [];
  } catch {
    return buildFallbackPayload("Curated fallback list");
  }

  if (symbols.length === 0) {
    return buildFallbackPayload("Curated fallback list");
  }

  try {
    const stocks = await Promise.all(
      symbols.map(async (symbol, index) => {
        try {
          const chartPayload = await fetchChartBySymbol(symbol);

          return mapChartToStock(chartPayload, index, {
            symbol
          });
        } catch {
          const fallbackStock = FALLBACK_STOCKS.find((stock) => stock.symbol === symbol);

          return {
            rank: index + 1,
            symbol,
            shortName: fallbackStock?.shortName || symbol,
            regularMarketPrice: fallbackStock?.regularMarketPrice ?? null,
            marketChangePercent: fallbackStock?.marketChangePercent ?? null,
            regularMarketVolume: fallbackStock?.regularMarketVolume ?? null,
            regularMarketDayLow: fallbackStock?.regularMarketDayLow ?? null,
            regularMarketDayHigh: fallbackStock?.regularMarketDayHigh ?? null
          };
        }
      })
    );

    const sortedStocks = stocks
      .sort((left, right) => {
        const leftMove = left.marketChangePercent ?? Number.NEGATIVE_INFINITY;
        const rightMove = right.marketChangePercent ?? Number.NEGATIVE_INFINITY;

        return rightMove - leftMove;
      })
      .map((stock, index) => ({
        ...stock,
        rank: index + 1
      }));

    const [details, news] = await Promise.all([
      fetchQuoteDetails(sortedStocks.map((s) => s.symbol)),
      fetchNewsForStocks(sortedStocks, lang)
    ]);

    const rankedStocks = sortedStocks.map((stock) => ({
      ...stock,
      sector: details[stock.symbol]?.sector || null,
      industry: details[stock.symbol]?.industry || null,
      domain: details[stock.symbol]?.domain || null
    }));

    return {
      fetchedAt: new Date().toISOString(),
      source: "Yahoo Finance trending feed",
      lang,
      news,
      stocks: rankedStocks
    };
  } catch {
    return buildFallbackPayload("Curated fallback list");
  }
}

async function fetchAssetProfile(symbol, lang = "en") {
  try {
    const { crumb, cookie } = await getCrumbAndCookie();
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(
      symbol
    )}?modules=assetProfile,summaryProfile&crumb=${encodeURIComponent(crumb)}${
      lang === "zh-TW" ? "&lang=zh-Hant-TW&region=TW" : ""
    }`;
    const res = await fetch(url, {
      headers: { "User-Agent": YAHOO_UA, Cookie: cookie }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const profile =
      data?.quoteSummary?.result?.[0]?.assetProfile ||
      data?.quoteSummary?.result?.[0]?.summaryProfile ||
      null;
    if (!profile) return null;
    const cleanIndustry = (raw) => {
      if (!raw) return null;
      const trimmed = String(raw).trim();
      if (trimmed.length > 40) return trimmed.split(/[,;]/)[0].trim();
      return trimmed;
    };
    return {
      // The "Disp" names follow the requested language; the plain ones are always English.
      sector: (lang === "zh-TW" && profile.sectorDisp) || (profile.sector ? String(profile.sector).trim() : null),
      industry: (lang === "zh-TW" && profile.industryDisp) || cleanIndustry(profile.industry),
      rawIndustry: profile.industry ? String(profile.industry).trim() : null,
      website: profile.website || null,
      domain: toDomain(profile.website)
    };
  } catch {
    return null;
  }
}

async function fetchQuoteDetails(symbols) {
  if (!symbols || symbols.length === 0) return {};
  const entries = await Promise.all(
    symbols.map(async (symbol) => [symbol, (await fetchAssetProfile(symbol)) || {}])
  );
  return Object.fromEntries(entries);
}

async function fetchScreener(scrId, count) {
  const url = `https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=${encodeURIComponent(
    scrId
  )}&count=${count}&lang=en-US&region=US`;

  try {
    return await fetchJson(url);
  } catch {
    try {
      const { crumb, cookie } = await getCrumbAndCookie();
      const res = await fetch(`${url}&crumb=${encodeURIComponent(crumb)}`, {
        headers: { "User-Agent": YAHOO_UA, Cookie: cookie }
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }
}

function rankStocks(stocks) {
  return stocks.map((stock, index) => ({ ...stock, rank: index + 1 }));
}

export async function getTopGainers(count = 10) {
  const payload = await fetchScreener("day_gainers", count);
  const quotes = payload?.finance?.result?.[0]?.quotes;
  if (!Array.isArray(quotes) || quotes.length === 0) return [];
  return rankStocks(quotes.slice(0, count).map((q, i) => mapQuoteToStock(q, i)));
}

export async function getMostActives(count = 10) {
  const payload = await fetchScreener("most_actives", count);
  const quotes = payload?.finance?.result?.[0]?.quotes;
  if (!Array.isArray(quotes) || quotes.length === 0) return [];
  return rankStocks(quotes.slice(0, count).map((q, i) => mapQuoteToStock(q, i)));
}