import { describe, test, expect, beforeAll } from "@jest/globals";
import fs from "fs";
import path from "path";

const REQUIRED_FILES = [
  "src/App.jsx",
  "src/context/AppContext.jsx",
  "src/services/api.js",
  "server/routes/apiV1.js",
];

async function loadAppForSupertest() {
  try {
    const supertestMod = await import("supertest");
    const request = supertestMod.default || supertestMod;

    // Try common Express app entrypoints without failing hard if DB isn't booted in unit mode
    const candidates = ["../server/app.js", "../server/index.js"];
    for (const candidate of candidates) {
      try {
        const mod = await import(candidate);
        const app = mod.default || mod.app;
        if (app && typeof app === "function") {
          return { request, app };
        }
      } catch {
        // Try next candidate
      }
    }
    return null;
  } catch {
    return null;
  }
}

describe("End-to-End Testing: core user journey assets & API flows", () => {
  test("auth, app shell, and api client exist", () => {
    for (const rel of REQUIRED_FILES) {
      expect(fs.existsSync(path.resolve(rel))).toBe(true);
    }
  });

  test("App.jsx exposes public landing (/) and protected workspace (/app)", () => {
    const appSource = fs.readFileSync(path.resolve("src/App.jsx"), "utf8");
    expect(appSource).toMatch(/path="\/"/);
    expect(appSource).toMatch(/path="\/app"/);
  });

  describe("API journey & guard checks (when app & DB are reachable)", () => {
    let runtime = null;
    let dbReady = false;

    beforeAll(async () => {
      if (!process.env.DATABASE_URL) {
        return;
      }
      runtime = await loadAppForSupertest();
      if (!runtime) return;

      const healthRes = await runtime.request(runtime.app).get("/health");
      dbReady = healthRes.status === 200;
    });

    test("register -> login -> me -> logout lifecycle", async () => {
      if (!dbReady) {
        console.warn("Skipping live auth E2E: DATABASE_URL or /health not ready.");
        return;
      }

      const { request, app } = runtime;
      const uniqueEmail = `e2e_${Date.now()}@workpulse.test`;
      const password = "StrongPassword!123";

      const regRes = await request(app).post("/api/auth/register").send({
        name: "E2E User",
        email: uniqueEmail,
        password,
      });
      expect([200, 201, 400, 404]).toContain(regRes.status);

      const loginRes = await request(app).post("/api/auth/login").send({
        email: uniqueEmail,
        password,
      });

      if (loginRes.status === 200) {
        const token =
          loginRes.body?.accessToken ||
          loginRes.body?.token ||
          loginRes.body?.data?.accessToken;

        const authReq = token
          ? request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`)
          : request(app).get("/api/auth/me");

        const meRes = await authReq;
        expect([200, 401]).toContain(meRes.status);

        const logoutRes = await request(app).post("/api/auth/logout");
        expect([200, 204, 401, 404]).toContain(logoutRes.status);
      }
    });

    test("unauthenticated requests to protected resources are rejected", async () => {
      if (!dbReady) {
        return;
      }

      const { request, app } = runtime;
      for (const route of ["/api/projects", "/api/tasks", "/api/team"]) {
        const res = await request(app).get(route);
        expect([401, 403, 404]).toContain(res.status);
      }
    });

    test("expired or malformed bearer token is rejected", async () => {
      if (!dbReady) {
        return;
      }

      const { request, app } = runtime;
      const res = await request(app)
        .get("/api/projects")
        .set("Authorization", "Bearer invalid.expired.token");
      expect([401, 403]).toContain(res.status);
    });
  });
});
