import http from "node:http";
import type { AddressInfo } from "node:net";
import { beforeEach, describe, expect, it, vi } from "vitest";

const checkedLookup = vi.fn();
const connectLookup = vi.fn();
vi.mock("node:dns/promises", () => ({ default: { lookup: () => checkedLookup() } }));
vi.mock("node:dns", () => ({
  default: { lookup: (_host: string, _options: unknown, done: (err: null, addresses: unknown) => void) => done(null, connectLookup()) },
}));

import { publicOnlyLookup, requestPublicUrl } from "./public-request";

const PUBLIC = [{ address: "93.184.216.34", family: 4 }];
const LOOPBACK = [{ address: "127.0.0.1", family: 4 }];
const OPTIONS = { method: "GET" as const, headers: {}, timeoutMs: 2_000 };

describe("requestPublicUrl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refuses a host that turns private between the check and the connection (DNS rebinding)", async () => {
    let reached = false;
    const server = http.createServer((_req, res) => {
      reached = true;
      res.end();
    });
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    checkedLookup.mockResolvedValue(PUBLIC);
    connectLookup.mockReturnValue(LOOPBACK);
    const { port } = server.address() as AddressInfo;
    await expect(requestPublicUrl(`http://rebind.example:${port}/`, OPTIONS)).rejects.toThrow(/privée/);
    server.close();
    expect(reached).toBe(false);
  });

  it("refuses a literal private address before connecting", async () => {
    await expect(requestPublicUrl("http://127.0.0.1:9/", OPTIONS)).rejects.toThrow();
    expect(connectLookup).not.toHaveBeenCalled();
  });

  it("hands a public address to the connection, in both callback shapes", () => {
    connectLookup.mockReturnValue(PUBLIC);
    const done = vi.fn();
    publicOnlyLookup("list.example", { all: true }, done);
    expect(done).toHaveBeenLastCalledWith(null, PUBLIC);
    publicOnlyLookup("list.example", { all: false }, done);
    expect(done).toHaveBeenLastCalledWith(null, "93.184.216.34", 4);
  });
});
