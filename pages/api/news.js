import { normalizeLang } from "../../lib/lang";
import { fetchNewsForStocks } from "../../lib/stocks";

/** Board headlines in another language, for switching without reloading the page. */
export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ message: "Method not allowed" });
  }
  const symbols = String(request.query.symbols || "")
    .split(",")
    .filter((symbol) => /^[A-Z0-9.^=-]{1,15}$/.test(symbol))
    .slice(0, 6);
  if (symbols.length === 0) return response.status(400).json({ message: "Pass valid symbols." });

  const news = await fetchNewsForStocks(symbols.map((symbol) => ({ symbol })), normalizeLang(request.query.lang));
  response.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=1800");
  return response.status(200).json({ news });
}
