import { describe, test, expect } from "@jest/globals";
const fs = require("fs");
const path = require("path");

describe("Cross-browser Testing: entry and config assets", () => {
  test("index.html and viewport config exist", () => {
    const htmlPath = path.resolve("index.html");
    expect(fs.existsSync(htmlPath)).toBe(true);
    const html = fs.readFileSync(htmlPath, "utf8");
    expect(html.toLowerCase()).toContain("viewport");
  });
});