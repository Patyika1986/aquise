function executiveData() {
  const events = openEvents(db)
    .filter((t) => t.due <= date)
    .sort(byTime);
  const calls = events.filter((t) => t.due === date && t.kind === "Rückruf");
  const posts = (db.posts || []).filter(
    (p) => p.day <= date && p.state !== "Veröffentlicht",
  );
  const month = date.slice(0, 7),
    target = +db.goals?.[month] || 0;
  let recurring = 0,
    once = 0,
    open = 0,
    won = 0;
  const requested = [];
  db.contacts.forEach((c, i) => {
    const contracts = items(c, "contracts"),
      quotes = items(c, "quotes");
    if (c.phase === "Gewonnen" && c.phaseSince?.startsWith(month))
      won += valueOfDeal(c);
    for (const v of contracts) {
      if (running(v, date)) recurring += +v.fee || 0;
      if (v.signed?.startsWith(month) && v.snapshot) {
        try {
          once += +JSON.parse(v.snapshot).setup || 0;
        } catch {}
      }
    }
    if (!canReach(c)) return;
    for (const q of quotes)
      if (linked(c, q) < 0 && q.issued <= date && q.until >= date)
        open += net(q) || 0;
    if (
      !quotes.length &&
      (c.result === "Angebot gewünscht" ||
        latestResult(c)?.result === "Angebot angefragt" ||
        c.phase === "Angebot")
    )
      requested.push(i);
  });
  return {
    events,
    calls,
    posts,
    month,
    target,
    recurring,
    once,
    open,
    won,
    requested,
    pending: pendingAgreements(),
  };
}
function executive() {
  const x = executiveData(),
    percent = x.target ? Math.round((x.won * 100) / x.target) : 0;
  const tile = (title, value, action) =>
    `<button onclick="${action}">${title}<b>${value}</b></button>`;
  const outstanding = ledger.bills.filter((b) => balanceDue(b) > 0);
  const [title, action] = nextWork(x);
  return `<section class="executive"><div class="row"><div><small>GESCHÄFTSFÜHRUNG · ${pretty(date)}</small><h2>${esc(title)}</h2></div><button class="primary" onclick="${action}">Nächste Aufgabe starten →</button><button onclick="day().planOnly=!day().planOnly;save();render()">${day().planOnly ? "Prioritäten einblenden" : "Tagesplan vorziehen"}</button></div>
 <div class="manageGrid">
 ${tile("Überfällige Termine", x.events.filter(late).length, "scope='Überfällig';render();toSection('appointments')")}
 ${tile("Rückrufe am Plandatum", x.calls.length, "scope='Rückrufe';render();toSection('appointments')")}
 ${tile("Angebote erstellen", x.requested.length, "showRequests()")}
 ${tile("Verträge prüfen", x.pending.length, "jump(6,'contractQueue')")}
 ${tile("Abrechnung prüfen", billable(db, ledger, today()).length, "jump(9,'billable')")}
 ${tile("Projekte aktiv", projectList().filter((p) => !p.closed).length, "go(10)")}
 ${tile("Websites prüfen", db.contacts.filter(siteAlert).length, "jump(10,'monitoring')")}
 ${tile("Angebote prüfen", followQueue().length, "jump(5,'followQueue')")}
 ${tile("Offene Rechnungen · " + outstanding.length, cents(totalOf(outstanding, balanceDue)), "jump(9,'accounts')")}
 ${tile("Beiträge fällig", x.posts.length, "jump(2,'duePosts')")}
 </div>
 <div class="row"><h3>${esc(x.month)} · Netto</h3><button onclick="goalForm()">Monatsziel ändern</button></div>
 <div class="manageGrid">
 ${tile("Monatliche Vertragsraten", euro(x.recurring), "jump(6,'clients')")}
 ${tile("Einmalig beauftragt", euro(x.once), "jump(6,'clients')")}
 ${tile("Gültige offene Angebote", euro(x.open), "jump(6,'offerQueue')")}
 ${tile(
   "Eingänge brutto",
   cents(
     totalOf(
       ledger.bills
         .flatMap((b) => b.payments)
         .filter((p) => p.day.startsWith(x.month)),
       (p) => p.amount,
     ),
   ),
   "go(9)",
 )}
 ${tile("Gewonnener Auftragswert", euro(x.won), "go(5)")}
 </div>
 <small>${x.target ? percent + " % von " + euro(x.target) + " Auftragsziel" : "Noch kein Auftragsziel"} · Einmalbeträge aus im Monat bestätigten Verträgen. Auftragswerte laut Vertrieb, keine Zahlungseingänge.</small>
 ${x.target ? `<progress max="${x.target}" value="${x.won}"></progress>` : ""}</section>`;
}
function showRequests() {
  const ids = executiveData().requested;
  popup(
    "Angebote erstellen",
    ids
      .map(
        (i) =>
          `<div class="entry"><b class="info">${esc(db.contacts[i].firma)}</b><button onclick="quoteForm(${i})">Zum Angebot</button></div>`,
      )
      .join("") || "Keine offenen Anfragen ohne Angebot.",
  );
}
function nextWork(x) {
  if (day().planOnly) return planAction();
  const t = x.events.find(
    (t) => late(t) || !t.time || date !== today() || t.time <= clockNow(),
  );
  if (t)
    return [
      (t.kind || "Termin") + " · " + t.firma,
      `fileView(${t.i},'fileDates')`,
    ];
  const { reviews, notices } = reminders(date);
  if (reviews.length || notices.length)
    return ["Fällige Fristen prüfen", "jump(6,'dueOffice')"];
  if (db.contacts.some(siteAlert))
    return ["Website-Hinweise prüfen", "jump(10,'monitoring')"];
  if (projectList().some((p) => !p.closed && p.due && p.due <= date))
    return ["Fälliges Projekt prüfen", "go(10)"];
  if (ledger.bills.some((b) => balanceDue(b) && b.due < today()))
    return ["Offene Zahlungen prüfen", "jump(9,'accounts')"];
  if (x.requested.length) return ["Angebot vorbereiten", "showRequests()"];
  const draft = x.pending.find((o) => o.v.state === "Entwurf" && canReach(o.c));
  if (draft)
    return [
      "Entwurf prüfen · " + draft.c.firma,
      `agreementView(${draft.i},${draft.k})`,
    ];
  if (billable(db, ledger, today()).length)
    return ["Vertragsleistungen abrechnen", "jump(9,'billable')"];
  if (followQueue().length)
    return ["Offene Angebote prüfen", "jump(5,'followQueue')"];
  if (x.posts.length) return ["Geplante Beiträge prüfen", "jump(2,'duePosts')"];
  return planAction();
}
function planAction() {
  const n = taskDestinations.findIndex((_, i) => !day()[i]);
  return n >= 0
    ? [taskDestinations[n], `openTask(${n})`]
    : ["Tagesplan erledigt · Bilanz prüfen", "toSection('balance')"];
}
