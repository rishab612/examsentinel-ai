import { describe, it, expect } from "vitest";
import { time, date } from "./core";
describe("display of server time", () => {
  it("clamps expired clocks", () => expect(time(-1)).toBe("00:00:00"));
  it("shows full duration", () => expect(time(90061)).toBe("25:01:01"));
  it("handles missing windows", () => expect(date(0)).toBe("—"));
  it("renders seconds consistently", () => expect(time(65)).toBe("00:01:05"));
});
