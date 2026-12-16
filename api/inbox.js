import { database } from "./sync.js";
import { receive } from "../lib/extras.js";
export default async function handler(req, res) {
  const send = (code) => {
    res.statusCode = code;
    res.end();
  };
  const origin = req.headers.origin;
  if (
    req.method !== "POST" ||
    ![
      "https://peters-digital-factory.de",
      "https://www.peters-digital-factory.de",
    ].includes(origin) ||
    !process.env.APP_PASSWORD ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
  )
    return send(403);
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Cache-Control", "no-store");
  try {
    return await receive(await database(), req, send);
  } catch {
    return send(503);
  }
}
