// Remember the actual contact, never a row number across a save or a refresh.
let continuedCid = "";
function fileReturn(i, target = "") {
  const m = $("modal");
  m.dataset.owner = db.contacts[i].cid;
  m.dataset.target = target;
}
function exitDetail() {
  const m = $("modal"),
    i = db.contacts.findIndex((c) => c.cid === m.dataset.owner);
  if (i >= 0 && m.dataset.view !== "file") fileView(i, m.dataset.target);
  else m.close();
}
function enterDetail() {
  const m = $("modal");
  if (!m.open) {
    delete m.dataset.owner;
    delete m.dataset.target;
  }
  m.dataset.view = "detail";
}
function toSection(id) {
  const node = $(id);
  if (node) {
    node.tabIndex = -1;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "start" });
  }
}
function jump(n, id) {
  go(n);
  toSection(id);
}
function navTo(n) {
  if (n === 0) workDate = "";
  if (n === 1) {
    trashView = false;
    searchTerm =
      phaseFilter =
      resultFilter =
      priorityFilter =
      outcomeFilter =
        "";
  }
  if (n === 5) {
    sourceChoice = "Alle Quellen";
    salesFilter = "Aktive Chancen";
  }
  if (n === 8) {
    internalView = false;
    priceGroup = priceQuery = "";
  }
  go(n);
}
function resumeContact(i) {
  const c = db.contacts[i];
  if (!c) return;
  continuedCid = c.cid;
  const target = $("continueHere");
  if (!target) return;
  target.innerHTML = `<div class="nextAction row"><div><small>Weiter bei</small><strong>${esc(c.firma)} · ${esc(c.phase)}</strong></div><div class="tools"><button class="primary" onclick="fileView(${i})">Akte öffnen</button><button onclick="continuedCid='';$('continueHere').replaceChildren()">Ausblenden</button></div></div>`;
  target.scrollIntoView({ block: "nearest" });
}
function journey(i) {
  const c = db.contacts[i];
  if (!canReach(c))
    return '<div class="nextAction">Kontaktaufnahme pausiert. Prüfe Phase, Sperre oder mögliche Dubletten.</div>';
  const quotes = items(c, "quotes"),
    contracts = items(c, "contracts");
  const draft = contracts.findLastIndex((v) =>
    ["Entwurf", "Zur Unterschrift"].includes(v.state),
  );
  const free = quotes.findLastIndex((q) => linked(c, q) < 0);
  let step = 0,
    label = "Bedarf und nächste Aufgabe festhalten",
    action = "activity(" + i + ")",
    button = "Ergebnis erfassen";
  if (draft >= 0) {
    step = 2;
    label =
      contracts[draft].state === "Entwurf"
        ? "Vertragsentwurf prüfen"
        : "Unterschrift ausstehend";
    action = `agreementView(${i},${draft})`;
    button = "Vertrag prüfen";
  } else if (free >= 0 && free === quotes.length - 1) {
    step = 1;
    label =
      quotes[free].until < today()
        ? "Angebot abgelaufen. Konditionen prüfen."
        : "Angebot prüfen, dann Vertrag vorbereiten.";
    action = `toSection('offer-${free}')`;
    button = "Zum Angebot";
  } else if (contracts.length || c.phase === "Gewonnen") {
    step = 3;
    label = "Unterlagen und Fristen prüfen";
    action = "toSection('agreements')";
    button = "Zur Verwaltung";
  } else if (
    c.result === "Angebot gewünscht" ||
    latestResult(c)?.result === "Angebot angefragt" ||
    ["Angebot", "Gespräch"].includes(c.phase)
  ) {
    step = 1;
    label = "Leistung und Preis festlegen";
    action = `quoteForm(${i})`;
    button = "Angebot anlegen";
  } else if (c.due) {
    label = appointment(c);
    action = "toSection('fileDates')";
    button = "Zum Termin";
  }
  return `<div class="steps">${["Kontakt", "Angebot", "Vertrag", "Betreuung"].map((x, n) => `<span class="${n === step ? "current" : ""}">${x}</span>`).join("")}</div><div class="nextAction row"><div><small>Nächster Schritt</small>${esc(label)}</div><button class="on" onclick="${action}">${button}</button></div>`;
}
function pendingAgreements() {
  return db.contacts.flatMap((c, i) =>
    items(c, "contracts").flatMap((v, k) =>
      ["Entwurf", "Zur Unterschrift"].includes(v.state) ? [{ c, i, v, k }] : [],
    ),
  );
}
function contractQueue() {
  const pending = pendingAgreements();
  return `<section id="contractQueue"><div class="row"><h2>Offene Verträge · ${pending.length}</h2><button onclick="navTo(1)">Zu den Kontakten</button></div>${pending.map(({ c, i, v, k }) => `<div class="entry"><div class="info"><strong>${esc(c.firma)}</strong><small>${esc(v.title)} · ${esc(v.number)} · ${esc(v.state)}</small></div><button onclick="agreementView(${i},${k})">${v.state === "Entwurf" ? "Entwurf prüfen" : "Abschluss prüfen"}</button></div>`).join("") || "<small>Verträge erstellst du direkt aus einem Angebot in der Kundenakte.</small>"}</section>`;
}
function dueOffice() {
  const { reviews, notices } = reminders(date);
  return `<section id="dueOffice"><h2>Fällige Prüfungen</h2>${[...new Set([...reviews, ...notices])].map((i) => `<div class="entry"><b class="info">${esc(db.contacts[i].firma)}</b>${reviews.includes(i) ? `<button onclick="privacyForm(${i})">Löschfrist prüfen</button>` : ""}${notices.includes(i) ? `<button onclick="fileView(${i},'agreements')">Vertragsfrist prüfen</button>` : ""}</div>`).join("") || "<small>Keine Prüfung bis zum Plandatum.</small>"}</section>`;
}
$("modal").addEventListener("cancel", (e) => {
  if ($("modal").dataset.view === "detail" && $("modal").dataset.owner) {
    e.preventDefault();
    exitDetail();
  }
});

