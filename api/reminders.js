import { monitor } from "../lib/service.js";
import { database } from "./sync.js";
import { remind } from "../lib/extras.js";
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (
    req.method !== "GET" ||
    (secret
      ? req.headers.authorization !== "Bearer " + secret
      : req.headers["user-agent"] !== "vercel-cron/1.0" ||
        new Date().getUTCHours() !== 6)
  ) {
    res.statusCode = 403;
    return res.end();
  }
  const pool = await database();
  const claim = await pool.query(
    "INSERT INTO crm_settings VALUES('scan',to_jsonb(current_date)) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE crm_settings.v<>excluded.v RETURNING k",
  );
  const warnings = claim.rowCount ? await monitor(pool) : 0;
  await remind(pool, warnings);
  res.statusCode = 204;
  res.end();
}
