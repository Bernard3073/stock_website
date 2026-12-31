import { handleSchedule } from "@vercel/schedules";

export const maxDuration = 300;

// Private: vercel.json makes this a schedule-only function without a public URL.
export const POST = handleSchedule(async ({ scheduledAt }) => {
  // Loaded here because the database address is not available while building.
  const { recordSignals } = await import("../../../lib/signal-history");
  const { day, saved, total } = await recordSignals(scheduledAt);
  console.log(`Signal history ${day}: saved ${saved} of ${total}`);
  if (saved < total / 2) throw new Error("Most signals could not be saved");
});