const taskDestinations = [
  "Betriebe suchen",
  "Telefon vorbereiten",
  "Angebote prüfen",
  "Videoskript öffnen",
  "Redaktionskalender",
  "Tagesbilanz",
];
let workDate = "";
function openTask(n) {
  workDate = date;
  if (n === 0) jump(7, "researchStart");
  if (n === 1) {
    const due = openEvents(db)
      .filter((t) => t.kind === "Rückruf" && t.due <= date)
      .sort(byTime);
    if (due.length) fileView(due[0].i, "fileDates");
    else go(3);
  }
  if (n === 2) jump(6, "offerQueue");
  if (n === 3) {
    theme = index();
    jump(2, "videoScripts");
  }
  if (n === 4) jump(2, "duePosts");
  if (n === 5) toSection("balance");
}
function backToPlan() {
  const d = workDate;
  workDate = "";
  go(0);
  if (d) change(d);
  toSection("dailyPlan");
}
function offerQueue() {
  const rows = db.contacts.flatMap((c, i) =>
    !canReach(c)
      ? []
      : items(c, "quotes").flatMap((q, j) =>
          linked(c, q) >= 0 ? [] : [{ c, i, q, j }],
        ),
  );
  rows.sort((a, b) => a.q.until.localeCompare(b.q.until));
  return `<section id="offerQueue"><div class="row"><h2>Angebote ohne Vertrag · ${rows.length}</h2><button onclick="navTo(8)">Preisliste öffnen</button></div>
 <small>Nach Gültigkeit sortiert. Versand und Zusage werden nur durch deine Angaben dokumentiert.</small>
 ${rows.map(({ c, i, q, j }) => `<div class="entry"><div class="info"><strong>${esc(c.firma)}</strong><small>${esc(q.number)} · ${esc(q.title)} · ${euro(net(q))}</small><small class="${q.until < today() ? "late" : ""}">${q.until < today() ? "Abgelaufen" : "Gültig bis " + esc(pretty(q.until))}</small></div><button onclick="fileView(${i},'offer-${j}')">Angebot öffnen</button></div>`).join("") || "<p>Noch kein offenes Angebot. Wähle eine Leistung unter Preise und anschließend den Kontakt.</p>"}</section>`;
}
