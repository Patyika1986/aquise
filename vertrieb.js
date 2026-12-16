// Activities share the existing history format to keep old contacts and backups readable.
const mediaTypes = [
  "Notiz",
  "E-Mail",
  "Persönliches Treffen",
  "Videotermin",
  "Facebook",
  "Instagram",
  "LinkedIn",
  "WhatsApp",
  "Website",
  "Sonstiges",
];
const results = [
  "Ohne Ergebnis",
  "Antwort ausstehend",
  "Interesse",
  "Frage offen",
  "Angebot angefragt",
  "Angebot verschickt",
  "Entscheidung vertagt",
  "Zusage",
  "Absage",
  "Sonstiges",
];
const reasons = [
  "Nicht erfasst",
  "Budget",
  "Zeitpunkt",
  "Anderer Anbieter",
  "Kein Bedarf",
  "Keine Rückmeldung",
  "Leistung passt nicht",
  "Sonstiges",
];
const origins = [
  "Unbekannt",
  "Empfehlung",
  "Eigene Recherche",
  "Website",
  "Google",
  "Facebook",
  "Instagram",
  "TikTok",
  "LinkedIn",
  "Veranstaltung",
  "Bestandskunde",
  "Sonstiges",
];
const euro = (n) =>
  n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const valueOfDeal = (c) =>
  Number.isFinite(Number(c.value)) ? Number(c.value) : 0;
const isOpportunity = (c) =>
  ["Anfrage", "Gespräch", "Angebot"].includes(c.phase);
const missingDate = (c) => isOpportunity(c) && !c.due;
const expired = (c) => isOpportunity(c) && c.expected && c.expected < today();
let salesFilter = "Aktive Chancen",
  sourceChoice = "Alle Quellen",
  journalSearch = "",
  journalOnly = false;
