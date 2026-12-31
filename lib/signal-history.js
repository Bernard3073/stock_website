import { getSignalRows, getTrackedSymbols, saveSignalRows } from "./db";
import { getPeerComparison } from "./stocks";

// Raise this when the weights or cutoffs in signal.js change. Older days are then
// left out, so that a new rule never looks like a stock changing its signal.
const RULES = 1;
const PARALLEL = 3;
const MAX_SYMBOLS = 300;
const SYMBOL = /^[A-Z0-9][A-Z0-9.^=-]{0,14}$/;

const tradingDay = (date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(date);

/** Saves today's signal of every watchlist stock. Running it twice replaces the day. */
export async function recordSignals(date) {
  const day = tradingDay(date);
  const symbols = (await getTrackedSymbols(MAX_SYMBOLS)).filter((symbol) => SYMBOL.test(symbol));
  const queue = [...symbols];
  const rows = [];
  let answered = 0;

  async function work() {
    while (queue.length > 0) {
      const symbol = queue.shift();
      try {
        const { signal, fairValue, companies } = await getPeerComparison(symbol);
        // No peers for a company means Yahoo failed, and the score would be off.
        if (fairValue && companies.length === 0) continue;
        answered += 1;
        if (signal) rows.push({ symbol, day, label: signal.label, score: signal.score, price: fairValue?.price ?? null });
      } catch {
        // Left out for today; the next run picks it up again.
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, work));
  await saveSignalRows(rows, RULES);
  return { day, saved: answered, total: symbols.length };
}

/** Per symbol: when tracking began and each stretch of days with the same signal, oldest first. */
export async function getSignalHistory(symbols) {
  const histories = {};
  for (const { symbol, day, label, score, price } of await getSignalRows(symbols, RULES)) {
    const history = (histories[symbol] ||= { since: day, runs: [] });
    if (history.runs.at(-1)?.label !== label) history.runs.push({ label, from: day, score, price });
  }
  return histories;
}
