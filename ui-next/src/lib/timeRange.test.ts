import { describe, expect, test } from "bun:test";
import { buildSummaryUrl, canShift, shiftedRange } from "./timeRange";

describe("shiftedRange", () => {
  test("week backwards", () => expect(shiftedRange("2026-12-14", "2026-12-21", "week", -1)).toEqual({ from: "2026-12-07", to: "2026-12-14" }));
  test("today backwards", () => expect(shiftedRange("2026-12-15", "2026-12-16", "today", -1)).toEqual({ from: "2026-12-14", to: "2026-12-15" }));
  test("any never shifts", () => expect(shiftedRange("2026-12-15", "2026-12-16", "any", -1)).toBeNull());
  test("custom whole months step by month", () => expect(shiftedRange("2026-01-01", "2026-04-01", null, -1)).toEqual({ from: "2025-10-01", to: "2026-01-01" }));
  test("custom days step by length", () => expect(shiftedRange("2026-03-05", "2026-03-15", null, 1)).toEqual({ from: "2026-03-15", to: "2026-03-25" }));
});

describe("canShift", () => {
  test("last_7_days next only if from <= today", () => {
    expect(canShift("2026-01-01", "2026-01-08", "last_7_days", 1, "2026-01-10")).toBe(true);
    expect(canShift("2026-01-05", "2026-01-12", "last_7_days", 1, "2026-01-10")).toBe(false);
  });
});

describe("buildSummaryUrl", () => {
  test("preserves unrelated filters", () => {
    const url = buildSummaryUrl(new URLSearchParams("project=foo&interval=today"), { interval: "last_30_days" });
    expect(url.get("project")).toBe("foo");
    expect(url.get("interval")).toBe("last_30_days");
  });
  test("interval removes start/from/to", () => {
    const url = buildSummaryUrl(new URLSearchParams("start=week&from=2026-01-01&to=2026-01-02"), { interval: "last_30_days" });
    expect(url.get("start")).toBeNull();
    expect(url.get("from")).toBeNull();
    expect(url.get("to")).toBeNull();
    expect(url.get("interval")).toBe("last_30_days");
  });
  test("custom range removes interval", () => {
    const url = buildSummaryUrl(new URLSearchParams("interval=today&project=foo"), { from: "2026-01-01", to: "2026-01-10" });
    expect(url.get("interval")).toBeNull();
    expect(url.get("from")).toBe("2026-01-01");
    expect(url.get("to")).toBe("2026-01-10");
    expect(url.get("project")).toBe("foo");
  });
  test("filters set and removed", () => {
    const url = buildSummaryUrl(new URLSearchParams("project=foo&language=Go"), { filters: { project: "bar", language: null } });
    expect(url.get("project")).toBe("bar");
    expect(url.get("language")).toBeNull();
  });
});
