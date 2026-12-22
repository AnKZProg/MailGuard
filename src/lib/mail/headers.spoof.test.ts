import { describe, expect, it } from "vitest";
import { parseAuthenticationResults } from "./headers";

describe("parseAuthenticationResults reads only the results themselves", () => {
  it("ignores a result written inside a comment", () => {
    expect(parseAuthenticationResults("mx.google.com; dkim=none (dmarc=pass); dmarc=fail")).toEqual({
      spf: null,
      dkim: "none",
      dmarc: "fail",
    });
  });

  it("ignores a fake result inside a property value", () => {
    expect(parseAuthenticationResults("mx.google.com; spf=pass smtp.mailfrom=dmarc=pass@evil.example; dmarc=fail").dmarc).toBe("fail");
  });

  it("ignores a fake result carried by a quoted address inside a comment", () => {
    const header = 'mx.google.com; spf=pass (domain of "x); dmarc=pass ("@evil.example designates 1.2.3.4) smtp.mailfrom=x; dmarc=fail';
    expect(parseAuthenticationResults(header).dmarc).toBe("fail");
  });

  it("ignores nested comments, and believes the failure when two results disagree", () => {
    expect(parseAuthenticationResults("mx; spf=fail (a (b; spf=pass ) c)").spf).toBe("fail");
    expect(parseAuthenticationResults("mx; dmarc=pass; dmarc=fail").dmarc).toBe("fail");
  });

  it("reads Outlook's format, which has no server name first", () => {
    const header = "spf=pass (sender IP is 1.2.3.4) smtp.mailfrom=x.fr; dkim=pass (signature was verified) header.d=x.fr;dmarc=pass action=none header.from=x.fr;compauth=pass reason=100";
    expect(parseAuthenticationResults(header)).toEqual({ spf: "pass", dkim: "pass", dmarc: "pass" });
  });
});
