// One-use migration. Only the exact pre-approved, randomly salted batch can be applied.
import { createHash, timingSafeEqual } from "node:crypto";
import { Pool } from "pg";

const expected = Buffer.from("2c9a9c8dba063f69dff6bd6412833e36a9720b25fa434e7270ba79b911892b27", "hex");
const id = "nuernberg-first-15-v1";
const canonical = s => String(s || "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
const phone = s => String(s || "").replace(/\D/g, "").replace(/^(0049|49)0?/, "0");
const email = s => String(s || "").trim().toLowerCase();
function duplicate(a, b) {
  return canonical(a.firma) === canonical(b.firma)
    || email(a.email) === email(b.email)
    || phone(a.phone) === phone(b.phone);
}
export default async function handler(req,res) {
  res.setHeader("Cache-Control", "private, no-store");
  const send = (code, data={}) => {res.statusCode=code; res.end(JSON.stringify(data))};
  const batch=req.body?.batch;
  if(req.method!=="POST" || typeof batch!=="string" ||
    !timingSafeEqual(createHash("sha256").update(batch).digest(),expected) ||
    Date.now()>1797432397000 || process.env.VERCEL_ENV!=="production") return send(403);
  const rows=JSON.parse(batch.slice(batch.indexOf("\n")+1));
  if(rows.length!==15 || !process.env.DATABASE_URL) return send(400);
  const pool=new Pool({connectionString:process.env.DATABASE_URL, max:1, connectionTimeoutMillis:6000});
  let c;
  try {
    c=await pool.connect();
    await c.query("BEGIN");
    await c.query("CREATE TABLE IF NOT EXISTS aquise_imports (id text primary key, added int, skipped int)");
    const {rows:[state]}=await c.query("SELECT payload FROM aquise_state WHERE id=1 FOR UPDATE");
    const prior=await c.query("SELECT added,skipped FROM aquise_imports WHERE id=$1",[id]);
    if(prior.rowCount){await c.query("ROLLBACK");return send(200,{...prior.rows[0],alreadyDone:true})}
    const data=state.payload;
    if(!Array.isArray(data?.contacts)) throw Error();
    const start=data.contacts.length;
    for (const row of rows) if(!data.contacts.some(a=>duplicate(a,row)))data.contacts.push(row);
    const added=data.contacts.length-start;
    const skipped=rows.length-added;
    if(Buffer.byteLength(JSON.stringify(data))>3000000)throw Error();
    if(added)await c.query("UPDATE aquise_state SET payload=$1,revision=revision+1 WHERE id=1",[JSON.stringify(data)]);
    const check=await c.query("SELECT payload->'contacts' AS entries FROM aquise_state WHERE id=1");
    const saved=check.rows[0].entries;
    if(saved.length!==start+added || !rows.every(r=>saved.some(a=>duplicate(a,r))) ||
      !saved.slice(start).every(a=>rows.some(r=>Object.keys(r).every(k=>r[k]===a[k]))))throw Error();
    await c.query("INSERT INTO aquise_imports VALUES($1,$2,$3)",[id,added,skipped]);
    await c.query("COMMIT");
    return send(200,{added,skipped,verified:true});
  }catch{
    if(c)await c.query("ROLLBACK").catch(()=>{});
    return send(503)
  }finally{c?.release();await pool.end()}
}
