import { describe, test, expect } from "@jest/globals";
import fs from "node:fs";
import path from "node:path";

describe("API Testing: contract and /api/v1 wiring", () => {
  test("API_CONTRACT.md exists", () => {
    expect(fs.existsSync(path.resolve("docs/API_CONTRACT.md"))).toBe(true);
  });

  test("server/routes/apiV1.js and server/app.js exist", () => {
    expect(fs.existsSync(path.resolve("server/routes/apiV1.js"))).toBe(true);
    expect(fs.existsSync(path.resolve("server/app.js"))).toBe(true);
  });
});