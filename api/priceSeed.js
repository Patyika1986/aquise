import {createHash} from "node:crypto"
import {database} from "./sync.js"
// Only this exact sealed bundle may be inserted once. Never modify CRM records.
export default async function handler(req,res){
 const batch=req.body?.batch
 if(process.env.VERCEL_ENV!=="production"||req.method!=="POST"||typeof batch!=="string"||Date.now()>1797444605000||createHash("sha256").update(batch).digest("hex")!=="5e947026122d689c1e6ef89666d31ae0b68abab4bc7ae8bcea605438022b283a"){res.statusCode=403;return res.end()}
 const bundle=JSON.parse(batch.slice(65)),db=await database()
 const result=await db.query("INSERT INTO crm_settings(k,v) SELECT 'pricing-v1:'||key,value FROM jsonb_each($1::jsonb) ON CONFLICT DO NOTHING",[bundle])
 const verified=(await db.query("SELECT count(*) AS n FROM crm_settings c JOIN jsonb_each($1::jsonb) x ON c.k='pricing-v1:'||x.key AND c.v=x.value",[bundle])).rows[0].n
 res.end(JSON.stringify({inserted:result.rowCount,verified}))
}
