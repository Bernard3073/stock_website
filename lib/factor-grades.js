/**
 * Stock ratings computed here from Yahoo data: five factor grades (Valuation,
 * Growth, Profitability, Momentum, EPS Revisions), an overall 1-5 rating, a
 * bull / bear case written from the same numbers, and dividend grades.
 *
 * Every metric is scored 0-100 on a fixed scale (linear between the
 * [value, score] points below) and a factor is the average of its metrics.
 * The scales are the same for every company, not adjusted for its sector.
 */
const SCALES = {
  forwardPE: [[8, 100], [15, 80], [22, 60], [32, 40], [50, 20], [80, 0]],
  trailingPE: [[10, 100], [18, 80], [26, 60], [38, 40], [60, 20], [100, 0]],
  peg: [[0.5, 100], [1, 80], [1.7, 60], [2.5, 40], [4, 20], [6, 0]],
  evToEbitda: [[6, 100], [11, 80], [16, 60], [24, 40], [38, 20], [60, 0]],
  priceToSales: [[1, 100], [3, 80], [6, 60], [10, 40], [18, 20], [30, 0]],
  revenueGrowth: [[-0.15, 0], [0, 30], [0.06, 50], [0.15, 70], [0.3, 90], [0.5, 100]],
  epsGrowth: [[-0.3, 0], [0, 35], [0.1, 55], [0.25, 75], [0.5, 92], [1, 100]],
  grossMargin: [[0, 0], [0.2, 30], [0.35, 50], [0.5, 70], [0.7, 95], [0.8, 100]],
  operatingMargin: [[-0.1, 0], [0, 20], [0.1, 50], [0.2, 72], [0.35, 95], [0.45, 100]],
  netMargin: [[-0.1, 0], [0, 20], [0.08, 50], [0.16, 72], [0.28, 95], [0.35, 100]],
  returnOnEquity: [[-0.1, 0], [0, 20], [0.1, 50], [0.18, 72], [0.3, 95], [0.4, 100]],
  fcfMargin: [[-0.1, 0], [0, 20], [0.08, 50], [0.16, 72], [0.28, 95], [0.35, 100]],
  relativeReturn: [[-0.4, 0], [-0.15, 25], [0, 50], [0.2, 75], [0.6, 100]],
  vsAverage: [[-0.25, 0], [-0.08, 25], [0, 50], [0.1, 75], [0.3, 100]],
  rangePosition: [[0, 0], [1, 100]],
  revisionBreadth: [[-1, 0], [0, 50], [1, 100]],
  estimateChange: [[-0.2, 0], [-0.05, 25], [0, 50], [0.05, 75], [0.2, 100]],
  payout: [[0.3, 100], [0.5, 80], [0.65, 60], [0.8, 35], [1, 10], [1.2, 0]],
  dividendGrowth: [[-0.1, 0], [0, 35], [0.04, 55], [0.08, 75], [0.15, 100]],
  growthStreak: [[0, 10], [3, 45], [5, 65], [9, 100]],
  dividendYield: [[0, 0], [0.01, 25], [0.02, 45], [0.035, 70], [0.05, 90], [0.06, 100]]
};

const MIN_METRICS = 2;

