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
  await remind(await database());
  res.statusCode = 204;
  res.end();
}
