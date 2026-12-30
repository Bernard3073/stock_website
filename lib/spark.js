/** Intraday mini-chart data. Yahoo accepts at most 20 symbols per request. */
const CHUNK = 20;

export const MARKET_INDICES = [
  { symbol: "^GSPC", shortName: "S&P 500" },
  { symbol: "^IXIC", shortName: "Nasdaq" },
  { symbol: "^DJI", shortName: "Dow Jones" },
  { symbol: "^RUT", shortName: "Russell 2000" },
  { symbol: "^VIX", shortName: "VIX" }
];

async function fetchChunk(symbols) {
  const list = symbols.map(encodeURIComponent).join(",");
  const response = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/spark?symbols=${list}&range=1d&interval=15m`,
    { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(6000) }
  );
  if (!response.ok) throw new Error(`Spark request failed with status ${response.status}`);
  return response.json();
}

/** @returns {Promise<Object>} symbol -> { price, changePercent, previousClose, closes } */
export async function getSparks(symbols) {
  const chunks = [];
  for (let i = 0; i < symbols.length; i += CHUNK) chunks.push(symbols.slice(i, i + CHUNK));
  // One failing chunk should not blank the rest.
  const payloads = await Promise.all(chunks.map((chunk) => fetchChunk(chunk).catch(() => ({}))));

  const sparks = {};
  for (const payload of payloads) {
    for (const [symbol, entry] of Object.entries(payload)) {
      const closes = (entry?.close || []).filter((v) => typeof v === "number");
      const previousClose = entry?.chartPreviousClose ?? entry?.previousClose ?? null;
      if (closes.length === 0) continue;
      const price = closes[closes.length - 1];
      sparks[symbol] = {
        price,
        previousClose,
        changePercent: previousClose ? ((price - previousClose) / previousClose) * 100 : null,
        closes
      };
    }
  }
  return sparks;
}

export async function getMarketIndices() {
  const sparks = await getSparks(MARKET_INDICES.map((i) => i.symbol));
  return MARKET_INDICES.filter((i) => sparks[i.symbol]).map((i) => ({ ...i, ...sparks[i.symbol] }));
}
