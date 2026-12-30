import { describe as d, expect, it } from "vitest";
import { fromZone, inZone, nextRun, runsOn } from "./schedule";

d("nextRun", () => {
  it("daily: later today, else tomorrow", () => {
    expect(nextRun({ kind: "daily", time: "08:00" }, new Date(2026, 9, 13, 7, 0)).getHours()).toBe(8);
    const n = nextRun({ kind: "daily", time: "08:00" }, new Date(2026, 9, 13, 9, 0));
    expect([n.getDate(), n.getHours()]).toEqual([14, 8]);
  });
  it("weekdays skip the weekend", () => {
    const fri = new Date(2026, 9, 16, 9, 0); // Friday
    expect(nextRun({ kind: "daily", time: "08:00", weekdaysOnly: true }, fri).getDay()).toBe(1);
  });
  it("hourly steps", () => {
    const n = nextRun({ kind: "hourly", every: 6 }, new Date(Date.UTC(2026, 9, 13, 5, 30)));
    expect(n.getTime() % (6 * 3_600_000)).toBe(0);
    expect(n > new Date(Date.UTC(2026, 9, 13, 5, 30))).toBe(true);
  });
});

d("the calendar", () => {
  it("knows weekly, monthly and one-time things", () => {
    expect(runsOn({ kind: "weekly", day: 3, time: "09:00" }, "2026-12-30")).toBe(true); // a Wednesday
    expect(runsOn({ kind: "monthly", date: 31, time: "09:00" }, "2027-02-28")).toBe(true);
    expect(runsOn({ kind: "monthly", date: 31, time: "09:00" }, "2027-02-27")).toBe(false);
    expect(nextRun({ kind: "monthly", date: 1, time: "09:00" }, new Date(2026, 11, 30, 10)).getMonth()).toBe(0);
    expect(runsOn({ kind: "once", day: "2026-12-31", time: "09:00" }, "2027-01-31")).toBe(false);
  });
  it("keeps 8:00 at 8:00 in another time zone, clock changes included", () => {
    expect(fromZone("2026-12-30", "08:00", "America/New_York").toISOString()).toBe("2026-12-30T13:00:00.000Z");
    expect(fromZone("2026-07-01", "08:00", "America/New_York").toISOString()).toBe("2026-07-01T12:00:00.000Z");
    expect(inZone(new Date("2026-12-30T23:30:00Z"), "Asia/Tokyo")).toEqual({ day: "2026-12-31", time: "08:30" });
    expect(nextRun({ kind: "daily", time: "08:00" }, new Date("2027-03-14T06:00:00Z"), "America/New_York").toISOString()).toBe("2027-03-14T12:00:00.000Z");
  });
});
