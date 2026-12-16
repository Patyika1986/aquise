import { makeAgreement } from "./agreement.js";
import * as webpush from "web-push";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { makeQuote } from "./quote.js";
import "../shared.js";
export const schema = `
CREATE TABLE IF NOT EXISTS crm_docs(id uuid primary key,cid text not null,name text not null,body bytea not null);
CREATE TABLE IF NOT EXISTS crm_settings(k text primary key,v jsonb not null);
CREATE TABLE IF NOT EXISTS crm_devices(endpoint text primary key,sub jsonb not null);
CREATE TABLE IF NOT EXISTS crm_inbox(id text primary key,received timestamptz default now(),data jsonb not null);
`;
const hash = (x) => createHash("sha256").update(x).digest("hex");
const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
async function keys(db) {
  let result = await db.query("SELECT v FROM crm_settings WHERE k='keys'");
  if (!result.rowCount)
    result = await db.query(
      "INSERT INTO crm_settings VALUES('keys',$1) ON CONFLICT(k) DO UPDATE SET k='keys' RETURNING v",
      [webpush.generateVAPIDKeys()],
    );
  return {
    subject: "mailto:peters-digital-factory@outlook.de",
    ...result.rows[0].v,
  };
}
export async function extra(db, b, send) {
  const { action, cid, id, sub } = b;
  if (action === "agreement") {
    const state = (
      await db.query("SELECT revision,payload FROM aquise_state WHERE id=1")
    ).rows[0];
    if (state.revision !== b.revision) return send(409);
    const c = state.payload?.contacts?.find((c) => c.cid === b.cid);
    const v =
      c &&
      items(c, "contracts").find((v) => v.snapshot && v.number === b.number);
    if (!v) return send(404);
    if (JSON.stringify(v).length > 30000) return send(422);
    try {
      return send(200, { data: await makeAgreement(v) });
    } catch {
      return send(422);
    }
  }
  if (action === "pricing") {
    if (
      ![
        "catalog",
        "Preisliste-B2B.pdf",
        "Preisliste-B2B.docx",
        "Preise-und-Pruefung.pdf",
        "Preise-und-Pruefung.docx",
      ].includes(b.name)
    )
      return send(400);
    const result = await db.query("SELECT v FROM crm_settings WHERE k=$1", [
      "pricing-v1:" + b.name,
    ]);
    return result.rowCount ? send(200, { data: result.rows[0].v }) : send(404);
  }
  if (action === "research") {
    const city = ["Nürnberg", "Fürth", "Erlangen", "Schwabach"][b.area],
      tag = [
        "tourism=hotel",
        "amenity=restaurant",
        "shop=bakery",
        "shop=hairdresser",
        "shop=car_repair",
        "amenity=dentist",
      ][b.sector];
    if (
      !Number.isInteger(b.area) ||
      !Number.isInteger(b.sector) ||
      !city ||
      !tag
    )
      return send(400);
    const query = `[out:json][timeout:7];area["name"="${city}"]["boundary"="administrative"]["admin_level"="6"]->.a;nwr[${tag}][name](area.a);out tags 40;`;
    const get = async (url) => {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "PetersDigitalFactory/1.0 (peters-digital-factory.de)",
        },
        signal: AbortSignal.timeout(4800),
      });
      if (!response.ok) throw Error();
      return response.json();
    };
    let results;
    try {
      results = await get(
        "https://overpass-api.de/api/interpreter?data=" +
          encodeURIComponent(query),
      );
    } catch {}
    if (!results?.elements?.length) {
      const term = [
        "Hotel",
        "Restaurant",
        "Bäckerei",
        "Friseur",
        "Autowerkstatt",
        "Zahnarzt",
      ][b.sector];
      const fallback = await get(
        "https://photon.komoot.io/api/?q=" +
          encodeURIComponent(term + " " + city) +
          "&limit=15&lang=de",
      );
      results = {
        elements: fallback.features
          .map((x) => x.properties)
          .filter(
            (p) =>
              p.name && p.city === city && p.osm_value === tag.split("=")[1],
          )
          .map((p) => ({
            type: { W: "way", N: "node", R: "relation" }[p.osm_type],
            id: p.osm_id,
            tags: {
              name: p.name,
              "addr:street": p.street,
              "addr:housenumber": p.housenumber,
            },
          })),
      };
    }
    return send(200, {
      rows: results.elements.map(({ tags: t, type, id }) => ({
        firma: t.name,
        phone: t["contact:phone"] || t.phone || "",
        email: t["contact:email"] || t.email || "",
        source: "https://www.openstreetmap.org/" + type + "/" + id,
        notes: [
          city,
          t["addr:street"],
          t["addr:housenumber"],
          t.website || t["contact:website"],
        ]
          .filter(Boolean)
          .join(" "),
      })),
    });
  }
  if (action === "quote") {
    if (!b.q || JSON.stringify(b.q).length > 6000) return send(400);
    return send(200, { data: await makeQuote(b.q) });
  }
  if (action === "inbox")
    return send(200, {
      leads: (
        await db.query(
          "SELECT * FROM crm_inbox ORDER BY received DESC LIMIT 200",
        )
      ).rows,
    });
  if (action === "dismiss") {
    await db.query("DELETE FROM crm_inbox WHERE id=$1", [id]);
    return send(200);
  }
  if (action === "feed") {
    if (b.enable) {
      const token = randomBytes(32).toString("hex");
      await db.query(
        "INSERT INTO crm_settings VALUES('feed',to_jsonb($1::text)) ON CONFLICT(k) DO UPDATE SET v=excluded.v",
        [hash(token)],
      );
      return send(200, { token });
    }
    await db.query("DELETE FROM crm_settings WHERE k='feed'");
    return send(200);
  }
  if (action === "settings")
    return send(200, {
      key: (await keys(db)).publicKey,
      feed: !!(await db.query("SELECT k FROM crm_settings WHERE k='feed'"))
        .rowCount,
    });
  if (action === "subscribe" || action === "unsubscribe") {
    if (action === "unsubscribe") {
      await db.query("DELETE FROM crm_devices WHERE endpoint=$1", [
        sub.endpoint,
      ]);
      return send(200);
    }
    if (
      !/^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]*\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\/[^\s]+$/i.test(
        sub?.endpoint,
      ) ||
      JSON.stringify(sub).length > 5000
    )
      return send(400);
    await webpush.sendNotification(sub, "Erinnerungen sind aktiviert.", {
      vapidDetails: await keys(db),
      TTL: 300,
      timeout: 5000,
    });
    await db.query(
      "INSERT INTO crm_devices VALUES($1,$2) ON CONFLICT(endpoint) DO UPDATE SET sub=excluded.sub",
      [sub.endpoint, sub],
    );
    return send(200);
  }
  if (action === "files")
    return send(200, {
      files: (
        await db.query(
          "SELECT id,name,octet_length(body) AS size FROM crm_docs WHERE cid=$1 ORDER BY name",
          [cid],
        )
      ).rows,
    });
  if (action === "getFile") {
    const doc = (
      await db.query("SELECT body FROM crm_docs WHERE id=$1 AND cid=$2", [
        id,
        cid,
      ])
    ).rows[0];
    return doc ? send(200, { data: doc.body.toString("base64") }) : send(404);
  }
  if (action === "removeFile") {
    await db.query("DELETE FROM crm_docs WHERE id=$1 AND cid=$2", [id, cid]);
    return send(200);
  }
  if (action === "upload") {
    const bytes = Buffer.from(b.data, "base64"),
      ext = b.name.split(".").pop().toLowerCase();
    const magic = new Map([
      ["pdf", "25504446"],
      ["png", "89504e470d0a1a0a"],
      ["jpg", "ffd8ff"],
      ["jpeg", "ffd8ff"],
    ]).get(ext);
    if (
      !cid ||
      !magic ||
      !bytes.subarray(0, 8).toString("hex").startsWith(magic) ||
      bytes.length > 2000000 ||
      b.name.length > 200
    )
      return send(400);
    const added = await db.query(
      `INSERT INTO crm_docs SELECT $1,$2,$3,$4 WHERE EXISTS(SELECT 1 FROM aquise_state s, jsonb_array_elements(s.payload->'contacts') c WHERE c->>'cid'=$2) AND (SELECT coalesce(sum(octet_length(body)),0) FROM crm_docs)+$5<=200000000`,
      [randomUUID(), cid, b.name, bytes, bytes.length],
    );
    return send(added.rowCount ? 200 : 409);
  }
  return send(400);
}
export async function receive(db, req, send) {
  const raw =
    typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  if (raw.length > 15000) return send(400);
  let b;
  try {
    b = JSON.parse(raw);
  } catch {
    return send(400);
  }
  if (
    !b ||
    !["name", "email", "message", "submissionId"].every(
      (k) => typeof b[k] === "string" && b[k].trim(),
    ) ||
    !/^\S+@\S+\.\S+$/.test(b.email) ||
    b.message.length < 15
  )
    return send(400);
  const key = hash(
    "web" + (req.headers["x-vercel-forwarded-for"] || req.socket.remoteAddress),
  );
  const count = await db.query(
    `INSERT INTO aquise_limits VALUES($1,1,now()+interval '1 hour') ON CONFLICT(client) DO UPDATE SET attempts=CASE WHEN aquise_limits.expires<=now() THEN 1 ELSE aquise_limits.attempts+1 END, expires=CASE WHEN aquise_limits.expires<=now() THEN excluded.expires ELSE aquise_limits.expires END RETURNING attempts`,
    [key],
  );
  if (count.rows[0].attempts > 15) return send(429);
  const data = Object.fromEntries(
    ["name", "company", "email", "phone", "service", "message"].map((k) => [
      k,
      String(b[k] || "")
        .trim()
        .slice(0, k === "message" ? 10000 : 250),
    ]),
  );
  const inserted = await db.query(
    "INSERT INTO crm_inbox(id,data) SELECT $1,$2 WHERE (SELECT count(*) FROM crm_inbox)<500 ON CONFLICT DO NOTHING",
    [hash(b.submissionId), data],
  );
  return send(inserted.rowCount ? 201 : 202);
}
export async function remind(db, warnings = 0) {
  const day = today();
  await db.query(
    "DELETE FROM crm_inbox WHERE received<now()-interval '30 days'",
  );
  const devices = (await db.query("SELECT sub FROM crm_devices")).rows;
  if (!devices.length) return;
  const data = (await db.query("SELECT payload FROM aquise_state WHERE id=1"))
    .rows[0].payload;
  const n = openEvents(data).filter((t) => t.due <= day).length;
  const other =
    (data?.posts || []).some(
      (p) => p.day <= day && p.state !== "Veröffentlicht",
    ) ||
    data?.contacts.some(
      (c) =>
        (c.review && c.review <= day) ||
        (c.domainEnd &&
          c.domainEnd <=
            new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)) ||
        (!["Beendet", "Kontaktsperre"].includes(c.phase) &&
          items(c, "dispatch").some(
            (d) =>
              !d.reply &&
              d.day <=
                new Date(Date.now() - 5 * 86400000)
                  .toISOString()
                  .slice(0, 10) &&
              items(c, "quotes").some(
                (q) => q.number === d.number && q.until >= day,
              ) &&
              !items(c, "contracts").some((v) => v.source === d.number),
          )) ||
        items(c, "contracts").some(
          (v) =>
            v.notice &&
            v.notice <= day &&
            v.state === "Laufend" &&
            (!v.end || v.end >= day),
        ),
    );
  if (!n && !other && !warnings) return;
  if (
    !(
      await db.query(
        "INSERT INTO crm_settings VALUES('last',to_jsonb($1::text)) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE crm_settings.v<>excluded.v",
        [day],
      )
    ).rowCount
  )
    return;
  const vapidDetails = await keys(db);
  await Promise.all(
    devices.map(async ({ sub }) => {
      try {
        await webpush.sendNotification(
          sub,
          "Bitte prüfe deine Tagesplanung. " +
            n +
            " offene Termine bis heute." +
            (warnings ? " Website-Prüfungen mit Hinweis: " + warnings : ""),
          { vapidDetails, TTL: 28800, timeout: 5000 },
        );
      } catch (e) {
        if ([404, 410].includes(e.statusCode))
          await db.query("DELETE FROM crm_devices WHERE endpoint=$1", [
            sub.endpoint,
          ]);
      }
    }),
  );
}
export async function calendarFeed(db, token) {
  if (
    !/^[a-f0-9]{64}$/.test(token) ||
    !(
      await db.query(
        "SELECT k FROM crm_settings WHERE k='feed' AND v=to_jsonb($1::text)",
        [hash(token)],
      )
    ).rowCount
  )
    return null;
  const { payload, revision } = (
    await db.query("SELECT payload,revision FROM aquise_state WHERE id=1")
  ).rows[0];
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const rows = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Peters Digital Factory//CRM//DE",
    "X-WR-CALNAME:Akquise",
    "X-WR-TIMEZONE:Europe/Berlin",
  ];
  for (const t of openEvents(payload)) {
    const day = t.due.replaceAll("-", "");
    rows.push(
      "BEGIN:VEVENT",
      "UID:" + hash(t.uid) + "@peters-digital-factory.de",
      "SEQUENCE:" + revision,
      "DTSTAMP:" + stamp,
      t.time
        ? "DTSTART;TZID=Europe/Berlin:" +
            day +
            "T" +
            t.time.replace(":", "") +
            "00"
        : "DTSTART;VALUE=DATE:" + day,
      "DURATION:" + (t.time ? "PT15M" : "P1D"),
      "CLASS:PRIVATE",
      "SUMMARY:" +
        [t.kind, t.firma]
          .join(" - ")
          .replace(/[\r\n]/g, " ")
          .replace(/([\\,;])/g, "\\$1"),
      "END:VEVENT",
    );
  }
  return [...rows, "END:VCALENDAR", ""].join("\r\n");
}
