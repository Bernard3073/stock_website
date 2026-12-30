import { getSparks } from "../../lib/spark";

const SYMBOL = /^[A-Z0-9.^=-]{1,15}$/;
const MAX_SYMBOLS = 80;

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ message: "Method not allowed" });
  }

  const raw = typeof request.query.symbols === "string" ? request.query.symbols : "";
  const symbols = [...new Set(raw.split(","))].filter((s) => SYMBOL.test(s)).slice(0, MAX_SYMBOLS);
  if (symbols.length === 0) {
    return response.status(400).json({ message: "Pass at least one valid symbol." });
  }

  const sparks = await getSparks(symbols);
  if (Object.keys(sparks).length > 0) {
    response.setHeader("Cache-Control", "s-maxage=120, stale-while-revalidate=600");
  }
  return response.status(200).json({ sparks });
}
