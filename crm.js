const outcomes = [
  "Angerufen – nicht erreicht",
  "Mailbox",
  "Gesprochen",
  "Rückruf vereinbart",
  "Interesse",
  "Termin vereinbart",
  "Angebot gewünscht",
  "Kein Interesse",
  "Kontaktsperre",
];
const kinds = [
  "Wiedervorlage",
  "Rückruf",
  "Besprechung",
  "E-Mail",
  "Angebot nachfassen",
];
const priorities = ["Normal", "Hoch", "Niedrig"];
let scope = "Offen",
  searchTerm = "",
  phaseFilter = "",
  resultFilter = "",
  priorityFilter = "",
  outcomeFilter = "",
  trashView = false;
const closed = (c) => ["Beendet", "Kontaktsperre"].includes(c.phase);
const pretty = (d) => (d ? d.split("-").reverse().join(".") : "");
const clockNow = () => new Date().toTimeString().slice(0, 5);
const when = (c) => (c.due || "9999-12-31") + (c.time || "24:00");
const pending = (c) => !!c.due && !closed(c) && !duplicateSet.has(c);
const late = (c) =>
  c.due < date ||
  (date === today() && c.due === date && c.time && c.time < clockNow());
const byTime = (a, b) =>
  when(a).localeCompare(when(b)) ||
  Number(b.priority === "Hoch") - Number(a.priority === "Hoch");
