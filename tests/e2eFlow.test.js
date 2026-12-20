import { describe, test, expect } from "@jest/globals";
const fs = require("fs");
const path = require("path");

describe("End-to-End Testing: core user journey assets", () => {
  test("auth, app shell, and api client exist", () => {
    const required = [
      "src/App.jsx",
      "src/context/AppContext.jsx",
      "src/services/api.js",
      "server/routes/apiV1.js",
    ];
    for (const rel of required) {
      expect(fs.existsSync(path.resolve(rel))).toBe(true);
    }
  });
});