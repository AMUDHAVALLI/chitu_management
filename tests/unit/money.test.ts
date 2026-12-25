import { describe, expect, it } from "vitest";
import { formatINR, formatPercent, parsePercent, parseRupees } from "@/lib/calc/money";

describe("formatINR", () => {
  it.each([
    [0, "₹0"],
    [5, "₹0.05"],
    [99900, "₹999"],
    [100000, "₹1,000"],
    [18150000, "₹1,81,500"],
    [249750, "₹2,497.50"],
    [1234567800, "₹1,23,45,678"],
    [-18150000, "-₹1,81,500"],
  ])("%i paise is %s", (paise, text) => {
    expect(formatINR(paise)).toBe(text);
  });
});

describe("parseRupees", () => {
  it.each([
    ["1,81,500", 18150000],
    ["₹2,497.50", 249750],
    ["2497.5", 249750],
    ["0.29", 29],
    ["1.15", 115],
  ])("reads %s exactly", (text, paise) => {
    expect(parseRupees(text)).toBe(paise);
  });

  it.each(["", "abc", "-5", "1.234", "1e5", "99999999999"])("refuses %j", (text) => {
    expect(parseRupees(text)).toBeNull();
  });
});

describe("percent", () => {
  it("converts both ways", () => {
    expect(parsePercent("3")).toBe(300);
    expect(parsePercent("2.5")).toBe(250);
    expect(parsePercent("101")).toBeNull();
    expect(formatPercent(300)).toBe("3%");
    expect(formatPercent(250)).toBe("2.5%");
    expect(formatPercent(205)).toBe("2.05%");
  });
});
