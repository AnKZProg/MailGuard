import { describe, expect, it } from "vitest";
import { cleanSnippet } from "./inbox-rows";

describe("cleanSnippet with out-of-range character references", () => {
  it("keeps an entity whose code point does not exist instead of throwing", () => {
    expect(cleanSnippet("a &#99999999; b")).toBe("a &#99999999; b");
    expect(cleanSnippet("a &#x110000; b")).toBe("a &#x110000; b");
    expect(cleanSnippet("a &#0; b")).toBe("a &#0; b");
  });

  it("still decodes a valid reference next to an invalid one", () => {
    expect(cleanSnippet("&#233;t&#x110000;")).toBe("ét&#x110000;");
  });
});
