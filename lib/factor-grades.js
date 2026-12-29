/**
 * Factor grades (Valuation, Growth, Profitability, Momentum, Revisions) in the
 * style of Seeking Alpha's factor grades, computed here from Yahoo data.
 *
 * Every metric is scored 0-100 on a fixed scale (linear between the
 * [value, score] points below) and a factor is the average of its metrics.
 * The scales are absolute, NOT sector-relative like Seeking Alpha's.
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
  estimateChange: [[-0.2, 0], [-0.05, 25], [0, 50], [0.05, 75], [0.2, 100]]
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

function metric(label, scale, value, format) {
  if (value === null) return null;
  return { label, value: format(value), score: interpolate(SCALES[scale], value) };
}

// A valuation multiple means nothing when the company loses money: worst score.
function multipleMetric(label, scale, value, isLoss, format = multiple) {
  if (isLoss) return { label, value: "Negative", score: 0 };
  return value !== null && value > 0 ? metric(label, scale, value, format) : null;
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

function buildFactor(id, label, metrics) {
  const available = metrics.filter(Boolean);
  if (available.length < MIN_METRICS) {
    return { id, label, grade: null, metrics: available.map(({ label, value }) => ({ label, value })) };
  }
  const score = available.reduce((sum, m) => sum + m.score, 0) / available.length;
  return {
    id,
    label,
    grade: letterGrade(score),
    metrics: available.map(({ label, value }) => ({ label, value }))
  };
}

/** @returns {Array|null} five factors, or null when the symbol is not a graded equity */
export function buildFactorGrades(payload) {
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

  return [
    buildFactor("valuation", "Valuation", [
      multipleMetric("Forward P/E", "forwardPE", raw(detail.forwardPE), forwardEps !== null && forwardEps < 0),
      multipleMetric("Trailing P/E", "trailingPE", raw(detail.trailingPE), trailingEps !== null && trailingEps < 0),
      multipleMetric("PEG", "peg", raw(stats.pegRatio), false, (v) => v.toFixed(2)),
      sameCurrency
        ? multipleMetric("EV/EBITDA", "evToEbitda", raw(stats.enterpriseToEbitda), ebitda !== null && ebitda < 0)
        : null,
      sameCurrency
        ? multipleMetric("Price/Sales", "priceToSales", raw(detail.priceToSalesTrailing12Months), false)
        : null
    ]),
    buildFactor("growth", "Growth", [
      metric("Revenue, YoY", "revenueGrowth", raw(fin.revenueGrowth), signed),
      metric("Quarterly EPS, YoY", "epsGrowth", raw(fin.earningsGrowth), signed),
      metric("Next-year EPS estimate", "epsGrowth", nextYearGrowth, signed)
    ]),
    buildFactor("profitability", "Profitability", [
      metric("Gross margin", "grossMargin", grossMargin, percent),
      metric("Operating margin", "operatingMargin", raw(fin.operatingMargins), percent),
      metric("Net margin", "netMargin", raw(fin.profitMargins), percent),
      metric("Return on equity", "returnOnEquity", raw(fin.returnOnEquity), percent),
      metric("Free cash flow margin", "fcfMargin", ratio(raw(fin.freeCashflow), raw(fin.totalRevenue)), percent)
    ]),
    buildFactor("momentum", "Momentum", [
      metric(
        "1-year return vs S&P 500",
        "relativeReturn",
        yearChange !== null && marketChange !== null ? yearChange - marketChange : null,
        (v) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)} pts`
      ),
      metric("vs 200-day average", "vsAverage", relativeTo(price, raw(detail.twoHundredDayAverage)), signed),
      metric("vs 50-day average", "vsAverage", relativeTo(price, raw(detail.fiftyDayAverage)), signed),
      metric(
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
        ? metric("Revisions, last 30 days", "revisionBreadth", (up - down) / (up + down), () => `${up} up, ${down} down`)
        : null,
      metric("This-year estimate, 90 days", "estimateChange", estimateChange(thisYear), signed),
      metric("Next-year estimate, 90 days", "estimateChange", estimateChange(nextYear), signed)
    ])
  ];
}
