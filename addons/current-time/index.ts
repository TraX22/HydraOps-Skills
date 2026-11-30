import { z } from "zod";

// One tool: the current date and time. It reads the computer's clock and nothing else,
// which is why addon.json calls it "neutral".
export const currentTime = {
  name: "current_time",
  description:
    "Returns the current date and time. Use it when the user asks what day or time it is, or when a task depends on 'now', 'today' or 'this week'.",
  schema: z.object({
    timezone: z
      .string()
      .optional()
      .describe("An IANA timezone such as 'Europe/Madrid' or 'America/Argentina/Buenos_Aires'. Without it, the computer's own timezone."),
  }),
  execute: async ({ timezone }: { timezone?: string }) => {
    const now = new Date();
    const zone = timezone?.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      const text = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "long", timeZone: zone }).format(now);
      return `${text} (${zone}). UTC: ${now.toISOString()}`;
    } catch {
      return `'${timezone}' is not a timezone this computer knows. UTC: ${now.toISOString()}`;
    }
  },
};
