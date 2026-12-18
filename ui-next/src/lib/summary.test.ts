import { describe, expect, test } from "bun:test";
import { hourlySegments, timelineSeries, topItems } from "./summaryData";

describe("topItems", () => {
  test("slices to n", () => expect(topItems([1, 2, 3], 2)).toEqual([1, 2]));
  test("handles zero", () => expect(topItems([1, 2, 3], 0)).toEqual([]));
});

describe("timelineSeries", () => {
  test("sums seconds per project/day", () => {
    const result = timelineSeries([
      { date: "2026-01-01T00:00:00Z", projects: [{ name: "a", duration: 120 }] },
      { date: "2026-01-02T00:00:00Z", projects: [{ name: "b", duration: 60 }, { name: "a", duration: 60 }] },
    ]);
    expect(result.series.find((s) => s.name === "a")?.data).toEqual([120, 60]);
    expect(result.series.find((s) => s.name === "b")?.data).toEqual([0, 60]);
  });
});

describe("hourlySegments", () => {
  test("converts nanoseconds to milliseconds", () => {
    const segs = hourlySegments([{ project: "p", items: [{ from_time: "2026-01-01T10:00:00Z", duration: 60_000_000_000, entity: "a.ts" }] }]);
    expect(segs[0].start).toBe(Date.parse("2026-01-01T10:00:00Z"));
    expect(segs[0].end - segs[0].start).toBe(60_000);
  });
  test("guards negative widths", () => {
    const segs = hourlySegments([{ project: "p", items: [{ from_time: "2026-01-01T10:00:00Z", duration: -5_000_000_000, entity: "a.ts" }] }]);
    expect(segs[0].end).toBe(segs[0].start);
    expect(segs[0].duration).toBe(0);
  });
});