function duplicateOf(c, index) {
  const name = (x) => (x || "").toLowerCase().replace(/[^\p{L}\d]/gu, "");
  const phone = (x) =>
    (x || "").replace(/\D/g, "").replace(/^(0049|49)0?/, "0");
  const mail = (x) => (x || "").trim().toLowerCase();
  return db.contacts.find(
    (other, j) =>
      index !== j &&
      ((name(c.firma) && name(c.firma) === name(other.firma)) ||
        (mail(c.email) && mail(c.email) === mail(other.email)) ||
        (phone(c.phone).length >= 6 && phone(c.phone) === phone(other.phone))),
  );
}
function dealInputs(c) {
  return `<details class="dealfields" ${c.expected || c.loss || c.origin ? "open" : ""}><summary>Verkaufschance & Herkunft</summary>
 <div class="grid">${field("origin", "Wie kam der Kontakt zustande?", c.origin, origins)}${field("expected", "Entscheidung erwartet am", c.expected, "date")}${field("decision", "Wer entscheidet?", c.decision)}${field("loss", "Absagegrund bei „Beendet“", c.loss, reasons)}</div></details>`;
}
function trackPhase(x, old) {
  if (x.phase !== old.phase) {
    if (old.phase)
      record(
        x,
        old.phase +
          " → " +
          x.phase +
          (x.phase === "Beendet" && x.loss ? " · " + x.loss : ""),
      );
    x.phaseSince = today();
  }
  if (x.phase !== "Beendet") x.loss = "";
}
function latestResult(c) {
  return logs(c)
    .filter((a) => a.activity && a.result)
    .sort((a, b) => (b.day + b.hour).localeCompare(a.day + a.hour))[0];
}
function noteLine(c) {
  const items = logs(c).filter((a) => a.activity);
  const pinned = items.find((a) => a.pinned);
  const latest = latestResult(c);
  const preview = pinned || items[0];
  if (!preview) return "";
  return `<small class="note-preview">${pinned ? "★ " : " "}${esc(preview.text.slice(0, 115))}${preview.text.length > 115 ? "…" : ""}</small>${latest && (latest.text !== preview.text || latest.at !== preview.at) ? `<small>Letztes Ergebnis · ${esc(latest.result)} · ${esc(latest.at)}</small>` : ""}`;
}
function timeline(c, i) {
  const items = logs(c);
  return (
    items
      .map((item, k) => ({ item, k }))
      .sort((a, b) => Number(!!b.item.pinned) - Number(!!a.item.pinned))
      .map(
        ({ item, k }) =>
          `<div class="event ${item.pinned ? "pinned" : ""}"><small>${item.pinned ? "★ Angeheftet · " : ""}${esc(item.at)}${item.changed ? " · bearbeitet" : ""}</small><div class="copy">${esc(item.text)}</div>
 ${item.activity ? `<div class="tools"><button type="button" onclick="activity(${i},${k})">Eintrag bearbeiten</button><button type="button" onclick="deleteActivity(${i},${k})">Eintrag löschen</button></div>` : ""}</div>`,
      )
      .join("") || "<p>Noch kein Eintrag für diesen Kontakt.</p>"
  );
}
function deleteActivity(i, k) {
  const c = db.contacts[i],
    items = logs(c);
  if (
    !items[k]?.activity ||
    !confirm(
      "Diesen Eintrag endgültig löschen? Die Verkaufsphase und geplante Termine bleiben bestehen.",
    )
  )
    return;
  items.splice(k, 1);
  c.history = JSON.stringify(items);
  commit();
}
function activity(i, k = -1) {
  const c = (editingContact = db.contacts[i]),
    items = logs(c),
    old = items[k] || {},
    create = k === -1;
  const allowed = create && c.phase !== "Kontaktsperre";
  const followups = [
    "Unverändert",
    ...(c.due ? ["Termin erledigt"] : []),
    "Termin planen",
  ];
  dialogForm(
    c.firma,
    `
 <p>${esc([c.person, c.topic, c.phase].filter(Boolean).join(" · "))}</p>
 <div class="grid">${field("medium", "Kontaktweg", old.medium, mediaTypes)}${field("day", "Datum", old.day || today(), "date")}${field("outcome", "Ergebnis", old.result, results)}${field("hour", "Uhrzeit", old.hour || clockNow(), "time")}</div>
 <label>Notiz oder konkretes Resultat<textarea name="memo" rows="4" placeholder="Was war wichtig? Was wurde vereinbart?" maxlength="8000">${esc(old.memo)}</textarea></label>
 <label class="tools"><input type="checkbox" name="pin" ${old.pinned ? "checked" : ""}> Oben anheften</label>
 ${
   allowed
     ? `<fieldset><legend>Verkauf & nächster Schritt</legend>
 <small>Aktuell · ${esc(c.phase)}${pending(c) ? " · " + esc(appointment(c)) : ""}</small>
 <div class="grid">${field("stage", "Phase nach dem Kontakt", c.phase, phases)}${field("amount", "Wert netto (€)", c.value, "number")}${field("reason", "Absagegrund", c.loss, reasons)}${field("follow", "Termin", null, followups)}</div>
 <small>Die Phase wählst du selbst. „Beendet“ und „Kontaktsperre“ entfernen den offenen Termin. Es wird nichts versendet.</small></fieldset>${schedule({ kind: kinds[0] })}`
     : "<small>Dieser Eintrag ändert keine Phase, Freigabe oder Termine.</small>"
 }
 ${create ? `<details><summary>Verlauf · ${items.length}</summary><div id="timeline">${timeline(c, i)}</div></details>` : ""}`,
    (f) => {
      const memo = f.memo.trim(),
        result = f.outcome === results[0] ? "" : f.outcome;
      if (!memo && (!result || result === "Sonstiges"))
        return alert("Bitte eine Notiz oder ein konkretes Ergebnis eintragen.");
      const x = { ...c };
      if (allowed) {
        x.phase = f.stage;
        x.value = f.amount;
        x.loss = f.stage === "Beendet" ? f.reason : "";
        if (
          closed(x) ||
          f.follow === "Termin erledigt" ||
          f.follow === "Termin planen"
        ) {
          if (c.due)
            record(
              x,
              (closed(x)
                ? "Entfernt"
                : f.follow === "Termin erledigt"
                  ? "Erledigt"
                  : "Ersetzt") +
                " · " +
                appointment(c),
            );
          if (c.kind === "Rückruf" && ["Rückruf", "Beides"].includes(c.permit))
            x.permit = c.permit === "Beides" ? "E-Mail" : "Keine Freigabe";
          clearTask(x);
          if (closed(x)) {
            x.permit = "Keine Freigabe";
            x.proof = "";
          } else if (f.follow === "Termin planen") {
            Object.assign(x, {
              kind: f.kind,
              next: f.next.trim(),
              due: f.due,
              time: f.time,
            });
            if (!validate(x)) return;
            record(x, "Geplant · " + appointment(x));
          }
        }
        trackPhase(x, c);
        if (x.phase !== c.phase) phaseFilter = "";
      }
      const note = {
        activity: true,
        at: pretty(f.day) + " · " + f.hour,
        day: f.day,
        hour: f.hour,
        medium: f.medium,
        result,
        memo,
        pinned: !!f.pin,
        changed: !create,
        text:
          [f.medium, result].filter(Boolean).join(" · ") +
          (memo ? "\n" + memo : ""),
      };
      const history = logs(x);
      if (create) history.unshift(note);
      else history[k] = note;
      x.history = JSON.stringify(history);
      db.contacts[i] = x;
      outcomeFilter = "";
      if (page === 0) scope = "Offen";
      commit();
    },
    create ? "Eintrag speichern" : "Änderungen speichern",
  );
  const form = $("modal").querySelector("form"),
    el = form.elements;
  el.day.required = el.hour.required = true;
  el.day.max = today();
  if (!create) return;
  form.querySelector("#timeline")?.addEventListener(
    "click",
    (e) => {
      if (
        e.target.closest("button") &&
        (el.memo.value ||
          el.outcome.selectedIndex ||
          el.pin.checked ||
          (el.stage?.value !== c.phase && allowed) ||
          el.follow?.selectedIndex) &&
        !confirm("Den nicht gespeicherten Entwurf verwerfen?")
      )
        e.stopPropagation();
    },
    true,
  );
  if (!allowed) return;
  el.amount.step = "0.01";
  el.amount.min = 0;
  function update() {
    const ending = closed({ phase: el.stage.value });
    el.reason.parentElement.hidden = el.stage.value !== "Beendet";
    el.follow.parentElement.hidden = ending;
    const planning = !ending && el.follow.value === "Termin planen";
    $("schedule").hidden = !planning;
    for (const name of ["kind", "next", "due", "time"])
      el[name].disabled = !planning;
    el.due.required = planning;
  }
  el.stage.onchange = el.follow.onchange = update;
  update();
}
function focusSales(choice) {
  salesFilter = choice;
  sourceChoice = "Alle Quellen";
  go(5);
}
function attention() {
  const missing = db.contacts.filter(missingDate).length,
    wait = db.contacts.filter(expired).length;
  return `<div class="attention"><b>Vertrieb</b><button onclick="focusSales('Ohne Termin')">${missing} Chancen ohne Termin →</button><button onclick="focusSales('Entscheidung überfällig')">${wait} Entscheidungen überfällig →</button><button onclick="focusSales('Verlauf')">Verlauf öffnen →</button></div>`;
}
const filters = {
  "Aktive Chancen": isOpportunity,
  "Ohne Termin": missingDate,
  "Entscheidung überfällig": expired,
  Recherche: (c) => c.phase === "Recherche",
  Anfrage: (c) => c.phase === "Anfrage",
  Gespräch: (c) => c.phase === "Gespräch",
  Angebot: (c) => c.phase === "Angebot",
  Gewonnen: (c) => c.phase === "Gewonnen",
  Beendet: (c) => c.phase === "Beendet",
  Verlauf: () => true,
};
function sales() {
  const contacts = db.contacts.filter(
    (c) =>
      sourceChoice === "Alle Quellen" ||
      (c.origin || origins[0]) === sourceChoice,
  );
  const won = contacts.filter(filters.Gewonnen),
    lost = contacts.filter(filters.Beendet);
  const fraction =
    won.length + lost.length
      ? Math.round((100 * won.length) / (won.length + lost.length)) + " %"
      : "–";
  const selected = contacts.filter(filters[salesFilter]);
  const summary = Object.entries(filters)
    .filter(([key]) => !["Verlauf", "Recherche"].includes(key))
    .map(([key, fn], i) => {
      const a = contacts.filter(fn);
      return `<button class="${key === salesFilter ? "on" : ""}" onclick="salesFilter=Object.keys(filters)[${Object.keys(filters).indexOf(key)}];render()"><span>${key}</span><b>${a.length}</b><small>${euro(a.reduce((s, c) => s + valueOfDeal(c), 0))}</small></button>`;
    })
    .join("");
  const tally = new Map();
  for (const c of lost) {
    const r = c.loss || reasons[0];
    tally.set(r, (tally.get(r) || 0) + 1);
  }
  return `<section class="sales"><div class="row"><h2>Verkaufschancen</h2><select aria-label="Herkunft" onchange="sourceChoice=this.value;render()">${options(["Alle Quellen", ...origins], sourceChoice)}</select></div>
 <p>Aktueller Stand · Eine Chance je Kontakt. Werte netto, fehlende Beträge zählen als 0 €. „Aktiv“ umfasst Anfrage, Gespräch und Angebot.</p>
 <div class="deals">${summary}</div>
 <p><b>Abschlussquote ${fraction}</b> · ${won.length} gewonnen von ${won.length + lost.length} gewonnenen und beendeten Kontakten. Kontaktsperren bleiben außen vor.</p>
 ${lost.length ? `<details><summary>Absagegründe</summary>${Array.from(tally, ([reason, n]) => `<p>${esc(reason)} · ${n}</p>`).join("")}</details>` : ""}
 <div class="tools"><button onclick="salesFilter='Recherche';render()">Recherche · ${contacts.filter(filters.Recherche).length}</button><button class="${salesFilter === "Verlauf" ? "on" : ""}" onclick="salesFilter='Verlauf';render()">Verlauf aller Kontakte</button></div></section>
 <section><h2>${esc(salesFilter)}</h2>${
   salesFilter === "Verlauf"
     ? `<div class="tools"><input type="search" id="journalQuery" value="${esc(journalSearch)}" placeholder="Firma oder Stichwort" oninput="journalSearch=this.value;drawJournal()"><label><input type="checkbox" ${journalOnly ? "checked" : ""} onchange="journalOnly=this.checked;drawJournal()"> Nur angeheftete</label></div><div id="journal"></div>`
     : selected
         .sort(byTime)
         .map(
           (c) =>
             `<div class="deal"><small>${euro(valueOfDeal(c))} · ${esc(c.origin || "Herkunft offen")}${c.expected && isOpportunity(c) ? " · Entscheidung " + esc(pretty(c.expected)) : ""}${c.loss ? " · " + esc(c.loss) : ""}</small>${entry(c)}</div>`,
         )
         .join("") ||
       '<p class="empty">Keine passenden Kontakte für diese Auswahl.</p>'
 }</section>`;
}
function drawJournal() {
  const entries = db.contacts
    .flatMap((c, i) =>
      sourceChoice !== "Alle Quellen" &&
      (c.origin || origins[0]) !== sourceChoice
        ? []
        : logs(c).map((item, k) => ({ item, c, i, k })),
    )
    .filter(
      ({ item, c }) =>
        (!journalOnly || item.pinned) &&
        (c.firma + " " + item.text)
          .toLowerCase()
          .includes(journalSearch.trim().toLowerCase()),
    );
  const stamp = (x) =>
    x.item.day
      ? x.item.day + " " + x.item.hour
      : x.item.stamp ||
        x.item.at.replace(/^(\d+)\.(\d+)\.(\d\d), /, "20$3-$2-$1 ");
  entries.sort((a, b) => stamp(b).localeCompare(stamp(a)));
  $("journal").innerHTML =
    entries
      .map(
        ({ c, i, item, k }) =>
          `<div class="event"><small>${esc(item.at)} · ${esc(c.firma)} ${item.pinned ? "★" : ""}</small><div class="copy">${esc(item.text)}</div><div class="tools"><button onclick="activity(${i})">Notiz / Ergebnis</button>${item.activity ? `<button onclick="activity(${i},${k})">Eintrag bearbeiten</button>` : ""}<button onclick="edit(${i})">Kontakt öffnen</button></div></div>`,
      )
      .join("") || '<p class="empty">Noch keine passenden Einträge.</p>';
}
