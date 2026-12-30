import { getPriceSignal } from "./fair-value";

const SIGNALS = { buy: "Buy", hold: "Hold", sell: "Sell" };
const money = (value) => `$${value.toFixed(2)}`;

function describe({ symbol, name, price, estimate, rating }) {
  const parts = [name && name !== symbol ? `${symbol} (${name})` : symbol];
  const latest = estimate?.price ?? price;
  if (Number.isFinite(latest)) parts.push(money(latest));
  if (rating) parts.push(`rating ${rating.score.toFixed(2)}`);
  if (estimate?.available) {
    parts.push(`buy range ${money(estimate.low)} to ${money(estimate.high)}`);
    parts.push(`signal ${SIGNALS[getPriceSignal(estimate)]}`);
    if (estimate.wideSpread || estimate.usesSales) parts.push("low confidence");
  } else {
    parts.push("no buy range");
  }
  return parts.join(", ");
}

/** The text a reader pastes into claude.ai to have their watchlist reviewed. */
export function buildClaudePrompt(stocks, lang, date = new Date()) {
  const day = date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return `Review my stock watchlist as a group, then suggest other stocks to research. I am not a finance professional, so use plain words.

1. Analysis: the main strengths and the main risks, which stocks depend on the same customers, spending or interest rates, and which sectors are missing. Name the stocks.
2. Ideas: 8 stocks listed on a US exchange that I do not have, from at least four sectors, that would fill a gap or are stronger than something similar in my list. No funds. For each one, give the ticker, the reason, the main risk, and whether its current price looks reasonable.

Search the web for current prices and recent news where it matters, and say so when you could not check something.

About the data below:
- Prices are from ${day}.
- The rating runs from 1 (strong sell) to 5 (strong buy). The website I use calculates it, along with the buy range and signal, from Yahoo Finance figures. They are rough estimates, so question them and tell me where you disagree.
- "No buy range" means the site could not make an estimate, or the symbol is a fund.
- It does not show how much of each stock I own.

My watchlist (${stocks.length}):
${stocks.map((stock) => `- ${describe(stock)}`).join("\n")}
${lang === "zh-TW" ? "\nPlease reply in Traditional Chinese as used in Taiwan.\n" : ""}`;
}
