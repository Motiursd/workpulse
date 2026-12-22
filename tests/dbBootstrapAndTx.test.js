import { describe, test, expect } from "@jest/globals";
import fs from "node:fs";
import path from "node:path";

describe("Integration Testing: DB schema & seed assets", () => {
  test("schema.sql exists and defines 58 tables", () => {
    const schemaPath = path.resolve("server/db/schema.sql");
    const sql = fs.readFileSync(schemaPath, "utf8");
    const tables = sql.match(/CREATE TABLE/gi) || [];
    expect(tables.length).toBe(58);
  });

  test("seedPermissions module is present", () => {
    const seedPath = path.resolve("server/db/seedPermissions.js");
    expect(fs.existsSync(seedPath)).toBe(true);
  });
});
