import { database } from "./sync.js";
import { calendarFeed } from "../lib/extras.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const body = await calendarFeed(
    await database(),
    new URL(req.url, "https://localhost").searchParams.get("key"),
  );
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.statusCode = body ? 200 : 404;
  res.end(body || "");
}