function logs(c) {
  try {
    let a = JSON.parse(c.history || "[]");
    return Array.isArray(a)
      ? a.filter(
          (x) => x && typeof x.text === "string" && typeof x.at === "string",
        )
      : [];
  } catch {
    return [];
  }
}
function record(c, text) {
  c.history = JSON.stringify([
    {
      at: new Date().toLocaleString("de-DE", {
        dateStyle: "short",
        timeStyle: "short",
      }),
      stamp: today() + " " + clockNow(),
      text,
    },
    ...logs(c),
  ]);
}
function clearTask(c) {
  c.due = "";
  c.time = "";
  c.kind = "";
  c.next = "";
}
function appointment(c) {
  return [c.kind || "Wiedervorlage", pretty(c.due), c.time, c.next]
    .filter(Boolean)
    .join(" · ");
}
function commit(next = null) {
  const m = $("modal"),
    owner = m.open ? m.dataset.owner : "",
    target = m.dataset.target;
  save();
  m.close();
  continuedCid = next?.cid || "";
  render();
  const i = owner ? db.contacts.findIndex((c) => c.cid === owner) : -1;
  if (i >= 0) fileView(i, target);
}
function agenda() {
  const events = openEvents(db).sort(byTime);
  const groups = {
    Offen: events.filter((c) => c.due <= date),
    Überfällig: events.filter(late),
    "Am Plandatum": events.filter((c) => c.due === date),
    Rückrufe: events.filter((t) => t.due === date && t.kind === "Rückruf"),
    Danach: events.filter((c) => c.due > date),
  };
  const due = groups[scope];
  const calls = groups["Am Plandatum"].filter((c) => c.kind === "Rückruf");
  return `<section id="appointments" class="agenda"><div class="row"><div><h2>Termine & Rückrufe</h2><small>${pretty(date)} · ${calls.length} Rückrufe an diesem Tag · Offen umfasst alle Termine bis einschließlich Plandatum.</small></div><button class="primary" onclick="edit()">＋ Kontakt anlegen</button></div>
 <div class="metrics">${Object.entries(groups)
   .map(
     ([k, a]) =>
       `<button class="${scope === k ? "on" : ""}" onclick="scope='${k}';render()">${k}<b class="${k === "Überfällig" && a.length ? "late" : ""}">${a.length}</b></button>`,
   )
   .join("")}</div>
 <div class="entries">${due.map((t) => (t.j < 0 ? entry(db.contacts[t.i], true) : extraEntry(t))).join("") || '<p class="empty">Keine Termine in dieser Ansicht.</p>'}</div>
 ${due.length ? '<small style="margin-top:12px">Kalender ↓ speichert eine einmalige Kopie (.ics). Verschiebungen später im Kalender separat ändern.</small>' : ""}
 ${scope === "Offen" && groups.Danach.length ? `<button style="margin-top:12px" onclick="scope='Danach';render()">Danach · ${esc(pretty(groups.Danach[0].due))} · ${esc(groups.Danach[0].firma)} →</button>` : ""}${duplicateSet.size ? `<button onclick="trashView='dupes';go(1)">Dubletten prüfen · ${duplicateSet.size} Einträge pausiert</button>` : ""}${attention()}</section>`;
}
function entry(c, scheduled = false) {
  const i = db.contacts.indexOf(c),
    locked = c.phase === "Kontaktsperre";
  const twin = duplicateSet.has(c) && duplicateOf(c, i);
  const last = recentTouch(c);
  const phoneAllowed = callable(c);
  return `<div class="entry">${scheduled ? `<div class="slot ${late(c) ? "late" : ""}">${esc(pretty(c.due))} <time>${esc(c.time || "Ganztägig")}</time><small>${esc(c.kind || kinds[0])}</small></div>` : ""}
 <button class="info" onclick="fileView(${i})"><strong>${esc(c.firma)}</strong> <span class="badge ${locked ? "stop" : c.phase === "Gewonnen" ? "ok" : ""}">${esc(c.phase)}</span> ${c.priority === "Hoch" ? '<span class="badge hot">Hohe Priorität</span>' : ""}
 <small>${esc([c.person, c.phone, c.topic].filter(Boolean).join(" · "))}</small>
 ${c.result ? `<small>Letzter Anruf · ${esc(pretty(c.called))} · ${esc(c.result)}</small>` : ""}
 ${twin ? `<small class="late">Dublettenverdacht · ${esc(twin.firma)} · ${esc(matches(c, twin))}</small>` : ""}
 ${last ? `<small class="${last === today() ? "late" : ""}">Letzter Kontakt oder Versuch · ${esc(pretty(last))}${last === today() ? " · Heute bereits erfasst" : ""}</small>` : ""}
 ${noteLine(c)}<small>${esc(scheduled ? c.next : pending(c) ? appointment(c) : c.next)}</small></button>
 <div class="tools"><button onclick="fileView(${i})">Akte · ${Number(!!c.due) + items(c, "tasks").length} Termine</button><button class="on" onclick="activity(${i})">Notiz / Ergebnis</button>${phoneAllowed ? `<button onclick="dial(${i})">Anrufen</button>` : ""}
 ${!locked ? `<button class="danger" onclick="stopContact(${i})">Sperren</button>` : ""}
 ${!locked && !twin ? `<button class="on" onclick="logCall(${i})">Anruf erfassen</button>` : ""}
 ${scheduled ? `<button onclick="edit(${i},true)">Verschieben</button><button title="Kalenderkopie herunterladen" onclick="calendar(${i})">Kalender ↓</button><button onclick="finish(${i})">Erledigt</button>` : `<button onclick="edit(${i})">Bearbeiten</button><button class="danger" onclick="removeContact(${i})">Löschen</button>`}</div></div>`;
}
function finish(i) {
  const c = db.contacts[i];
  if (
    !confirm(
      appointment(c) +
        " bei " +
        c.firma +
        " erledigt? Für Gesprächsnotizen stattdessen „Anruf erfassen“ wählen.",
    )
  )
    return;
  record(c, "Erledigt · " + appointment(c));
  if (c.kind === "Rückruf" && c.permit === "Rückruf")
    c.permit = "Keine Freigabe";
  else if (c.kind === "Rückruf" && c.permit === "Beides") c.permit = "E-Mail";
  clearTask(c);
  commit();
}
function removeContact(i) {
  const c = db.contacts[i];
  if (
    !confirm(
      c.firma +
        " mit Gesprächsverlauf in den Papierkorb verschieben? Offene Termine werden ausgeblendet.",
    )
  )
    return;
  (db.trash ??= []).unshift({ ...c, removed: today() });
  db.contacts.splice(i, 1);
  commit();
}
function recover(i, purge = false) {
  const c = db.trash[i];
  if (
    purge &&
    !confirm(
      (c.phase === STOP ? "Sperrliste bleibt erhalten. " : "") +
        c.firma +
        " inklusive Dokumenten, Angeboten, Verträgen und Verlauf endgültig löschen? Das lässt sich in der App nicht rückgängig machen.",
    )
  )
    return;
  if (!purge) {
    const other = duplicateOf(c, -1);
    if (other) return alert("Bereits vorhanden · " + other.firma);

    delete c.removed;
    db.contacts.push(c);
  }
  db.trash.splice(i, 1);
  commit();
}
function pipeline() {
  const offers = db.contacts.filter((c) => c.phase === "Angebot");
  const amount = offers.reduce((sum, c) => sum + (Number(c.value) || 0), 0);
  return `<small>Offene Angebote · ${offers.length} · ${amount.toLocaleString("de-DE", { style: "currency", currency: "EUR" })} netto erfasst</small>`;
}
function contacts() {
  const trash = db.trash || [];
  return `<section><div class="row"><div class="tools"><button class="${!trashView ? "on" : ""}" onclick="trashView=false;render()">Kontakte · ${db.contacts.length}</button><button class="${trashView === true ? "on" : ""}" onclick="trashView=true;render()">Papierkorb · ${trash.length}</button></div><button class="primary" onclick="edit()">＋ Kontakt anlegen</button></div>
 ${protectionPanel()}
 ${trashView ? "" : `<div class="tools" style="margin:15px 0"><input type="search" id="q" value="${esc(searchTerm)}" oninput="searchTerm=this.value;renderContacts()" placeholder="Firma, Thema oder Notiz"><select id="filter" aria-label="Phase" onchange="phaseFilter=this.value;renderContacts()">${options(["Alle Phasen", ...phases], phaseFilter)}</select><select id="result" aria-label="Anrufstatus" onchange="resultFilter=this.value;renderContacts()">${options(["Alle Anrufstatus", "Noch nicht angerufen", ...outcomes], resultFilter)}</select><select id="activityFilter" aria-label="Letztes Ergebnis" onchange="outcomeFilter=this.value;renderContacts()">${options(["Alle Ergebnisse", ...results.slice(1)], outcomeFilter)}</select><select id="prio" aria-label="Priorität" onchange="priorityFilter=this.value;renderContacts()">${options(["Alle Prioritäten", ...priorities], priorityFilter)}</select><button onclick="searchTerm=phaseFilter=resultFilter=priorityFilter=outcomeFilter='';render()">Filter löschen</button></div>`}
 ${trashView ? "" : pipeline()}<div id="list" class="entries"></div></section>`;
}
function renderContacts() {
  if (typeof trashView === "string") return renderProtection();
  if (trashView) {
    $("list").innerHTML =
      (db.trash || [])
        .map(
          (c, i) =>
            `<div class="entry"><div class="info"><strong>${esc(c.firma)}</strong><small>Gelöscht am ${esc(pretty(c.removed))}</small></div><button onclick="recover(${i})">Wiederherstellen</button><button class="danger" onclick="recover(${i},true)">Endgültig löschen</button></div>`,
        )
        .join("") || "<p>Papierkorb ist leer.</p>";
    return;
  }
  const found = db.contacts.filter(
    (c) =>
      (!$("filter").selectedIndex || phaseFilter === c.phase) &&
      (!$("result").selectedIndex ||
        (c.result || "Noch nicht angerufen") === resultFilter) &&
      (!$("activityFilter").selectedIndex ||
        latestResult(c)?.result === outcomeFilter) &&
      (!$("prio").selectedIndex ||
        (c.priority || "Normal") === priorityFilter) &&
      Object.values(c)
        .join(" ")
        .toLowerCase()
        .includes(searchTerm.trim().toLowerCase()),
  );
  found.sort(
    (a, b) =>
      Number(b.priority === "Hoch") - Number(a.priority === "Hoch") ||
      Number(a.priority === "Niedrig") - Number(b.priority === "Niedrig") ||
      byTime(a, b),
  );
  $("list").innerHTML =
    "<small>" +
    found.length +
    " Treffer · Sortiert nach Priorität und Termin</small>" +
    found.map((c) => entry(c)).join("");
}
function field(name, title, v = "", type = "text") {
  return `<label>${title}${Array.isArray(type) ? `<select name="${name}">${options(type, v)}</select>` : `<input type="${type}" name="${name}" value="${esc(v)}" ${name === "firma" ? "required" : ""}>`}</label>`;
}
function schedule(c) {
  return `<fieldset id="schedule"><legend>Nächster Termin</legend><div class="grid">${field("kind", "Art", c.kind, kinds)}${field("next", "Nächster Schritt", c.next)}${field("due", "Datum", c.due, "date")}${field("time", "Uhrzeit", c.time, "time")}</div><div class="tools">${[0, 1, 3, 7].map((n, i) => `<button type="button" onclick="setDue(this.form,${n})">${["Heute", "Morgen", "In 3 Tagen", "In 1 Woche"][i]}</button>`).join("")}<button type="button" onclick="this.form.elements.due.value=this.form.elements.time.value='';this.form.elements.kind.selectedIndex=0">Datum entfernen</button></div><small>Ohne Uhrzeit erscheint der Termin ganztägig. Weitere Termine unter Akte hinzufügen.</small></fieldset>`;
}
function setDue(f, n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  f.elements.due.value = d.toLocaleDateString("sv-SE");
}
function historyView(c) {
  const items = logs(c);
  return `<details ${items.length ? "open" : ""}><summary>Verlauf · ${items.length}</summary>${items.map((x) => `<div class="log"><small>${esc(x.at)}</small>${esc(x.text)}</div>`).join("")}</details>`;
}
function dialogForm(title, content, submit, button = "Speichern") {
  const m = $("modal");
  enterDetail();
  m.innerHTML = `<form><div class="row"><h2>${esc(title)}</h2><button type="button" onclick="$('modal').close()">Schließen</button></div>${content}<div class="actions row"><button class="primary">${button}</button><button type="button" onclick="exitDetail()">Abbrechen</button></div></form>`;
  m.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    submit(Object.fromEntries(new FormData(e.target)));
  };
  m.showModal();
  m.scrollTop = 0;
}
function validate(c) {
  if (c.time && !c.due) {
    alert("Bitte ein Datum zur Uhrzeit wählen.");
    return false;
  }
  if (c.kind === "Rückruf" && !c.due) {
    alert(
      "Bitte ein Rückrufdatum wählen oder die Art auf Wiedervorlage ändern.",
    );
    return false;
  }
  if (
    c.due &&
    c.time &&
    openEvents(db).some(
      (t) =>
        !(t.j < 0 && db.contacts[t.i] === editingContact) &&
        t.due === c.due &&
        t.time === c.time,
    )
  )
    return confirm(
      "Um diese Uhrzeit ist bereits ein Termin geplant. Trotzdem speichern?",
    );
  return true;
}
let editingContact;
function edit(i = -1, focus = false, requestId = "", pendingPrice = -1) {
  const c = (editingContact = db.contacts[i] || { topic: themes[index()][1] });
  dialogForm(
    i < 0 ? "Kontakt anlegen" : c.firma,
    `<div class="grid">${field("firma", "Firma *", c.firma)}${field("person", "Ansprechperson", c.person)}${field("street", "Straße und Hausnummer", c.street)}${field("city", "PLZ und Ort", c.city)}${field("phone", "Telefon", c.phone, "tel")}${field("email", "E-Mail", c.email, "email")}${field("sector", "Branche", c.sector)}${field("need", "Konkreter Bedarf", c.need)}${field("topic", "Leistung", c.topic)}${field("source", "Quelle / Plattform", c.source)}${field("phase", "Phase", c.phase, phases)}${field("priority", "Priorität", c.priority, priorities)}${field("permit", "Angeforderter Kontakt", c.permit, ["Keine Freigabe", "Rückruf", "E-Mail", "Beides"])}${field("value", "Angebotswert netto (€)", c.value, "number")}</div>
 <details><summary>Frühere Abrechnungen</summary>${field("billedThrough", "Alle Leistungen extern abgerechnet bis einschließlich", c.billedThrough, "date")}<small>Unterdrückt Abrechnungsvorschläge bis zu diesem Datum für alle Verträge dieses Kunden.</small></details>
 ${dealInputs(c)}${schedule(c)}<label>Bedarf, Quellen und Freigabe mit Datum<textarea rows="5" name="notes">${esc(c.notes)}</textarea></label><small>Eine Terminplanung allein erteilt keine Kontaktfreigabe. Bei Widerspruch Kontaktsperre wählen.</small>
 ${historyView(c)}${i < 0 ? "" : `<button class="danger" type="button" onclick="removeContact(${i})">Kontakt löschen</button>`}`,
    (fields) => {
      const x = { ...c, ...fields };
      if (requestId) x.requestId = requestId;
      if (
        c.kind === "Rückruf" &&
        (!x.due || x.kind !== "Rückruf") &&
        c.permit === x.permit
      ) {
        if (x.permit === "Rückruf") x.permit = "Keine Freigabe";
        if (x.permit === "Beides") x.permit = "E-Mail";
      }
      if (x.permit === "Keine Freigabe") x.proof = "";
      if (!x.firma.trim()) return alert("Firma fehlt");
      if (closed(x)) {
        x.permit = "Keine Freigabe";
        clearTask(x);
      }
      if (!validate(x)) return;
      if (
        x.permit !== "Keine Freigabe" &&
        !x.notes.trim() &&
        (!x.proof || x.permit !== c.permit)
      )
        return alert("Bitte Freigabe mit Datum dokumentieren.");
      if (!keysOf({ firma: x.firma }).length)
        return alert("Bitte eine gültige Firma angeben.");
      if (c.phase === STOP && (x.phase !== STOP || !sameIdentity(x, c)))
        return alert(
          "Bitte die Sperre ausschließlich über die Sperrliste verwalten.",
        );
      if (i < 0 || !sameIdentity(c, x)) {
        const warning = collision(x, i);
        if (warning) return alert(warning);
      }
      trackPhase(x, c);
      if ((c.due || x.due) && appointment(x) !== appointment(c))
        record(
          x,
          (c.due ? "Bisher · " + appointment(c) + "\n" : "") +
            (x.due ? "Geplant · " + appointment(x) : "Termin entfernt"),
        );
      db.contacts[i < 0 ? db.contacts.length : i] = x;
      trashView = false;
      if (i < 0)
        searchTerm =
          phaseFilter =
          resultFilter =
          priorityFilter =
          outcomeFilter =
            "";
      commit(x);
      if (i < 0 && pendingPrice >= 0 && canReach(x))
        quoteForm(db.contacts.indexOf(x), -1, pendingPrice);
    },
  );
  const form = $("modal").querySelector("form");
  const hint = document.createElement("p");
  hint.className = "late";
  hint.setAttribute("role", "status");
  form.querySelector(".grid").after(hint);
  form.oninput = () => {
    const draft = Object.fromEntries(new FormData(form));
    hint.textContent = collision(draft, i);
  };
  if (c.phase === STOP) {
    hint.textContent =
      "Kontaktsperre aktiv. Verwaltung unter Kontakte → Sperrliste.";
    for (const key of [
      "firma",
      "phone",
      "email",
      "phase",
      "permit",
      "due",
      "kind",
      "time",
      "next",
    ])
      form.elements[key].disabled = true;
  }
  const value = $("modal").querySelector("[name=value]");
  value.min = 0;
  value.step = "0.01";
  if (focus) $("schedule").scrollIntoView({ block: "center" });
}
const scripts = [
  [
    "Vereinbarter Rückruf",
    "Guten Tag, hier ist Peter Lakatos von Peters Digital Factory. Sie hatten mich um einen Rückruf zu [Thema] gebeten. Passt es gerade für fünf Minuten?\n\nWas soll sich für Sie konkret verbessern?\n[Frage]\n\nIch fasse kurz zusammen, was ich verstanden habe. [Ziel wiederholen] Stimmt das so?",
  ],
  [
    "Eingehende Anfrage",
    "Schön, dass Sie sich melden. Was hat Sie gerade jetzt dazu gebracht, sich mit [Thema] zu beschäftigen?\n\nWas klappt schon gut und soll auf jeden Fall bleiben? Wer nutzt die Lösung täglich?\n\nWollen wir den wichtigsten Schritt gemeinsam durchgehen?",
  ],
  [
    "Webdesign und Modernisierung",
    "Wenn jemand Ihre Webseite auf dem Handy öffnet, was soll er als Erstes tun? Was fragen Kunden trotzdem noch am Telefon?\n\nZeigen Sie mir gern die bisherige Seite. Dann prüfe ich, ob wir den Kontaktweg in der vorhandenen Struktur verbessern können. Darf ich Ihnen eine kurze Einschätzung zusenden?",
  ],
  [
    "Reinigungsfirma",
    "Nehmen wir ein Objekt, in dem heute jemand ausfällt. Wie erfährt die Vertretung, welche Räume und Sonderaufgaben offen sind?\n\nIch könnte Ihnen mit einem Musterobjekt zeigen, wie der Auftrag vom Einsatzplan bis zur Abnahme läuft. Welcher Schritt wäre für Ihr Team am interessantesten?",
  ],
  [
    "Hotel und Housekeeping",
    "Ein Gast reist früher an. Wie erfährt die Rezeption, ob das Zimmer bereits kontrolliert wurde?\n\nWelche Informationen haben Sie schon im Buchungssystem? Lassen Sie uns mit drei fiktiven Zimmern testen, ob eine zusätzliche Übersicht Ihrem Team helfen würde.",
  ],
  [
    "Handwerksbetrieb",
    "Denken Sie an die letzte Anfrage, für die Sie mehrmals zurückrufen mussten. Welche Angabe hat gefehlt?\n\nIch könnte ein kurzes Formular mit Einsatzort, Fotos und Wunschtermin skizzieren. Was bräuchten Sie zusätzlich für eine erste Einschätzung?",
  ],
  [
    "Gastronomie und Bäckerei",
    "Wie kommt eine kurzfristige Änderung der Personenzahl oder Abholzeit bei der Küche oder Backstube an?\n\nIch würde eine Bestellung mit Ihnen durchspielen, von der Anfrage bis zur Bestätigung. Wo entstehen dabei die meisten Rückfragen?",
  ],
  [
    "Google-Unternehmensprofil",
    "Über welche Suchanfragen finden Ihre Kunden Sie heute? Stimmen Öffnungszeiten, angebotene Leistungen und Kontaktwege noch?\n\nDas Google-Profil selbst ist kostenlos. Ich berechne die vereinbarte Einrichtung oder Pflege. Wollen wir zuerst prüfen, ob eine einmalige Aktualisierung reicht?",
  ],
  [
    "KI und Automatisierung",
    "Welche wiederkehrende Aufgabe kostet Sie jede Woche am meisten Zeit? Können Sie mir den Ablauf an einem erfundenen Beispiel erklären?\n\nWir könnten zuerst einen Entwurf automatisch vorbereiten und die Freigabe bei Ihnen lassen. Woran würden Sie erkennen, dass sich das lohnt?",
  ],
  [
    "Einwand „Zu teuer“",
    "Danke für die offene Rückmeldung. Geht es um die Gesamtsumme, die laufenden Kosten oder ist der Nutzen noch unklar?\n\nWelche Funktion würde Ihnen sofort helfen? Ich kann den Umfang dafür gesondert kalkulieren und die übrigen Wünsche als Optionen ausweisen.",
  ],
  [
    "Einwand „Wir haben schon jemanden“",
    "Das verstehe ich. Wenn Sie gut betreut sind, belassen wir es gern dabei. Gibt es ein Thema, bei dem Sie sich ausdrücklich eine zweite Einschätzung wünschen?\n\nWenn nein, danke ich Ihnen für die Zeit und wünsche Ihnen einen guten Tag.",
  ],
  [
    "Gerade keine Zeit",
    "Verstanden, ich halte Sie nicht auf. Möchten Sie einen Rückruf oder sollen wir es dabei belassen?\n\nNur bei einem Ja nachfragen. Welcher Tag und welche Uhrzeit passen Ihnen? Ich notiere [Datum] um [Uhrzeit] für [Thema].",
  ],
  [
    "Angebot nachfassen",
    "Guten Tag, Peter Lakatos von Peters Digital Factory. Wir hatten für heute vereinbart, kurz über das Angebot zu [Thema] zu sprechen.\n\nWas ist für Ihre Entscheidung noch offen? Stimmen Umfang, Zeitplan und Kosten?\n\nWelche Änderung soll ich konkret aufnehmen und wann möchten Sie das Angebot besprechen?",
  ],
  [
    "Termin und Abschluss",
    "Wir haben [Ziel] und [Umfang] festgehalten. Ist noch jemand an der Entscheidung beteiligt?\n\nDarf ich Ihnen die Zusammenfassung per E-Mail schicken? Passt [Datum] um [Uhrzeit] für eine kurze Besprechung?",
  ],
  [
    "Kein Interesse oder Widerspruch",
    "Danke für die klare Rückmeldung. Ich beende das Gespräch und wünsche Ihnen einen angenehmen Tag.\n\nBei einem Werbewiderspruch bestätigen, dass keine weitere Werbung erfolgt. Danach Kontaktsperre setzen und offene Werbetermine entfernen.",
  ],
];
function playbook(c = {}) {
  const choice = c.phase === "Angebot" ? 12 : 0;
  const question =
    c.notes?.match(/Gesprächsfrage: *([^\n]+)/)?.[1] ||
    "Wie lösen Sie das heute und was kostet Sie dabei Zeit?";
  const text = scripts[choice][1]
    .replaceAll("[Thema]", () => c.topic || "[Thema]")
    .replace("[Frage]", () => question);
  return `<h2>Gesprächsleitfaden</h2><p>Nur bei zulässigem Kontakt verwenden. Erst zuhören und nachfragen, dann einen konkreten nächsten Schritt vereinbaren.</p>
 <select id="scriptChoice" aria-label="Gesprächsskript" onchange="showScript(this.selectedIndex)">${options(
   scripts.map((s) => s[0]),
   scripts[choice][0],
 )}</select>
 <div id="speech" class="script" data-topic="${esc(c.topic || "[Thema]")}" data-question="${esc(question)}">${esc(text)}</div>
 <button type="button" onclick="copyScript(this)">Skript kopieren</button>`;
}
function showScript(n) {
  const box = $("speech");
  box.textContent = scripts[n][1]
    .replaceAll("[Thema]", () => box.dataset.topic)
    .replace("[Frage]", () => box.dataset.question);
}
async function copyScript(b) {
  try {
    await navigator.clipboard.writeText($("speech").textContent);
    b.textContent = "Kopiert ✓";
    setTimeout(() => (b.textContent = "Skript kopieren"), 1800);
  } catch {
    window.getSelection().selectAllChildren($("speech"));
    alert("Text markiert. Bitte manuell kopieren.");
  }
}
function logCall(i) {
  const c = (editingContact = db.contacts[i]);
  if (c.phase === STOP || duplicateSet.has(c)) return;
  dialogForm(
    c.firma,
    `<p>${esc([c.person, c.phone, c.topic].filter(Boolean).join(" · "))}</p>
 ${recentTouch(c) === today() ? '<p class="late">Heute bereits Kontakt oder Wählversuch erfasst. Vor einem weiteren Anruf den Verlauf prüfen.</p>' : ""}
 <span class="badge ${c.permit === "Keine Freigabe" ? "hot" : "ok"}">${esc(c.permit || "Keine Freigabe")}</span>
 ${c.due ? `<p>Geplant · ${esc(appointment(c))}</p>` : ""}
 <details><summary>Gesprächsskript öffnen</summary>${playbook(c)}</details>
 <details><summary>Bedarf & bisherige Notizen</summary><p class="copy">${esc(c.notes)}</p></details>
 <div class="grid">${field("outcome", "Anrufergebnis *", "", ["Bitte wählen", ...outcomes])}${field("callDate", "Anrufdatum", today(), "date")}</div>
 ${field("loss", "Absagegrund", "Nicht erfasst", reasons)} <label>Was wurde besprochen?<textarea name="memo" placeholder="Bedarf, Einwände, Vereinbarung und ggf. gewünschter Kontaktweg"></textarea></label>
 ${field("taskAction", "Bisherigen Termin behandeln", c.due ? "Beibehalten" : "Kein Termin", c.due ? ["Beibehalten", "Erledigt", "Neuen Termin planen"] : ["Kein Termin", "Neuen Termin planen"])}
 ${schedule({ kind: "Rückruf" })}<small>„Rückruf vereinbart“ dokumentiert die ausdrückliche Bitte um diesen Rückruf. Ein erfolgloser Anruf erteilt keine Freigabe.</small>
 ${historyView(c)}`,
    (f) => {
      const r = f.outcome;
      if (!outcomes.includes(r))
        return alert("Bitte ein Anrufergebnis wählen.");
      const x = { ...c, called: f.callDate, result: r };
      const ending = ["Kein Interesse", "Kontaktsperre"].includes(r);
      const planning =
        ["Rückruf vereinbart", "Termin vereinbart"].includes(r) ||
        f.taskAction === "Neuen Termin planen";
      if (r === "Kontaktsperre") x.phase = "Kontaktsperre";
      else if (ending) x.phase = "Beendet";
      else if (
        !["Mailbox", outcomes[0]].includes(r) &&
        !["Angebot", "Gewonnen"].includes(c.phase)
      )
        x.phase = "Gespräch";
      if ((planning || ending || f.taskAction === "Erledigt") && c.due) {
        record(
          x,
          (ending ? "Entfernt" : planning ? "Abgelöst" : "Erledigt") +
            " · " +
            appointment(c),
        );
        if (c.kind === "Rückruf")
          x.permit =
            c.permit === "Beides" || c.permit === "E-Mail"
              ? "E-Mail"
              : "Keine Freigabe";
        clearTask(x);
      }
      if (ending) {
        clearTask(x);
        x.permit = "Keine Freigabe";
        x.proof = "";
      } else if (planning) {
        if (!f.due || f.due < f.callDate)
          return alert("Bitte einen Termin ab dem Anrufdatum wählen.");
        Object.assign(x, {
          kind: r === "Rückruf vereinbart" ? "Rückruf" : f.kind,
          due: f.due,
          time: f.time,
          next: f.next.trim() || f.kind,
        });
        if (!validate(x)) return;
        if (r === "Rückruf vereinbart") {
          x.permit = ["E-Mail", "Beides"].includes(x.permit)
            ? "Beides"
            : "Rückruf";
          x.proof = f.callDate;
        }
      }
      record(
        x,
        "Telefon · " +
          pretty(f.callDate) +
          " · " +
          r +
          (f.memo.trim() ? "\n" + f.memo.trim() : "") +
          (planning && !ending ? "\nGeplant · " + appointment(x) : ""),
      );
      if (r === "Kein Interesse") x.loss = f.loss;
      trackPhase(x, c);
      db.contacts[i] = x;
      const d = (db.days[f.callDate] ??= {});
      d.m0 = (Number(d.m0) || 0) + 1;
      if (page === 0) scope = "Offen";
      if (page === 1) resultFilter = phaseFilter = "";
      commit(x);
    },
    "Anruf speichern",
  );
  const f = $("modal").querySelector("form").elements;
  f.callDate.required = true;
  f.callDate.max = today();
  function toggle() {
    const r = f.outcome.value,
      forced = ["Rückruf vereinbart", "Termin vereinbart"].includes(r),
      stop = ["Kein Interesse", "Kontaktsperre"].includes(r);
    f.loss.parentElement.hidden = r !== "Kein Interesse";
    f.taskAction.parentElement.hidden = forced || stop;
    $("schedule").hidden =
      stop || (!forced && f.taskAction.value !== "Neuen Termin planen");
    f.kind.parentElement.hidden = forced;
    for (const field of [f.time, f.due, f.kind, f.next])
      field.disabled = $("schedule").hidden;
    if (forced)
      f.kind.value = r === "Rückruf vereinbart" ? "Rückruf" : "Besprechung";
    f.due.required = !$("schedule").hidden;
  }
  f.taskAction.onchange = f.outcome.onchange = toggle;
  toggle();
}
let previousDay = today();
setInterval(() => {
  const now = today();
  if (
    !active ||
    editing() ||
    document.hidden ||
    document.activeElement.closest(".agenda")
  )
    return;
  if (now !== previousDay) {
    if (date === previousDay) change(now);
    previousDay = now;
  }
  if (page === 0 && document.querySelector(".agenda"))
    document.querySelector(".agenda").outerHTML = agenda();
}, 30000);

