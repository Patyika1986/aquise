// The same normalized keys drive entry checks, the review list and suppression.
const STOP = "Kontaktsperre";
function keysOf(c) {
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
}
function matches(c, other) {
  const a = keysOf(c);
  return keysOf(other)
    .filter((k) => a.includes(k))
    .map((k) => k.split(":")[0])
    .join(", ");
}
function duplicateOf(c, index) {
  return db.contacts.find((o, j) => j !== index && matches(c, o));
}
function collision(x, i, ignoreTrash = null) {
  const hit =
    db.blacklist.find((o) => matches(x, o)) ||
    duplicateOf(x, i) ||
    db.trash?.find((o) => o !== ignoreTrash && matches(x, o));
  if (!hit) return "";
  const type = db.blacklist.includes(hit)
    ? "Kontaktsperre · Keine Kontaktaufnahme"
    : db.contacts.includes(hit)
      ? "Doppelkontakt · Bestehenden Eintrag verwenden"
      : "Bereits im Papierkorb · Dort wiederherstellen";
  return type + " · " + hit.firma + " (" + matches(x, hit) + ")";
}
function reconcile(data, prior = []) {
  const list = (data.blacklist ??= []);
  for (const item of prior)
    if (!list.some((o) => o.id === item.id && sameIdentity(item, o)))
      list.push(item);
  const contacts = [...data.contacts, ...(data.trash || [])];
  const known = new Set(list.flatMap(keysOf));
  const seen = new Set(list.map(identity));
  // Include legacy stops, then follow linked variants even if records appear in reverse order.
  let added;
  do {
    added = false;
    for (const c of contacts) {
      if (c.phase !== STOP && !keysOf(c).some((k) => known.has(k))) continue;
      if (!seen.has(identity(c))) {
        list.push({
          id: crypto.randomUUID(),
          firma: c.firma,
          phone: c.phone || "",
          email: c.email || "",
          day: today(),
          reason:
            c.phase === STOP
              ? "Kontaktsperre"
              : "Übereinstimmende Kontaktdaten",
        });
        seen.add(identity(c));
        keysOf(c).forEach((k) => known.add(k));
        added = true;
      }
      if (c.phase !== STOP)
        record(c, "Kontaktsperre durch übereinstimmende Kontaktdaten");
      c.phase = STOP;
      c.permit = "Keine Freigabe";
      c.proof = "";
      clearTask(c);
    }
  } while (added);
}
function identity(c) {
  return JSON.stringify(keysOf(c));
}
function sameIdentity(a, b) {
  return identity(a) === identity(b);
}
function stopContact(i = -1) {
  const c = db.contacts[i];
  dialogForm(
    "Auf die Sperrliste setzen",
    (c
      ? "<p><b>" + esc(c.firma) + "</b></p>"
      : field("firma", "Firma *") +
        field("phone", "Telefon", "", "tel") +
        field("email", "E-Mail", "", "email")) +
      field("reason", "Grund", "Kontakt unerwünscht", [
        "Kontakt unerwünscht",
        "Werbewiderspruch",
        "Eigene Entscheidung",
      ]) +
      "<p>Alle passenden Einträge werden für alle Kontaktwege gesperrt. Offene Termine und Freigaben entfallen. Firma, Telefon, E-Mail und Sperrgrund bleiben auch nach dem Löschen auf der Sperrliste.</p>",
    (f) => {
      const { firma, phone = "", email = "" } = c || f;
      if (!keysOf({ firma })[0]) return alert("Bitte eine Firma angeben.");
      if (db.blacklist.some((o) => sameIdentity(o, { firma, phone, email })))
        return alert("Bereits gesperrt.");
      db.blacklist.unshift({
        id: crypto.randomUUID(),
        day: today(),
        firma,
        phone,
        email,
        reason: f.reason,
      });
      commit();
    },
    "Jetzt sperren",
  );
}
function releaseStop(i) {
  const item = db.blacklist[i];
  const linked = new Set([item]);
  const keys = new Set(keysOf(item));
  let n;
  do {
    n = linked.size;
    for (const o of db.blacklist)
      if (keysOf(o).some((k) => keys.has(k))) {
        linked.add(o);
        keysOf(o).forEach((k) => keys.add(k));
      }
  } while (n !== linked.size);
  dialogForm(
    "Sperre aufheben",
    "<p>" +
      [...linked].map((o) => esc(o.firma)).join(" · ") +
      "</p><p>Nur bei einer Fehleingabe oder einem dokumentierten Widerruf der Sperre. Alle hier genannten Einträge werden entsperrt. Alte Freigaben und Termine bleiben entfernt.</p>" +
      field("why", "Begründung *"),
    (f) => {
      if (!f.why.trim()) return alert("Bitte die Aufhebung begründen.");
      if (
        !confirm("Sperre für " + linked.size + " Einträge wirklich aufheben?")
      )
        return;
      for (const c of [...db.contacts, ...(db.trash || [])])
        if (c.phase === STOP && keysOf(c).some((k) => keys.has(k))) {
          c.phase = "Beendet";
          record(c, "Sperre aufgehoben · " + f.why.trim());
        }
      db.blacklist = db.blacklist.filter((o) => !linked.has(o));
      commit();
    },
    "Sperre aufheben",
  );
}
let duplicateSet = new Set();
function duplicates() {
  const buckets = new Map(),
    hits = new Set();
  for (const c of db.contacts)
    for (const key of keysOf(c)) {
      if (buckets.has(key)) {
        hits.add(buckets.get(key));
        hits.add(c);
      } else buckets.set(key, c);
    }
  return hits;
}
function protectionPanel() {
  const hits = duplicateSet;
  return `<div class="tools" style="margin-top:14px"><button class="${trashView === "stop" ? "on" : ""}" onclick="trashView='stop';render()">Sperrliste · ${db.blacklist.length}</button><button class="${trashView === "dupes" ? "on" : ""}" onclick="trashView='dupes';render()">Dubletten prüfen · ${hits.size}</button></div>`;
}
function renderProtection() {
  if (trashView === "stop") {
    $("list").innerHTML =
      '<p>Für alle Kontaktwege gesperrt. Die Sperre bleibt auch nach dem Löschen des Kontakts bestehen.</p><button onclick="stopContact()">＋ Betrieb sperren</button><input id="stopQuery" type="search" placeholder="Sperrliste durchsuchen" oninput="filterStops(this.value)"><div id="stops" class="entries"></div>';
    filterStops("");
    return;
  }
  $("list").innerHTML =
    "<p>Bei Treffern pausieren Anruf und Terminanzeige. Prüfe beide Einträge, übertrage wichtige Notizen und korrigiere oder lösche den doppelten Kontakt.</p>" +
    ([...duplicateSet].map((c) => entry(c)).join("") ||
      "<small>Keine Dubletten gefunden.</small>");
}
function filterStops(q) {
  $("stops").innerHTML =
    db.blacklist
      .map((o, i) =>
        [o.firma, o.phone, o.email, o.reason]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase())
          ? `<div class="entry"><div class="info"><strong>${esc(o.firma)}</strong><small>${esc([o.phone, o.email].filter(Boolean).join(" · "))}</small><small>${esc(o.reason)} · erfasst am ${esc(pretty(o.day))}</small></div><button onclick="releaseStop(${i})">Sperre aufheben</button></div>`
          : "",
      )
      .join("") || "<small>Keine Einträge.</small>";
}
function recentTouch(c) {
  return [
    c.called,
    c.dialDay,
    ...logs(c)
      .filter((l) => l.activity && l.medium !== "Notiz")
      .map((l) => l.day),
  ]
    .filter(Boolean)
    .sort()
    .at(-1);
}
function callable(c) {
  return (
    !closed(c) &&
    !duplicateSet.has(c) &&
    ["Beides", "Rückruf"].includes(c.permit) &&
    /^[+]?\d{5,}$/.test((c.phone || "").replace(/[^+0-9]/g, ""))
  );
}
async function dial(i) {
  const c = db.contacts[i];
  if (!active || busy || dirty || blocked || !c || !callable(c))
    return alert("Bitte Synchronisierung prüfen und erneut versuchen.");
  const last = recentTouch(c);
  if (
    c.kind === "Rückruf" &&
    (c.due > today() || (c.due === today() && c.time > clockNow()))
  )
    return alert("Der Rückruf ist erst für " + appointment(c) + " vereinbart.");
  if (
    !confirm(
      c.firma +
        " · " +
        c.phone +
        "\n" +
        (last
          ? "Letzter Kontakt oder Versuch am " + pretty(last) + ".\n"
          : "") +
        (last >= today()
          ? "Heute bereits erfasst. Erneuter Anruf ausdrücklich vereinbart?"
          : "Anrufversuch speichern und Telefon öffnen?"),
    )
  )
    return;
  if (
    last >= today() &&
    prompt(
      "Zum Schutz vor doppelten Anrufen bitte JA eingeben, wenn ein weiterer Anruf vereinbart wurde.",
    )
      ?.trim()
      .toUpperCase() !== "JA"
  )
    return;
  // Reserve the attempt via revision check before handing off to the phone.
  busy = true;
  const next = { ...c, dialDay: today() };
  record(next, "Wählversuch gestartet · Ergebnis noch separat erfassen");
  const payload = {
    ...db,
    contacts: db.contacts.map((o) => (o === c ? next : o)),
  };
  $("workspace").inert = true;
  try {
    const result = await api("write", { revision, payload });
    revision = result.revision;
    db = payload;
    render();
    location.href = "tel:" + c.phone.replace(/[^+0-9]/g, "");
  } catch (e) {
    if (e.code === 401) lock("Bitte melde dich erneut an.");
    alert(
      "Kein Anruf gestartet. Datenstand oder Verbindung prüfen und neu laden.",
    );
  } finally {
    busy = false;
    $("workspace").inert = false;
  }
}
