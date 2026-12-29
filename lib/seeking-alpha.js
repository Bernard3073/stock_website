/**
 * Links to Seeking Alpha's own pages for a Yahoo symbol. We only link: their
 * terms do not allow republishing articles, ratings or the RSS feed publicly.
 */
function toSeekingAlphaSymbol(symbol) {
  if (/^[A-Z]+$/.test(symbol)) return symbol;
  // Share classes: Yahoo BRK-B is Seeking Alpha BRK.B
  if (/^[A-Z]+-[A-Z]$/.test(symbol)) return symbol.replace("-", ".");
  // Toronto listings: Yahoo SHOP.TO is Seeking Alpha SHOP:CA
  if (/^[A-Z]+\.TO$/.test(symbol)) return symbol.replace(".TO", ":CA");
  return null; // indices, futures, crypto and other exchanges
}

export function getSeekingAlphaLinks(symbol, isEquity) {
  const saSymbol = toSeekingAlphaSymbol(symbol || "");
  if (!saSymbol) return [];
  const base = `https://seekingalpha.com/symbol/${saSymbol}`;
  const links = [
    { label: "Overview", href: base },
    { label: "Analysis articles", href: `${base}/analysis` }
  ];
  if (isEquity) {
    links.push(
      { label: "Quant rating", href: `${base}/ratings/quant-ratings` },
      { label: "Earnings", href: `${base}/earnings` }
    );
  }
  return links;
}
