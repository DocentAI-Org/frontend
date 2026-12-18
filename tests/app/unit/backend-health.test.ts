// @vitest-environment node
// The probe of the backend's /v1/health behind the frontend's /health (spec 027 R4). The backend
// checks its database, model and Storage one after another, so it may take several seconds.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { backendEnvironment } = await import("@/lib/api/health");

let server: Server;

beforeAll(async () => {
  server = createServer((_, response) => {
    setTimeout(() => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ status: "degraded", environment: "staging", llm: "error" }));
    }, 4000);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  vi.stubEnv("API_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
});

afterAll(() => {
  vi.unstubAllEnvs();
  server.close();
});

describe("backendEnvironment", () => {
  it("027 US3 AS3: waits for a slow backend instead of calling it unreachable", async () => {
    expect(await backendEnvironment()).toBe("staging");
  }, 15_000);
});
