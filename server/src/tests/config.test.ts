import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getRuleLevel } from "../config";

describe("getRuleLevel", () => {
  const cases: [string, unknown, number][] = [
    ["off", "off", 0],
    ["warn", "warn", 1],
    ["error", "error", 2],
    ["on", "on", 2],
    ["null", null, 0],
    ["unknown string", "unknown", 0],
    ["numeric 0", 0, 0],
    ["numeric 1", 1, 1],
    ["numeric 2", 2, 2],
    ["array config", ["warn", { some: "config" }], 1],
  ];

  cases.forEach(([label, input, expected]) => {
    it(`maps ${label} to ${expected}`, () => {
      assert.equal(getRuleLevel(input), expected);
    });
  });
});
