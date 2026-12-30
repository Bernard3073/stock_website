import { normalizeLang } from "../../lib/lang";
import { getPeerComparison } from "../../lib/stocks";

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ message: "Method not allowed" });
  }
  const symbol = typeof request.query.symbol === "string" ? request.query.symbol : "";
  if (!/^[A-Z0-9.^=-]{1,15}$/.test(symbol)) {
    return response.status(400).json({ message: "Pass a valid symbol." });
  }
  try {
    const comparison = await getPeerComparison(symbol, normalizeLang(request.query.lang));
    // A stock without peers usually means Yahoo failed briefly, so do not keep that answer.
    const looksIncomplete = comparison.fairValue && comparison.companies.length === 0;
    response.setHeader(
      "Cache-Control",
      looksIncomplete ? "no-store" : "s-maxage=1800, stale-while-revalidate=7200"
    );
    return response.status(200).json(comparison);
  } catch {
    return response.status(502).json({ message: "Peer data is unavailable right now." });
  }
}
