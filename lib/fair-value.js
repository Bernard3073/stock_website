/**
 * Estimated fair value and a reasonable buy range. Up to three independent
 * estimates are made and the middle one is used, so one outlier cannot set it.
 * Companies without expected profits are compared with peers on sales instead of
 * earnings, which is rougher, so those ranges are always marked low confidence.
 * The buy range sits 10-25% below fair value, as a margin for being wrong.
 */
const RANGE_LOW = 0.75;
const RANGE_HIGH = 0.9;
const TARGET_DISCOUNT = 1.1; // analyst targets are for 12 months from now
const MAX_PE = 30; // a past P/E of 80 is not a reasonable anchor
const MAX_PS = 10; // likewise for price / sales
const MIN_PEERS = 3;
const MIN_HISTORY = 3;
const MIN_ANALYSTS = 3;
const WIDE_SPREAD = 1.75; // show the range, flagged low confidence
const MAX_SPREAD = 2.5; // no single range would be honest

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const isPositive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;

export function estimateFairValue({
  price,
  forwardPE,
  trailingPE,
  priceToSales,
  targetMedian,
  analysts,
  peerPEs = [],
  peerSales = [],
  pastPEs = []
}) {
  if (!isPositive(price)) return null;
  const methods = [];

  // Earnings per share come from price / P/E, so they are in the trading currency
  // even when the company reports in another one.
  const peers = peerPEs.filter(isPositive);
  if (isPositive(forwardPE) && peers.length >= MIN_PEERS) {
    const typical = median(peers);
    const used = Math.min(typical, MAX_PE);
    methods.push({
      label: "Priced like its peers",
      detail: `${used.toFixed(1)}x expected earnings, ${
        typical > MAX_PE ? `capped from the peer median of ${typical.toFixed(1)}x` : "the peer median"
      }`,
      value: (price / forwardPE) * used
    });
  }

  const salesPeers = peerSales.filter(isPositive);
  const usesSales = !isPositive(forwardPE) && isPositive(priceToSales) && salesPeers.length >= MIN_PEERS;
  if (usesSales) {
    const typical = median(salesPeers);
    const used = Math.min(typical, MAX_PS);
    methods.push({
      label: "Priced like its peers, on sales",
      detail: `${used.toFixed(1)}x sales, ${
        typical > MAX_PS ? `capped from the peer median of ${typical.toFixed(1)}x` : "the peer median"
      }. Used because no profit is expected`,
      value: (price / priceToSales) * used
    });
  }

  const past = pastPEs.filter(isPositive);
  if (isPositive(trailingPE) && past.length >= MIN_HISTORY) {
    const typical = median(past);
    const used = Math.min(typical, MAX_PE);
    methods.push({
      label: "Priced like its own past",
      detail: `${used.toFixed(1)}x past-year earnings, ${
        typical > MAX_PE ? `capped from its usual ${typical.toFixed(1)}x` : "its usual level in recent years"
      }`,
      value: (price / trailingPE) * used
    });
  }

  if (isPositive(targetMedian) && analysts >= MIN_ANALYSTS) {
    methods.push({
      label: "Analyst price targets",
      detail: `Median of ${analysts} analysts, less 10% because targets look a year ahead`,
      value: targetMedian / TARGET_DISCOUNT
    });
  }

  if (methods.length < 2) return { available: false, reason: "data", price, methods };

  const values = methods.map((m) => m.value);
  const spread = Math.max(...values) / Math.min(...values);
  if (spread > MAX_SPREAD) return { available: false, reason: "disagree", price, methods };

  const fairValue = median(values);
  const low = fairValue * RANGE_LOW;
  const high = fairValue * RANGE_HIGH;
  let position = "above";
  if (price < low) position = "below";
  else if (price <= high) position = "inside";
  else if (price <= fairValue) position = "near";

  return {
    available: true,
    price,
    fairValue,
    low,
    high,
    position,
    wideSpread: spread > WIDE_SPREAD,
    usesSales,
    methods
  };
}

const SELL_ABOVE = 1.2;

/**
 * Where the price sits against the estimate: "buy" at or under the top of the buy
 * range, "sell" more than 20% above fair value, "hold" between, "none" without a range.
 */
export function getPriceSignal(estimate) {
  if (!estimate?.available) return "none";
  if (estimate.price <= estimate.high) return "buy";
  return estimate.price > estimate.fairValue * SELL_ABOVE ? "sell" : "hold";
}
