import { describe, expect, it } from "vitest";
import { parseInboxQuery, single } from "./inbox-url";

describe("parseInboxQuery with repeated parameters", () => {
  it("ignores a repeated search term instead of crashing", () => {
    expect(parseInboxQuery({ q: ["a", "b"] })).toEqual({ verdict: undefined, account: undefined, q: undefined, body: undefined });
  });

  it("ignores a repeated account instead of passing an array to the database", () => {
    expect(parseInboxQuery({ account: ["a", "b"] }).account).toBeUndefined();
  });

  it("ignores a repeated verdict", () => {
    expect(parseInboxQuery({ verdict: ["SPAM", "SPAM"] }).verdict).toBeUndefined();
  });

  it("reads a single value as before", () => {
    expect(parseInboxQuery({ q: " facture ", body: "1", account: "acc" })).toEqual({
      verdict: undefined,
      account: "acc",
      q: "facture",
      body: "1",
    });
    expect(single("x")).toBe("x");
    expect(single(["x"])).toBeUndefined();
  });
});
