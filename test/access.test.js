import { test } from "node:test";
import assert from "node:assert/strict";
import { server } from "./server.js";
import { randomBytes } from "node:crypto";
test("Nur Testdatenbank auf localhost verwenden", async (t) => {
  if (!process.env.TEST_DATABASE_URL) return t.skip("TEST_DATABASE_URL fehlt");
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/aquise_test");
  process.env.DATABASE_URL = url.href;
  delete process.env.APP_PASSWORD;
  const s = server().listen(0, "127.0.0.1");
  await new Promise((resolve) => s.once("listening", resolve));
  t.after(() => s.close());
  let cookie = "";
  const call = (action, body = {}, header = "1") =>
    fetch("http://127.0.0.1:" + s.address().port + "/api/sync", {
      method: "POST",
      headers: {
        cookie,
        "x-aquise": header,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action, ...body }),
    });
  assert.equal((await call("read")).status, 503);
  assert.deepEqual((await (await call("read")).json()).issues, [
    "APP_PASSWORD fehlt.",
  ]);
  process.env.APP_PASSWORD = "short";
  assert.match((await (await call("read")).json()).issues[0], /16 Zeichen/);
  const password = (process.env.APP_PASSWORD = randomBytes(24).toString("hex"));
  assert.equal((await call("read")).status, 401);
  assert.equal((await call("write")).status, 401);
  for (const name of ["agreement", "finance", "site", "assistant", "aiStatus"])
    assert.equal((await call(name)).status, 401);
  assert.equal((await call("login", { password: "abc" })).status, 401);
  assert.equal((await call("login", { password }, "")).status, 403);
  const login = await call("login", { password });
  assert.equal(login.status, 200);
  const full = login.headers.get("set-cookie");
  assert.match(full, /HttpOnly; SameSite=Strict/);
  cookie = full.split(";")[0];
  const { revision } = await (await call("read")).json();
  const payload = {
    days: {},
    blacklist: [],
    start: "2026-01-01",
    contacts: [{ firma: "Demo" }],
  };
  assert.equal((await call("write", { revision, payload })).status, 409);
  const responses = await Promise.all([
    call("write", { revision, payload, protectionVersion: 2 }),
    call("write", { revision, payload, protectionVersion: 2 }),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual((await (await call("read")).json()).payload, payload);
  assert.equal((await call("logout")).status, 200);
  assert.equal((await call("read")).status, 401);
});
