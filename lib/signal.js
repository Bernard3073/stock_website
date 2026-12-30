/**
 * The site's Buy / Hold / Sell signal: a weighted average of five parts, each
 * scored 0-100 with 50 as neutral. The quant rating is split into its factors,
 * so valuation and profitability are not counted twice.
 *
 * The cutoffs are the quant rating's own (3.5 and 2.5 out of 5). They are rules
 * of thumb and have not been tested against past returns.
 */
import { letterGrade } from "./factor-grades";

const WEIGHTS = { price: 35, quality: 20, outlook: 25, debt: 10, news: 10 };
const BUY = 3.5; // out of 5
const SELL = 2.5;
const toRating = (score) => Math.round((1 + score / 25) * 100) / 100;
const MIN_PARTS = 3;

// The price alone would be a Buy at 10% below fair value and a Sell at 20% above.
const GAP_SCALE = [[-0.5, 100], [-0.25, 82], [-0.1, 62.5], [0, 54], [0.2, 37.5], [0.5, 15], [1, 0]];
const DEBT_YEARS_SCALE = [[0, 90], [1, 75], [2, 62], [3, 48], [4.5, 25], [7, 0]];
const CASH_YEARS_SCALE = [[0.5, 0], [1, 20], [2, 45], [4, 70], [8, 90]];
const HEADLINE_STEP = 20;
const MAX_HEADLINES = 3;

const raw = (value) => (typeof value?.raw === "number" && Number.isFinite(value.raw) ? value.raw : null);
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

function interpolate(points, value) {
  if (value <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (value > x1) continue;
    const [x0, y0] = points[i - 1];
    return y0 + ((value - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1][1];
}

function pricePart(fairValue, factorScores) {
  if (fairValue?.available) {
    const gap = fairValue.price / fairValue.fairValue - 1;
    const percent = `${Math.abs(gap * 100).toFixed(0)}%`;
    return {
      score: interpolate(GAP_SCALE, gap),
      detail: gap <= 0 ? `${percent} below the fair value estimate` : `${percent} above the fair value estimate`
    };
  }
  // The estimates disagree, but multiples such as P/E still say something about the price.
  if (typeof factorScores.valuation !== "number") return null;
  return { score: factorScores.valuation, detail: "No fair value estimate, so this uses the Valuation grade" };
}

function outlookPart(factorScores) {
  const scores = ["growth", "momentum", "revisions"].map((id) => factorScores[id]).filter((s) => typeof s === "number");
  if (scores.length < 2) return null;
  return { score: average(scores), detail: "Growth, price momentum and changes in profit estimates" };
}

function debtPart(financials, sector) {
  // Banks and lenders borrow as their business, so these ratios say nothing about them.
  if (sector === "Financial Services") return null;
  const cash = raw(financials?.totalCash);
  const debt = raw(financials?.totalDebt);
  const ebitda = raw(financials?.ebitda);
  const cashFlow = raw(financials?.freeCashflow);
  if (cash === null || debt === null) return null;
  const net = debt - cash;
  if (cashFlow !== null && cashFlow < 0 && (ebitda === null || ebitda <= 0)) {
    const years = cash / -cashFlow;
    return {
      score: Math.min(interpolate(CASH_YEARS_SCALE, years), net > 0 ? 40 : 100),
      detail: `Burning cash, with about ${years.toFixed(1)} years of it left`
    };
  }
  if (net <= 0) return { score: 95, detail: "More cash than debt" };
  if (ebitda === null) return null;
  if (ebitda <= 0) return { score: 5, detail: "Has debt but no operating profit to pay it with" };
  const years = net / ebitda;
  return {
    score: interpolate(DEBT_YEARS_SCALE, years),
    detail: `Debt after cash is ${years.toFixed(1)}x yearly operating profit (EBITDA)`
  };
}

// Law firms advertise for shareholders after any price drop; that is not news about the company.
const LAW_FIRM = /class action|shareholder alert|investor alert|law (firm|offices)|\bLLP\b|lead plaintiff|encourages investors|investors who lost|reminds investors|deadline alert/i;
const PROFIT_WORDS = "(its |full-year |annual |profit |revenue |sales |earnings )*";
const EVENTS = [
  ["bad", "bankruptcy", /bankruptcy|chapter 11|going concern|delist/i],
  ["bad", "probe", /\bfraud|accounting (probe|irregularit|scandal)|restates? |\b(SEC|DOJ|FTC|antitrust) (probe|charges|investigat|sues|lawsuit)/i],
  ["bad", "outlook", new RegExp(`\\b(cuts?|lowers?|slashes|withdraws?) ${PROFIT_WORDS}(guidance|outlook|forecast)`, "i")],
  ["bad", "results", /\bmiss(es|ed) (\w+ )?(estimates|expectations|earnings|revenue)/i],
  ["bad", "analyst", /\bdowngrade[ds]?\b/i],
  ["bad", "trouble", /\brecalls\b|data breach|\b(CEO|CFO) (resigns|steps down|ousted|fired)|(share|stock) offering/i],
  ["good", "outlook", new RegExp(`\\b(raises?|lifts?|boosts?|hikes?) ${PROFIT_WORDS}(guidance|outlook|forecast|dividend)`, "i")],
  ["good", "results", /\b(beats?|tops?|topped) (\w+ )?(estimates|expectations|earnings|revenue)|record (revenue|profit|earnings|sales)/i],
  ["good", "analyst", /\bupgrade[ds]?\b/i],
  ["good", "win", /FDA approv|\b(wins?|awarded|secures?|lands?) (\S+ ){0,5}(contract|order|deal)\b/i]
];
const NOT_A_FACT = /\?|\b(could|might|may|would|should|if|despite|predicts?|forecasts)\b/i;

/**
 * Events that headlines clearly report about this company, one per kind, so that
 * ten stories on one downgrade count once. Most headlines report none. The company
 * and the event must share a clause: "PepsiCo Downgraded, Coca-Cola Target Raised".
 */
export function readHeadlines(news, symbol, name) {
  const firstWord = String(name || "").replace(/^the /i, "").split(/[\s,.]+/)[0].toLowerCase();
  const ticker = new RegExp(`\\b${symbol.replace(/[^A-Z0-9]/g, "\\$&")}\\b`);
  const isNamed = (text) =>
    (firstWord.length > 1 && text.toLowerCase().includes(firstWord)) || (symbol.length > 1 && ticker.test(text));
  const events = new Map();
  for (const { title, link, source, publishedAt } of news) {
    if (LAW_FIRM.test(title) || NOT_A_FACT.test(title)) continue;
    for (const clause of title.split(/[,;:|–—]|\s-\s/)) {
      if (!isNamed(clause)) continue;
      const hits = EVENTS.filter(([, , pattern]) => pattern.test(clause));
      if (new Set(hits.map(([tone]) => tone)).size !== 1) continue; // none, or both at once
      const [tone, kind] = hits[0];
      const key = `${tone} ${kind}`;
      if (!events.has(key)) events.set(key, { tone, title, link, source, publishedAt });
    }
  }
  return [...events.values()];
}

function newsPart(events) {
  if (events.length === 0) return null;
  const good = events.filter((event) => event.tone === "good").length;
  const bad = events.length - good;
  return {
    score: Math.max(0, Math.min(100, 50 + HEADLINE_STEP * (good - bad))),
    detail: `Clear news in the last 14 days: ${good} good, ${bad} bad`,
    headlines: [...events].sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "bad" ? -1 : 1)).slice(0, MAX_HEADLINES)
  };
}

