import { describe, test, expect } from "@jest/globals";
const fs = require("fs");
const path = require("path");

describe("Security Testing: guards and audit files", () => {
  test("RBAC middleware and SECURITY.md exist", () => {
    expect(fs.existsSync(path.resolve("server/middleware/rbac.js"))).toBe(true);
    expect(fs.existsSync(path.resolve("SECURITY.md"))).toBe(true);
  });
});