function raw(value) {
  const number = typeof value === "object" && value !== null ? value.raw : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

function interpolate(points, value) {
  if (value <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (value <= x1) {
      const [x0, y0] = points[i - 1];
      return y0 + ((value - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return points[points.length - 1][1];
}

export function letterGrade(score) {
  const cutoffs = [
    [93, "A+"], [86, "A"], [79, "A-"],
    [72, "B+"], [65, "B"], [58, "B-"],
    [51, "C+"], [44, "C"], [37, "C-"],
    [30, "D+"], [22, "D"], [14, "D-"]
  ];
  const hit = cutoffs.find(([min]) => score >= min);
  return hit ? hit[1] : "F";
}

const multiple = (v) => `${v.toFixed(1)}x`;
const percent = (v) => `${(v * 100).toFixed(1)}%`;
const signed = (v) => {
  const rounded = Math.round(v * 1000) / 1000 || 0; // "|| 0" turns -0 into 0
  return `${rounded > 0 ? "+" : ""}${percent(rounded)}`;
};

function metric(id, label, scale, value, format) {
  if (value === null) return null;
  return { id, label, value: format(value), score: interpolate(SCALES[scale], value) };
}

// A valuation multiple means nothing when the company loses money: worst score.
function multipleMetric(id, label, value, isLoss, format = multiple) {
  if (isLoss) return { id, label, value: "Negative", score: 0, isLoss: true };
  return value !== null && value > 0 ? metric(id, label, id, value, format) : null;
}

function ratio(numerator, denominator) {
  return numerator !== null && denominator !== null && denominator > 0
    ? numerator / denominator
    : null;
}

function relativeTo(value, base) {
  const r = ratio(value, base);
  return r === null ? null : r - 1;
}

function buildFactor(id, label, metrics, minMetrics = MIN_METRICS) {
  const available = metrics.filter(Boolean);
  const score =
    available.length >= minMetrics
      ? available.reduce((sum, m) => sum + m.score, 0) / available.length
      : null;
  return { id, label, score, grade: score === null ? null : letterGrade(score), metrics: available };
}

// Scores are internal; the page only needs grades and values.
function publicFactor({ id, label, grade, metrics }) {
  return { id, label, grade, metrics: metrics.map(({ label, value }) => ({ label, value })) };
}

export function ratingLabel(score) {
  if (score >= 4.5) return "Strong Buy";
  if (score >= 3.5) return "Buy";
  if (score >= 2.5) return "Hold";
  if (score >= 1.5) return "Sell";
  return "Strong Sell";
}

const MIN_GRADED_FACTORS = 4;

function buildRating(factors) {
  const graded = factors.filter((f) => f.score !== null);
  if (graded.length < MIN_GRADED_FACTORS) return null;
  const average = graded.reduce((sum, f) => sum + f.score, 0) / graded.length;
  const score = Math.round((1 + average / 25) * 100) / 100;
  return { score, label: ratingLabel(score) };
}

const abs = (text) => text.replace(/^[+-]/, "");

// Sentence for each metric when it is a clear strength or a clear weakness.
const CASE_TEXT = {
  forwardPE: [(v) => `Shares trade at ${v} expected earnings, a low multiple.`, (v) => `Shares trade at ${v} expected earnings, a price that leaves little room for disappointment.`],
  trailingPE: [(v) => `The price is only ${v} the past year's earnings.`, (v) => `The price is ${v} the past year's earnings.`],
  peg: [(v) => `A PEG ratio of ${v} means the price is low relative to expected growth.`, (v) => `A PEG ratio of ${v} means the price is high relative to expected growth.`],
  evToEbitda: [(v) => `Enterprise value is a modest ${v} EBITDA.`, (v) => `Enterprise value is a steep ${v} EBITDA.`],
  priceToSales: [(v) => `Investors pay just ${v} sales.`, (v) => `Investors pay ${v} sales, which assumes strong growth or margins ahead.`],
  revenueGrowth: [(v) => `Revenue grew ${abs(v)} from a year ago in the latest quarter.`, (v) => `Revenue fell ${abs(v)} from a year ago in the latest quarter.`],
  quarterEps: [(v) => `Quarterly earnings per share grew ${abs(v)} from a year ago.`, (v) => `Quarterly earnings per share fell ${abs(v)} from a year ago.`],
  nextYearEps: [(v) => `Analysts expect earnings per share to grow ${abs(v)} next fiscal year.`, (v) => `Analysts expect earnings per share to fall ${abs(v)} next fiscal year.`],
  grossMargin: [(v) => `A ${v} gross margin points to strong pricing power.`, (v) => `A ${v} gross margin leaves little to cover other costs.`],
  operatingMargin: [(v) => `The operating margin is a high ${v}.`, (v) => `The operating margin is a weak ${v}.`],
  netMargin: [(v) => `The company keeps ${v} of revenue as profit.`, (v) => `The net margin is ${v}.`],
  returnOnEquity: [(v) => `Return on equity is a high ${v}.`, (v) => `Return on equity is ${v}.`],
  fcfMargin: [(v) => `Free cash flow is ${v} of revenue, which funds investment and payouts.`, (v) => `Free cash flow is ${v} of revenue.`],
  relativeReturn: [(v) => `The stock beat the S&P 500 by ${abs(v)} over the past year.`, (v) => `The stock trailed the S&P 500 by ${abs(v)} over the past year.`],
  vs200Day: [(v) => `The price is ${abs(v)} above its 200-day average, an uptrend.`, (v) => `The price is ${abs(v)} below its 200-day average, a downtrend.`],
  vs50Day: [(v) => `The price is ${abs(v)} above its 50-day average.`, (v) => `The price is ${abs(v)} below its 50-day average.`],
  rangePosition: [() => "The stock is close to its 52-week high.", () => "The stock is close to its 52-week low."],
  revisionBreadth: [(v) => `Analysts are raising earnings estimates: ${v} in the last 30 days.`, (v) => `Analysts are cutting earnings estimates: ${v} in the last 30 days.`],
  thisYearEstimate: [(v) => `This year's earnings estimate has risen ${abs(v)} in 90 days.`, (v) => `This year's earnings estimate has dropped ${abs(v)} in 90 days.`],
  nextYearEstimate: [(v) => `Next year's earnings estimate has risen ${abs(v)} in 90 days.`, (v) => `Next year's earnings estimate has dropped ${abs(v)} in 90 days.`]
};
const LOSS_TEXT = {
  forwardPE: "Analysts expect the company to lose money over the next year.",
  trailingPE: "The company lost money over the past year.",
  evToEbitda: "The business loses money even before interest, taxes and depreciation."
};
const STRONG = 78;
const WEAK = 22;
const MAX_POINTS = 4;

/** Up to four points per side: the most extreme metric of each factor first. */
function buildCase(factors, extras) {
  const pick = (matches, rank, textIndex) => {
    const perFactor = factors.map((f) =>
      f.metrics.filter((m) => matches(m.score)).sort((a, b) => rank(b.score) - rank(a.score))
    );
    const ordered = [];
    for (let round = 0; round < 2; round++) {
      for (const list of perFactor) if (list[round]) ordered.push(list[round]);
    }
    return ordered.map((m) => (m.isLoss ? LOSS_TEXT[m.id] : CASE_TEXT[m.id][textIndex](m.value)));
  };
  return {
    bull: [...extras.bull, ...pick((s) => s >= STRONG, (s) => s, 0)].slice(0, MAX_POINTS),
    bear: [...extras.bear, ...pick((s) => s <= WEAK, (s) => -s, 1)].slice(0, MAX_POINTS)
  };
}

/** @returns {{factors, rating, thesis}|null} null when the symbol is not a graded equity */
export function buildRatings(payload) {
  const result = payload?.quoteSummary?.result?.[0];
  if (!result || result.quoteType?.quoteType !== "EQUITY") return null;

  const fin = result.financialData || {};
  const stats = result.defaultKeyStatistics || {};
  const detail = result.summaryDetail || {};
  const trends = result.earningsTrend?.trend || [];
  const thisYear = trends.find((t) => t.period === "0y");
  const nextYear = trends.find((t) => t.period === "+1y");

  // Foreign filers (e.g. TSM) report in another currency than they trade in, so
  // Yahoo's price-to-revenue style ratios mix the two and are unusable.
  const sameCurrency =
    !fin.financialCurrency || !detail.currency || fin.financialCurrency === detail.currency;

  const ebitda = raw(fin.ebitda);
  const trailingEps = raw(stats.trailingEps);
  const forwardEps = raw(stats.forwardEps);
  // Yahoo reports 0 instead of omitting gross margin for banks.
  const grossMargin = raw(fin.grossMargins) || null;
  const price = raw(fin.currentPrice);
  const low = raw(detail.fiftyTwoWeekLow);
  const high = raw(detail.fiftyTwoWeekHigh);
  const yearChange = raw(stats["52WeekChange"]);
  const marketChange = raw(stats.SandP52WeekChange);

  const nextYearEps = raw(nextYear?.epsTrend?.current);
  const thisYearEps = raw(thisYear?.epsTrend?.current);
  const nextYearGrowth =
    nextYearEps !== null && thisYearEps !== null && thisYearEps > 0
      ? nextYearEps / thisYearEps - 1
      : null;

  const revisions = [thisYear, nextYear].map((t) => t?.epsRevisions || {});
  const up = revisions.reduce((sum, r) => sum + (raw(r.upLast30days) || 0), 0);
  const down = revisions.reduce((sum, r) => sum + (raw(r.downLast30days) || 0), 0);

  const estimateChange = (t) => {
    const current = raw(t?.epsTrend?.current);
    const before = raw(t?.epsTrend?.["90daysAgo"]);
    return current !== null && before ? (current - before) / Math.abs(before) : null;
  };

  const factors = [
    buildFactor("valuation", "Valuation", [
      multipleMetric("forwardPE", "Forward P/E", raw(detail.forwardPE), forwardEps !== null && forwardEps < 0),
      multipleMetric("trailingPE", "Trailing P/E", raw(detail.trailingPE), trailingEps !== null && trailingEps < 0),
      multipleMetric("peg", "PEG", raw(stats.pegRatio), false, (v) => v.toFixed(2)),
      sameCurrency
        ? multipleMetric("evToEbitda", "EV/EBITDA", raw(stats.enterpriseToEbitda), ebitda !== null && ebitda < 0)
        : null,
      sameCurrency
        ? multipleMetric("priceToSales", "Price/Sales", raw(detail.priceToSalesTrailing12Months), false)
        : null
    ]),
    buildFactor("growth", "Growth", [
      metric("revenueGrowth", "Revenue, YoY", "revenueGrowth", raw(fin.revenueGrowth), signed),
      metric("quarterEps", "Quarterly EPS, YoY", "epsGrowth", raw(fin.earningsGrowth), signed),
      metric("nextYearEps", "Next-year EPS estimate", "epsGrowth", nextYearGrowth, signed)
    ]),
    buildFactor("profitability", "Profitability", [
      metric("grossMargin", "Gross margin", "grossMargin", grossMargin, percent),
      metric("operatingMargin", "Operating margin", "operatingMargin", raw(fin.operatingMargins), percent),
      metric("netMargin", "Net margin", "netMargin", raw(fin.profitMargins), percent),
      metric("returnOnEquity", "Return on equity", "returnOnEquity", raw(fin.returnOnEquity), percent),
      metric("fcfMargin", "Free cash flow margin", "fcfMargin", ratio(raw(fin.freeCashflow), raw(fin.totalRevenue)), percent)
    ]),
    buildFactor("momentum", "Momentum", [
      metric(
        "relativeReturn",
        "1-year return vs S&P 500",
        "relativeReturn",
        yearChange !== null && marketChange !== null ? yearChange - marketChange : null,
        (v) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)} pts`
      ),
      metric("vs200Day", "vs 200-day average", "vsAverage", relativeTo(price, raw(detail.twoHundredDayAverage)), signed),
      metric("vs50Day", "vs 50-day average", "vsAverage", relativeTo(price, raw(detail.fiftyDayAverage)), signed),
      metric(
        "rangePosition",
        "Position in 52-week range",
        "rangePosition",
        price !== null && low !== null && high !== null && high > low
          ? Math.max(0, Math.min(1, (price - low) / (high - low)))
          : null,
        (v) => `${Math.round(v * 100)}%`
      )
    ]),
    buildFactor("revisions", "EPS Revisions", [
      up + down > 0
        ? metric("revisionBreadth", "Revisions, last 30 days", "revisionBreadth", (up - down) / (up + down), () => `${up} up, ${down} down`)
        : null,
      metric("thisYearEstimate", "This-year estimate, 90 days", "estimateChange", estimateChange(thisYear), signed),
      metric("nextYearEstimate", "Next-year estimate, 90 days", "estimateChange", estimateChange(nextYear), signed)
    ])
  ];

  const extras = { bull: [], bear: [] };
  const target = relativeTo(raw(fin.targetMeanPrice), price);
  if (target !== null && target >= 0.2) {
    extras.bull.push(`The average analyst price target is ${percent(target)} above the current price.`);
  } else if (target !== null && target <= -0.05) {
    extras.bear.push(`The average analyst price target is ${percent(-target)} below the current price.`);
  }
  const shortInterest = raw(stats.shortPercentOfFloat);
  if (shortInterest !== null && shortInterest >= 0.1) {
    extras.bear.push(`${percent(shortInterest)} of the tradable shares are sold short, a sign many traders expect a fall.`);
  }

  return {
    factors: factors.map(publicFactor),
    scores: Object.fromEntries(factors.map((f) => [f.id, f.score])),
    rating: buildRating(factors),
    thesis: buildCase(factors, extras)
  };
}

/**
 * Dividend facts and grades. `dividends` is Yahoo's split-adjusted payment list
 * ({ amount, date in seconds }), oldest first. Null when nothing is paid.
 */
export function buildDividends(payload, dividends, now = new Date()) {
  const result = payload?.quoteSummary?.result?.[0];
  if (!result || !Array.isArray(dividends) || dividends.length === 0) return null;
  const fin = result.financialData || {};
  const detail = result.summaryDetail || {};
  const stats = result.defaultKeyStatistics || {};

  const thisYear = now.getUTCFullYear();
  const yearAgo = now.getTime() / 1000 - 366 * 86400;
  if (!dividends.some((d) => d.date > yearAgo)) return null; // stopped paying

  const totals = new Map();
  for (const { amount, date } of dividends) {
    const year = new Date(date * 1000).getUTCFullYear();
    totals.set(year, (totals.get(year) || 0) + amount);
  }
  // The first year in the window is usually partial, so leave it out.
  const firstYear = Math.min(...totals.keys());
  const years = [...totals.keys()].filter((y) => y > firstYear || totals.size === 1).sort((a, b) => a - b);
  const annual = years.map((year) => ({
    year,
    amount: Math.round(totals.get(year) * 10000) / 10000,
    partial: year === thisYear
  }));

  const full = annual.filter((y) => !y.partial);
  const last = full[full.length - 1];
  const growthOver = (span) => {
    const base = full.find((y) => last && y.year === last.year - span);
    return base && base.amount > 0 ? (last.amount / base.amount) ** (1 / span) - 1 : null;
  };
  let streak = 0;
  for (let i = full.length - 1; i > 0 && full[i].amount > full[i - 1].amount * 1.001; i--) streak++;

  const rate = raw(detail.dividendRate);
  const dividendYield = raw(detail.dividendYield) ?? raw(detail.trailingAnnualDividendYield);
  const sameCurrency = !fin.financialCurrency || fin.financialCurrency === detail.currency;
  const shares = raw(stats.impliedSharesOutstanding) ?? raw(stats.sharesOutstanding);
  const cashPayout =
    sameCurrency && rate !== null && shares !== null ? ratio(rate * shares, raw(fin.freeCashflow)) : null;
  const averageYield = raw(detail.fiveYearAvgDividendYield);
  const isEquity = result.quoteType?.quoteType === "EQUITY";

  const factors = isEquity
    ? [
        buildFactor("safety", "Safety", [
          metric("payout", "Share of earnings paid out", "payout", raw(detail.payoutRatio) || null, percent),
          metric("cashPayout", "Share of free cash flow paid out", "payout", cashPayout, percent)
        ], 1),
        buildFactor("dividendGrowth", "Growth", [
          metric("growth1", `Growth in ${last?.year ?? "last year"}`, "dividendGrowth", growthOver(1), signed),
          metric("growth5", "5-year growth per year", "dividendGrowth", growthOver(5), signed),
          full.length > 1
            ? metric("streak", "Years of increases in a row", "growthStreak", streak, (v) =>
                v === full.length - 1 ? `${v}+` : String(v)
              )
            : null
        ]),
        buildFactor("yield", "Yield", [
          metric("yield", "Dividend yield", "dividendYield", dividendYield, (v) => `${(v * 100).toFixed(2)}%`)
        ], 1)
      ].map(publicFactor)
    : null;

  return {
    yield: dividendYield,
    rate,
    averageYield: averageYield === null ? null : averageYield / 100,
    exDate: result.calendarEvents?.exDividendDate?.fmt ?? null,
    payDate: result.calendarEvents?.dividendDate?.fmt ?? null,
    lastPayment: dividends[dividends.length - 1].amount,
    annual,
    factors
  };
}

/** Next report date plus analyst estimates for the coming quarters and years. */
export function buildEarningsOutlook(payload) {
  const result = payload?.quoteSummary?.result?.[0];
  if (!result) return null;
  const labels = { "0q": "This quarter", "+1q": "Next quarter", "0y": "This year", "+1y": "Next year" };
  const estimates = (result.earningsTrend?.trend || [])
    .filter((t) => labels[t.period])
    .map((t) => ({
      period: labels[t.period],
      endDate: t.endDate || null,
      eps: raw(t.earningsEstimate?.avg),
      epsLow: raw(t.earningsEstimate?.low),
      epsHigh: raw(t.earningsEstimate?.high),
      epsYearAgo: raw(t.earningsEstimate?.yearAgoEps),
      revenue: raw(t.revenueEstimate?.avg),
      revenueGrowth: raw(t.revenueEstimate?.growth),
      revenueCurrency: t.revenueEstimate?.revenueCurrency || "USD",
      analysts: raw(t.earningsEstimate?.numberOfAnalysts),
      up: raw(t.epsRevisions?.upLast30days),
      down: raw(t.epsRevisions?.downLast30days)
    }))
    .filter((t) => t.eps !== null || t.revenue !== null);

  const calendar = result.calendarEvents?.earnings;
  const nextDate = calendar?.earningsDate?.[0]?.fmt || null;
  if (estimates.length === 0 && !nextDate) return null;
  return { nextDate, isEstimate: Boolean(calendar?.isEarningsDateEstimate), estimates };
}
