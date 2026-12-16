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

// Billing periods start on the agreed day. For missing anniversaries use month end.
globalThis.periodEnd = function (start, months) {
  if (!start || !Number.isInteger(+months) || +months <= 0 || +months > 600)
    return "";
  const [y, m, d] = start.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + Number(months), 0));
  const result =
    d > last.getUTCDate()
      ? last
      : new Date(Date.UTC(y, m - 1 + Number(months), d - 1));
  return result.toISOString().slice(0, 10);
};
globalThis.agreementMoney = function (q) {
  const once = Math.round(+q.setup * 100),
    monthly = Math.round(+q.monthly * 100);
  const total = once + monthly * Number(q.months),
    tax = Math.round((total * 19) / 100);
  return { once, monthly, total, tax, gross: total + tax };
};
globalThis.agreementValid = function (q) {
  const { once, monthly, total } = agreementMoney(q);
  return (
    [once, monthly, total].every((n) => Number.isSafeInteger(n) && n >= 0) &&
    total > 0 &&
    Number.isInteger(+q.months) &&
    +q.months >= 0 &&
    +q.months <= 600 &&
    (!monthly || +q.months > 0)
  );
};
