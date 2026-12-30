import { fetchCalendar } from "@/lib/calendar-feed";

// Reads a calendar by its private link. Browsers can't fetch those themselves, and the link is never logged or kept here.
export async function POST(req: Request) {
  try {
    const { url } = (await req.json()) as { url?: string };
    if (typeof url !== "string" || !url || url.length > 2000) throw new Error("Paste the calendar's private link.");
    return Response.json(await fetchCalendar(url));
  } catch (e) {
    const slow = e instanceof Error && e.name === "TimeoutError";
    const lost = e instanceof TypeError;
    return Response.json({ error: slow || lost ? "That calendar couldn't be reached. Check the link and your internet." : e instanceof Error ? e.message : "That calendar couldn't be read." }, { status: 400 });
  }
}
