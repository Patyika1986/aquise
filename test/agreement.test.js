import { test } from "node:test";
import assert from "node:assert/strict";
import "../shared.js";

test("Monatsende und Schaltjahr", () => {
  assert.equal(periodEnd("2028-01-31", 1), "2028-02-29");
  assert.equal(periodEnd("2028-02-29", 12), "2029-02-28");
  assert.equal(periodEnd("2028-01-01", 24), "2029-12-31");
  assert.equal(periodEnd("2028-12-15", 1), "2029-01-14");
});
test("Berechnung in Cent und Prüfung der Laufzeit", () => {
  const q = { setup: "0.10", monthly: "0.20", months: "3" };
  assert.deepEqual(agreementMoney(q), {
    once: 10, monthly: 20, total: 70, tax: 13, gross: 83,
  });
  assert.ok(agreementValid(q));
  assert.ok(!agreementValid({ ...q, months: "0" }));
  assert.ok(!agreementValid({ ...q, months: "1.5" }));
  assert.ok(!agreementValid({ ...q, setup: "-1" }));
});
