import { describe, test, expect } from "@jest/globals";
const fs = require("fs");
const path = require("path");

describe("Performance Testing: build output and DB indexes", () => {
  test("dist build output exists after build", () => {
    expect(fs.existsSync(path.resolve("dist"))).toBe(true);
  });

  test("schema.sql defines indexes for query performance", () => {
    const sql = fs.readFileSync(path.resolve("server/db/schema.sql"), "utf8");
    expect(sql).toMatch(/CREATE INDEX/i);
  });
});