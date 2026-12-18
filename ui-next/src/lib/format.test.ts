import { describe, expect, test } from "bun:test";
import { formatClock, formatDuration } from "./format";

describe("formatDuration", () => {
  test("zero", () => expect(formatDuration(0)).toBe("0 hrs 0 mins"));
  test("an hour and a second", () => expect(formatDuration(3661)).toBe("1 hrs 1 mins"));
  test("rounds to nearest minute", () => expect(formatDuration(59)).toBe("0 hrs 1 mins"));
});

describe("formatClock", () => {
  test("zero", () => expect(formatClock(0)).toBe("00:00:00"));
  test("an hour and a second", () => expect(formatClock(3661)).toBe("01:01:01"));
  test("more than a day", () => expect(formatClock(90061)).toBe("25:01:01"));
});