// A local calendar copy. Only company and appointment type are exported.
function calendar(i, j = -1) {
  const c =
    j < 0
      ? db.contacts[i]
      : { ...db.contacts[i], ...items(db.contacts[i], "tasks")[j] };
  if (
    !pending(c) ||
    !/^\d{4}-\d\d-\d\d$/.test(c.due) ||
    (c.time && !/^\d\d:\d\d$/.test(c.time))
  )
    return;
  const clean = (s) =>
    String(s)
      .replace(/[\r\n]/g, " ")
      .replace(/([\\,;])/g, "\\$1");
  const dayKey = c.due.replaceAll("-", "");
  const start = c.time
    ? "DTSTART:" + dayKey + "T" + c.time.replace(":", "") + "00"
    : "DTSTART;VALUE=DATE:" + dayKey;
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Peters Digital Factory//Akquise//DE",
    "BEGIN:VEVENT",
    "UID:" + crypto.randomUUID() + "@peters-digital-factory.de",
    "DTSTAMP:" + stamp,
    start,
    "DURATION:" + (c.time ? "PT15M" : "P1D"),
    "SUMMARY:" + clean(c.kind || kinds[0]) + " - " + clean(c.firma),
    "CLASS:PRIVATE",
  ];
  if (c.time)
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Termin",
      "TRIGGER:-PT10M",
      "END:VALARM",
    );
  lines.push("END:VEVENT", "END:VCALENDAR", "");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }),
  );
  a.download = "Termin-" + c.due + ".ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
