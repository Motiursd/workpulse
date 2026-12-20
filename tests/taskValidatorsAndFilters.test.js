import { describe, test, expect } from "@jest/globals";
import * as taskFilters from "../src/utils/taskFilters.js";
import * as validators from "../src/utils/validators.js";

describe("Unit Testing: utils", () => {
  test("taskFilters module exports functions", () => {
    expect(Object.keys(taskFilters).length).toBeGreaterThan(0);
  });

  test("validators module exports functions", () => {
    expect(Object.keys(validators).length).toBeGreaterThan(0);
  });
});
