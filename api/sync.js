import { assistant, inspect } from "../lib/service.js";
import { financeAction } from "../lib/billing.js";
import { schema, extra } from "../lib/extras.js";
import { Pool } from "pg";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
let pool, init;
const hash = (x) => createHash("sha256").update(x).digest("hex");
export async function database() {
  pool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 6000,
    idleTimeoutMillis: 5000,
  });
  init ??= pool
    .query(
      `${schema}
CREATE TABLE IF NOT EXISTS crm_checks(cid text, day date, site text, result jsonb, primary key(cid,day));
CREATE TABLE IF NOT EXISTS crm_ledger(id int primary key,rev int not null,ledger jsonb not null);
 INSERT INTO crm_ledger VALUES(1,0,'{"bills":[],"costs":[]}') ON CONFLICT DO NOTHING;
 CREATE TABLE IF NOT EXISTS aquise_state (id int primary key, revision int not null, payload jsonb);
 CREATE TABLE IF NOT EXISTS aquise_sessions (token text primary key, expires timestamptz not null);
 CREATE TABLE IF NOT EXISTS aquise_limits (client text primary key, attempts int not null, expires timestamptz not null);
 INSERT INTO aquise_state VALUES(1,0,null) ON CONFLICT DO NOTHING`,
    )
    .catch((e) => {
      init = null;
      throw e;
    });
  await init;
  return pool;
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const send = (code, v = {}) => {
    res.statusCode = code;
    res.end(JSON.stringify(v));
  };
  const password = process.env.APP_PASSWORD;
  const issues = [];
  if (!process.env.DATABASE_URL) issues.push("DATABASE_URL fehlt.");
  if (!password) issues.push("APP_PASSWORD fehlt.");
  else if (password.length < 16)
    issues.push("APP_PASSWORD muss mindestens 16 Zeichen lang sein.");
  if (issues.length) return send(503, { setup: true, issues });
  if (
    req.method !== "POST" ||
    req.headers["x-aquise"] !== "1" ||
    req.headers["content-type"] !== "application/json"
  )
    return send(403);
  try {
    const { action, revision, payload, password: input } = req.body || {};
    const db = await database();
    const cookie = process.env.VERCEL ? "__Host-aquise" : "aquise";
    const set = (v, age) =>
      res.setHeader(
        "Set-Cookie",
        cookie +
          "=" +
          v +
          "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
          age +
          (process.env.VERCEL ? "; Secure" : ""),
      );
    const raw =
      req.headers.cookie
        ?.split("; ")
        .find((x) => x.startsWith(cookie + "="))
        ?.split("=")[1] || "";
    const digest = (x) => hash(password + "|" + x);
    if (action === "login") {
      const client = hash(
        (process.env.VERCEL
          ? req.headers["x-vercel-forwarded-for"]
          : req.socket.remoteAddress) || "unknown",
      );
      await db.query(
        "DELETE FROM aquise_limits WHERE expires<=now(); DELETE FROM aquise_sessions WHERE expires<=now()",
      );
      const count = await db.query(
        "INSERT INTO aquise_limits VALUES($1,1,now()+interval '15 minutes') ON CONFLICT(client) DO UPDATE SET attempts=aquise_limits.attempts+1 RETURNING attempts",
        [client],
      );
      if (count.rows[0].attempts > 8) return send(429);
      if (
        typeof input !== "string" ||
        !timingSafeEqual(Buffer.from(hash(input)), Buffer.from(hash(password)))
      )
        return send(401);
      const token = randomBytes(32).toString("hex");
      await db.query(
        "INSERT INTO aquise_sessions VALUES($1,now()+interval '7 days')",
        [digest(token)],
      );
      await db.query("DELETE FROM aquise_limits WHERE client=$1", [client]);
      set(token, 604800);
      return send(200);
    }
    if (action === "logout") {
      await db.query("DELETE FROM aquise_sessions WHERE token=$1", [
        digest(raw),
      ]);
      set("", 0);
      return send(200);
    }
    if (
      !raw ||
      !(
        await db.query(
          "SELECT 1 FROM aquise_sessions WHERE token=$1 AND expires>now()",
          [digest(raw)],
        )
      ).rowCount
    )
      return send(401);
    if (action === "read")
      return send(
        200,
        (
          await db.query(
            "SELECT revision,payload,rev,ledger,coalesce((select jsonb_object_agg(cid,checks) from (select cid,jsonb_agg(result order by day desc) checks from crm_checks join lateral jsonb_array_elements(aquise_state.payload->'contacts') c on c->>'cid'=cid and c->>'site'=site and c->>'monitor'='on' group by cid) s),'{}') checks FROM aquise_state CROSS JOIN crm_ledger WHERE aquise_state.id=1 AND crm_ledger.id=1",
          )
        ).rows[0],
      );
    if (action === "assistant") return await assistant(req.body, send);
    if (action === "aiStatus")
      return send(200, { enabled: !!process.env.OPENAI_API_KEY });
    if (action === "site") {
      try {
        return send(200, await inspect(req.body.site));
      } catch {
        return send(422);
      }
    }
    if (action === "finance") return await financeAction(db, req.body, send);
    if (action !== "write") return await extra(db, req.body, send);
    if (
      !Number.isInteger(revision) ||
      !Array.isArray(payload?.contacts) ||
      !payload.days ||
      typeof payload.days !== "object" ||
      !/^\d{4}-\d\d-\d\d$/.test(payload.start)
    )
      return send(400);
    // Older tabs cannot preserve independent suppression records on delete/restore.
    if (req.body.protectionVersion !== 2 || !Array.isArray(payload.blacklist))
      return send(409);
    const json = JSON.stringify(payload);
    if (Buffer.byteLength(json) > 3000000) return send(413);
    const updated = await db.query(
      `WITH saved AS (UPDATE aquise_state SET payload=$1,revision=revision+1 WHERE id=1 AND revision=$2 RETURNING revision,payload),
 accepted AS (DELETE FROM crm_inbox d USING saved WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(saved.payload->'contacts') c WHERE c->>'requestId'=d.id)),
 old_checks AS (DELETE FROM crm_checks t USING saved WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(saved.payload->'contacts') c WHERE c->>'cid'=t.cid AND c->>'monitor'='on' AND c->>'site'=t.site)),
 purged AS (DELETE FROM crm_docs d USING saved WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements((saved.payload->'contacts')||coalesce(saved.payload->'trash','[]'::jsonb)) c WHERE c->>'cid'=d.cid))
 SELECT revision FROM saved`,
      [json, revision],
    );
    return updated.rowCount ? send(200, updated.rows[0]) : send(409);
  } catch {
    return send(503);
  }
}
