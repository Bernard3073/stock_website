import { getServerSession } from "next-auth/next";
import { authOptions } from "../../lib/auth-options";
import { getWatchlist } from "../../lib/db";
import { getSignalHistory } from "../../lib/signal-history";

/** Signal changes of the signed-in user's watchlist, or of one `symbol`. */
export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ message: "Method not allowed" });
  }
  response.setHeader("Cache-Control", "private, no-store");
  const session = await getServerSession(request, response, authOptions);
  const userId = session?.user?.id;
  if (!userId) return response.status(401).json({ message: "Sign in to see signal history." });
  try {
    const { symbol } = request.query;
    const symbols = typeof symbol === "string" ? [symbol] : (await getWatchlist(userId)).map((item) => item.symbol);
    return response.status(200).json({ histories: await getSignalHistory(symbols) });
  } catch {
    return response.status(500).json({ message: "Signal history is unavailable right now." });
  }
}