export function buildSignal({ fairValue, factorScores, financials, sector, events = [] }) {
  if (!factorScores) return null;
  const found = {
    price: pricePart(fairValue, factorScores),
    quality:
      typeof factorScores.profitability === "number"
        ? { score: factorScores.profitability, detail: "Profit margins, return on equity and free cash flow" }
        : null,
    outlook: outlookPart(factorScores),
    debt: debtPart(financials, sector),
    news: newsPart(events)
  };
  const parts = Object.entries(WEIGHTS).map(([id, weight]) => ({ id, weight, part: found[id] }));
  const used = parts.filter(({ part }) => part);
  if (!found.price || used.length < MIN_PARTS) return null;

  const total = used.reduce((sum, { weight }) => sum + weight, 0);
  const score = toRating(used.reduce((sum, { weight, part }) => sum + weight * part.score, 0) / total);
  // A strong company at a price that is itself a Sell is worth holding, not buying.
  const tooExpensive = score >= BUY && toRating(found.price.score) < SELL;
  return {
    label: score < SELL ? "sell" : score >= BUY && !tooExpensive ? "buy" : "hold",
    tooExpensive,
    score,
    lowConfidence: !fairValue?.available || fairValue.wideSpread || fairValue.usesSales,
    parts: parts.map(({ id, weight, part }) => ({
      id,
      share: part ? Math.round((weight / total) * 100) : 0,
      grade: part ? letterGrade(part.score) : null,
      detail: part?.detail || null,
      headlines: part?.headlines || []
    }))
  };
}
