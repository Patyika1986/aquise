import http from "node:http";
import fs from "node:fs";
import inbox from "../api/inbox.js";
import calendar from "../api/calendar.js";
import handler from "../api/sync.js";
export function server() {
  return http.createServer(async (req, res) => {
    if (req.url.startsWith("/api/calendar?")) return calendar(req, res);
    if (req.url === "/api/sync" || req.url === "/api/inbox") {
      let body = "";
      for await (const part of req) body += part;
      req.body = JSON.parse(body || "{}");
      return req.url === "/api/inbox" ? inbox(req, res) : handler(req, res);
    }
    if (
      ![
        "/",
        "/sync.js",
        "/crm.js",
        "/crm.css",
        "/vertrieb.js",
        "/schutz.js",
        "/shared.js",
        "/office.js",
        "/prices.js",
        "/agreements.js",
        "/journey.js",
        "/management.js",
        "/finance.js",
        "/projects.js",
        "/coach.js",
        "/workflow.js",
        "/tools.js",
        "/csv.js",
        "/sw.js",
      ].includes(req.url)
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader(
      "Content-Type",
      req.url === "/"
        ? "text/html; charset=utf-8"
        : req.url.endsWith(".css")
          ? "text/css"
          : "application/javascript",
    );
    res.end(fs.readFileSync(req.url === "/" ? "index.html" : req.url.slice(1)));
  });
}
if (process.argv[1]?.endsWith("/server.js")) server().listen(3041, "127.0.0.1");
