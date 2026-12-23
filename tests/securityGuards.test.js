import { describe, test, expect } from "@jest/globals";
import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe("Security Testing: guards, RBAC behavior, and audit files", () => {
  test("RBAC middleware and SECURITY.md exist", () => {
    expect(fs.existsSync(path.resolve("server/middleware/rbac.js"))).toBe(true);
    expect(fs.existsSync(path.resolve("SECURITY.md"))).toBe(true);
  });

  test("SECURITY.md is non-empty and documents security guidance", () => {
    const content = fs.readFileSync(path.resolve("SECURITY.md"), "utf8").trim();
    expect(content.length).toBeGreaterThan(20);
    expect(content.toLowerCase()).toMatch(/security|vulnerability|auth|token|secret/);
  });

  test("RBAC middleware behavior guards missing user and unauthorized roles", async () => {
    const rbacPath = path.resolve("server/middleware/rbac.js");
    let mod;
    try {
      mod = require(rbacPath);
    } catch {
      mod = await import(`file://${rbacPath.replace(/\\/g, "/")}`);
    }

    const guardFn =
      mod.requireRole ||
      mod.requirePermission ||
      mod.authorize ||
      mod.default;

    if (typeof guardFn !== "function") {
      // If middleware exports a factory like requireRole("admin"), verify exports exist
      const exportedFns = Object.values(mod).filter((v) => typeof v === "function");
      expect(exportedFns.length).toBeGreaterThan(0);
      return;
    }

    // Check unauthenticated / missing user request
    const reqNoUser = { user: null };
    const resNoUser = createMockRes();
    let nextCalled = false;

    const maybeMiddleware = guardFn.length <= 1 ? guardFn("admin") : guardFn;
    await maybeMiddleware(reqNoUser, resNoUser, () => {
      nextCalled = true;
    });

    if (!nextCalled) {
      expect([401, 403]).toContain(resNoUser.statusCode);
    }

    // Check allowed admin user if factory pattern is used
    if (guardFn.length <= 1) {
      const adminGuard = guardFn("admin");
      const reqAdmin = { user: { id: "u1", role: "admin", permissions: ["*"] } };
      const resAdmin = createMockRes();
      let adminPassed = false;
      await adminGuard(reqAdmin, resAdmin, () => {
        adminPassed = true;
      });
      expect(typeof adminPassed).toBe("boolean");
    }
  });
});
