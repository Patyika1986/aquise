// Shared by the browser, calendar and notification worker.
globalThis.crmKeys = function (c) {
  const raw = (c.firma || "")
    .toLowerCase()
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .replaceAll("&", "und")
    .trim();
  const full = raw.replace(/[^\p{L}\d]/gu, "");
  const base = raw
    .replace(/\s+(ag|kg|ug|e\.?\s*k\.?)$/, "")
    .replace(/[^\p{L}\d]/gu, "");
  const short = base.replace(
    /(?:gmbhundcokg|gmbhcokg|gmbh|ughaftungsbeschraenkt|gbr|ohg)$/,
    "",
  );
  const name = short.length >= 2 ? short : full;
  const phone = (c.phone || "").replace(/\D/g, "").replace(/^(0049|49)0?/, "0");
  const email = (c.email || "").trim().toLowerCase();
  return [
    name && "Firma:" + name,
    phone.length >= 5 && "Telefon:" + phone,
    email && "E-Mail:" + email,
  ].filter(Boolean);
};
globalThis.items = function (c, key) {
  try {
    const a = JSON.parse(c[key] || "[]");
    return Array.isArray(a)
      ? a.filter(
          (x) =>
            x &&
            typeof x === "object" &&
            Object.values(x).every((v) => typeof v === "string"),
        )
      : [];
  } catch {
    return [];
  }
};
globalThis.openEvents = function (data) {
  const rows = data?.contacts || [],
    seen = new Set(),
    dupes = new Set();
  for (const c of rows)
    for (const k of crmKeys(c)) {
      if (seen.has(k)) dupes.add(k);
      seen.add(k);
    }
  const stopped = new Set(
    [
      ...(data?.blacklist || []),
      ...rows.filter((c) => c.phase === "Kontaktsperre"),
    ].flatMap(crmKeys),
  );
  return rows.flatMap((c, i) =>
    ["Beendet", "Kontaktsperre"].includes(c.phase) ||
    crmKeys(c).some((k) => dupes.has(k) || stopped.has(k))
      ? []
      : [c, ...items(c, "tasks")]
          .map((t, j) => ({
            i,
            j: j - 1,
            uid: c.cid + "-" + (j ? t.id : "main"),
            firma: c.firma,
            priority: c.priority,
            due: t.due,
            time: t.time,
            kind: t.kind,
            next: t.next,
          }))
          .filter(
            (t) =>
              /^\d{4}-\d\d-\d\d$/.test(t.due) &&
              (!t.time || /^\d\d:\d\d$/.test(t.time)),
          ),
  );
};
