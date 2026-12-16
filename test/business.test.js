import test from "node:test";
import assert from "node:assert/strict";
import https from "node:https";
import { EventEmitter } from "node:events";
import { inspect, siteHost, assistant } from "../lib/service.js";
import { invoiceFile } from "../lib/billing.js";
import { extractXml, validateXml, validatePdfA } from "@lucaapp/zugferd-ts";
test("Raten erst nach Ablauf und keine zweite Rechnung", () => {
  const db = {
    contacts: [
      {
        cid: "c",
        contracts: JSON.stringify([
          {
            state: "Laufend",
            title: "Test",
            start: "2028-01-31",
            fee: "15.30",
            end: "2028-03-30",
          },
          { state: "Entwurf", start: "2028-01-01", fee: "200" },
        ]),
      },
    ],
  };
  const ledger = { bills: [] };
  assert.equal(billable(db, ledger, "2028-02-28").length, 0);
  const rows = billable(db, ledger, "2028-05-01");
  assert.deepEqual(
    rows.map((r) => [r.from, r.to, r.fee]),
    [
      ["2028-01-31", "2028-02-29", 1530],
      ["2028-03-01", "2028-03-30", 1530],
    ],
  );
  ledger.bills.push(rows[0]);
  assert.equal(billable(db, ledger, "2028-05-01").length, 1);
});
test("HTTPS-Auswertung mit simulierter Antwort", async (t) => {
  for (const s of [
    "127.0.0.1",
    "http://example.org",
    "a@b.de",
    "localhost",
    "example.com:8080",
  ])
    assert.throws(() => siteHost(s));
  assert.equal(
    (await inspect("example.org", false, async () => ["127.0.0.1"])).status,
    0,
  );
  t.mock.method(https, "get", (opts, callback) => {
    assert.equal(opts.servername, "example.org");
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      socket: { getPeerCertificate: () => ({ valid_to: "2028-04-04" }) },
      headers: {},
      setEncoding() {},
    });
    callback(res);
    res.emit("data", '<title>Hallo</title><meta name="viewport">Kontakt');
    res.emit("end");
    return new EventEmitter();
  });
  const r = await inspect("example.org", false, async () => ["93.184.216.34"]);
  assert.ok(
    r.mobile &&
      r.contact &&
      r.title &&
      r.status === 200 &&
      r.ssl === "2028-04-04",
  );
});
test("KI nur mit Freigabe und explizitem Text", async (t) => {
  process.env.OPENAI_API_KEY = "test";
  const fake = t.mock.method(globalThis, "fetch", async (url, params) => {
    assert.equal(JSON.parse(params.body).input, "Test");
    return {
      ok: true,
      json: async () => ({ output: [{ content: [{ text: "ok" }] }] }),
    };
  });
  assert.equal(await assistant({ prompt: "Test" }, (code) => code), 400);
  assert.equal(fake.mock.calls.length, 0);
  assert.equal(
    await assistant({ prompt: "Test", consent: true }, (_, out) => out.text),
    "ok",
  );
});
test("ZUGFeRD, eingebettete XML und XRechnung", async () => {
  const b = {
    number: "TEST-1",
    name: "Müller GmbH",
    street: "Teststraße 1",
    zip: "90402",
    city: "Nürnberg",
    email: "test@example.org",
    reference: "TEST",
    iban: "DE02120300000000202051",
    issued: "2026-01-03",
    due: "2026-01-17",
    from: "2026-01-01",
    to: "2026-01-01",
    title: "Webseite",
    net: 20000,
    tax: 3800,
  };
  const pdf = Buffer.from(await invoiceFile(b, "hybrid"), "base64");
  assert.ok((await validatePdfA(pdf)).valid);
  const xml = await extractXml(pdf);
  assert.ok((await validateXml(xml)).valid);
  assert.match(xml, /238\.00/);
  assert.match(
    Buffer.from(await invoiceFile(b, "xml"), "base64").toString(),
    /xrechnung_3\.0/,
  );
});
