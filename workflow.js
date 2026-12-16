function contractRows(c, i) {
  return items(c, "contracts")
    .map((v, j) =>
      v.snapshot
        ? agreementRow(c, i, v, j)
        : `<div class="entry"><div class="info"><strong>${esc(v.title)}</strong> · ${euro(+v.fee)} / Monat<small>${esc(pretty(v.start))} bis ${esc(pretty(v.end) || "unbefristet")} · ${esc(v.state)}${v.notice ? " · Kündigungsfrist prüfen am " + esc(pretty(v.notice)) : ""}</small></div><button onclick="contractForm(${i},${j})">Vertrag bearbeiten</button></div>`,
    )
    .join("");
}
function contractForm(i, j = -1) {
  const v = items(db.contacts[i], "contracts")[j] || { start: today(), fee: 0 };
  if (v.snapshot) return agreementView(i, j);
  dialogForm(
    "Vertrag · " + db.contacts[i].firma,
    field("title", "Vertragsbezeichnung", v.title) +
      `<div class="grid">${field("start", "Beginn", v.start, "date")}${field("end", "Ende (optional)", v.end, "date")}${field("notice", "Kündigungsfrist prüfen am", v.notice, "date")}${cash("fee", "Monatsbetrag netto (€)", v.fee)}${field("state", "Status", v.state, ["Laufend", "Gekündigt", "Beendet"])}</div>` +
      box("memo", "Leistungen und Vereinbarungen", v.memo) +
      (j >= 0
        ? `<button type="button" class="danger" onclick="mutate(${i},'contracts',${j},null)">Vertrag löschen</button>`
        : ""),
    (f) => {
      if (
        !f.title.trim() ||
        !f.start ||
        (f.end && f.end < f.start) ||
        (f.state === "Gekündigt" && !f.end)
      )
        return alert(
          "Bezeichnung und Laufzeit prüfen. Bei Kündigung das Enddatum eintragen.",
        );
      f.billId =
        v.billId ||
        (j < 0 ? uuid() : [db.contacts[i].cid, v.start, v.title].join("|"));
      mutate(i, "contracts", j, f, "Vertrag · " + f.title + " · " + f.state);
    },
  );
}
function running(v, d) {
  return (
    ["Laufend", "Gekündigt"].includes(v.state) &&
    v.start <= d &&
    (!v.end || v.end >= d)
  );
}
function privacyForm(i) {
  const c = db.contacts[i];
  dialogForm(
    "Löschprüfung · " + c.firma,
    field("review", "Löschen oder erneut prüfen am", c.review, "date") +
      box(
        "legal",
        "Zweck, Rechtsgrundlage und Aufbewahrungspflichten",
        c.legal,
      ) +
      `<small>Frist selbst festlegen. Vor der Löschung gesetzliche Pflichten und offene Verträge prüfen. Endgültiges Löschen im Papierkorb entfernt auch Dokumente. Die Sperrliste bleibt erhalten.</small>`,
    (f) => {
      Object.assign(c, f);
      commit();
    },
  );
}
function reminders(d) {
  const reviews = [],
    notices = [];
  db.contacts.forEach((c, i) => {
    if (c.review && c.review <= d) reviews.push(i);
    for (const v of items(c, "contracts"))
      if (
        v.notice &&
        v.notice <= d &&
        v.state === "Laufend" &&
        (!v.end || v.end >= d)
      )
        notices.push(i);
  });
  return { reviews, notices };
}
function briefing() {
  const { reviews, notices } = reminders(date);
  const posts = (db.posts || []).filter(
    (p) => p.day <= date && p.state !== "Veröffentlicht",
  );
  return `<section class="tools brief">${pendingAgreements().length ? "<button onclick=\"jump(6,'contractQueue')\">Offene Verträge · " + pendingAgreements().length + "</button>" : ""}<button class="on" onclick="go(7)" id="inboxCount">Website-Eingang</button><button onclick="jump(6,'dueOffice')">${reviews.length} Löschprüfungen · ${notices.length} Vertragsfristen</button><button onclick="jump(2,'duePosts')">${posts.length} Beiträge fällig</button><button onclick="go(4)">Push & Kalender</button></section>`;
}
function office() {
  const { reviews, notices } = reminders(date);
  const clients = db.contacts.filter(
    (c) =>
      c.phase === "Gewonnen" ||
      items(c, "contracts").some(
        (v) => !["Entwurf", "Zur Unterschrift"].includes(v.state),
      ),
  );
  const recurring = clients
    .flatMap((c) => items(c, "contracts"))
    .filter((v) => running(v, date))
    .reduce((s, v) => s + Number(v.fee), 0);
  return `${contractQueue()}${offerQueue()}${dueOffice()}<section id="clients"><h2>Bestandskunden · ${clients.length}</h2><p>${euro(recurring)} monatlich netto aus laufenden Verträgen am Plandatum</p><small>Verträge in der Kontaktakte anlegen. Fällige Prüftermine nach der Prüfung ändern oder leeren.</small>${clients
    .map((c) => {
      const i = db.contacts.indexOf(c);
      return `<h3>${esc(c.firma)} ${notices.includes(i) ? '<span class="badge hot">Frist prüfen</span>' : ""}</h3><button onclick="fileView(${i})">Akte öffnen</button> ${contractRows(c, i)}`;
    })
    .join("")}</section>
 <section><h2>Datenschutz · ${reviews.length} fällig</h2><p>Die Löschung erfolgt nach deiner Prüfung. Sicherungen und Kalenderkopien separat verwalten.</p>${db.contacts.map((c, i) => `<div class="entry"><div class="info"><b>${esc(c.firma)}</b><small class="${reviews.includes(i) ? "late" : ""}">${esc(pretty(c.review) || "Keine Frist")} · ${esc(c.legal)}</small></div><button onclick="privacyForm(${i})">Frist prüfen</button><button onclick="removeContact(${i})">In den Papierkorb</button></div>`).join("")}<button onclick="trashView=true;go(1)">Papierkorb prüfen</button></section>`;
}
let dragContact = null,
  period = 1;
function moveDeal(i, n) {
  const c = db.contacts[i];
  if (
    !c ||
    !Number.isInteger(n) ||
    n < 0 ||
    n > 5 ||
    c.phase === STOP ||
    c.phase === phases[n]
  )
    return;
  if (n === 5 && !confirm("Alle offenen Termine und Freigaben entfernen?"))
    return render();
  const x = { ...c, phase: phases[n] };
  if (closed(x)) {
    clearTask(x);
    x.permit = "Keine Freigabe";
    x.proof = "";
  }
  trackPhase(x, c);
  db.contacts[i] = x;
  commit();
}
function board(contacts) {
  return `<section><h2>Pipeline</h2><small>Karte ziehen oder Phase auf der Karte auswählen. Gesperrte Kontakte bleiben ausgeblendet.</small><div class="board">${phases
    .slice(0, 6)
    .map((phase, n) => {
      const group = contacts.filter((c) => c.phase === phase);
      return `<div class="lane" ondragover="event.preventDefault()" ondrop="event.preventDefault();moveDeal(dragContact,${n})"><b>${phase} · ${group.length}</b><small>${euro(group.reduce((s, c) => s + valueOfDeal(c), 0))}</small>${group
        .map((c) => {
          const i = db.contacts.indexOf(c);
          return `<div class="card" draggable="true" ondragstart="dragContact=${i};event.dataTransfer.setData('text/plain','deal')" ondragend="dragContact=null"><button onclick="fileView(${i})">${esc(c.firma)}</button><small>${euro(valueOfDeal(c))} · ${esc(pretty(c.expected) || "offen")}</small><select aria-label="Phase ändern" onchange="moveDeal(${i},this.selectedIndex)">${options(phases.slice(0, 6), phase)}</select></div>`;
        })
        .join("")}</div>`;
    })
    .join("")}</div></section>`;
}
function report() {
  const month = date.slice(0, 7),
    monday = plusDays(date, -((new Date(date + "T12:00").getDay() + 6) % 7)),
    from = [date, monday, month + "-01"][period],
    to = [date, plusDays(monday, 6), month + "-31"][period];
  const days = Object.entries(db.days)
    .filter(([d]) => d >= from && d <= to)
    .map(([, v]) => v);
  const labels = [
      "Telefonate",
      "E-Mails",
      "Erstgespräche",
      "Angebote",
      "Aufträge",
    ],
    values = labels.map((_, k) =>
      days.reduce((s, v) => s + (+v["m" + k] || 0), 0),
    );
  const total = Math.max(...values, 1);
  const won = db.contacts
    .filter((c) => c.phase === "Gewonnen" && c.phaseSince?.startsWith(month))
    .reduce((s, c) => s + valueOfDeal(c), 0);
  const forecast =
    won +
    db.contacts
      .filter((c) => isOpportunity(c) && c.expected?.startsWith(month))
      .reduce(
        (s, c) =>
          s +
          valueOfDeal(c) *
            { Anfrage: 0.2, Gespräch: 0.5, Angebot: 0.75 }[c.phase],
        0,
      );
  const target = Number(db.goals?.[month]) || 0;
  return `<section><h2>Aktivitäten</h2><div class="tools">${["Tag", "Woche", "Monat"].map((x, i) => `<button class="${i === period ? "on" : ""}" onclick="period=${i};render()">${x}</button>`).join("")} <small>${period === 2 ? month : pretty(from) + " – " + pretty(to)} · aus der Tagesbilanz</small></div>${labels.map((x, k) => `<div class="bar">${x}<meter min="0" max="${total}" value="${values[k]}"></meter><b>${values[k]}</b></div>`).join("")}
 <h3>Auftragswert netto · ${month}</h3><div class="metrics"><div>Gewonnen<b>${euro(won)}</b></div><div>Prognose<b>${euro(forecast)}</b></div><div>Monatsziel<b>${target ? euro(target) : "Offen"}</b></div><button onclick="goalForm()">Ziel ändern</button></div>${target ? `<progress max="${target}" value="${won}"></progress> ${Math.round((100 * won) / target)} %` : ""}
 <small>Aktuell gewonnene Aufträge nach Phasenwechsel im Monat plus offene Chancen mit Entscheidungsdatum im Monat. Annahmen für Anfragen 20 %, Gespräche 50 %, Angebote 75 %. Keine Zahlungseingänge oder zusätzlichen Vertragsraten.</small></section>`;
}
function goalForm() {
  const m = date.slice(0, 7);
  dialogForm(
    "Ziel · " + m,
    cash("goal", "Netto-Auftragswert (€)", db.goals?.[m]),
    (f) => {
      (db.goals ??= {})[m] = f.goal;
      commit();
    },
  );
}
function editorial() {
  const month = date.slice(0, 7),
    first = month + "-01",
    start = plusDays(first, -((new Date(first + "T12:00").getDay() + 6) % 7));
  const list = (db.posts || [])
    .map((p, i) => ({ ...p, i }))
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
  return `<section><div class="row"><h2>Redaktionskalender · ${month}</h2><button class="primary" onclick="postForm()">＋ Beitrag</button></div><small>Datum zum Planen auswählen. Zum Veröffentlichen Text kopieren und in der Plattform posten.</small><div class="month">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((x) => "<b>" + x + "</b>").join("")}${Array.from(
    { length: 42 },
    (_, i) => plusDays(start, i),
  )
    .map(
      (d) =>
        `<button class="${d === date ? "on" : ""}" onclick="change('${d}')">${d.startsWith(month) ? d.slice(8) : "·"}<small>${list.filter((p) => p.day === d).length || ""}</small></button>`,
    )
    .join("")}</div>
 <div id="duePosts"><b>Bis zum Plandatum offen</b>${
   list
     .filter((p) => p.day <= date && p.state !== "Veröffentlicht")
     .map(
       (p) =>
         `<button onclick="postForm(${p.i})">${esc(pretty(p.day))} · ${esc(p.platform)} · ${esc(p.body.slice(0, 35))}</button>`,
     )
     .join("") || " · 0"
 }</div><h3>Weitere Beiträge im Monat</h3>
 ${list
   .filter(
     (p) =>
       p.day.startsWith(month) &&
       (p.day > date || p.state === "Veröffentlicht"),
   )
   .map(
     (p) =>
       `<div class="entry"><div class="info"><strong>${esc(p.platform)} · ${esc(pretty(p.day))} ${esc(p.time)}</strong><small>${esc(p.state)} · ${esc(p.body.slice(0, 110))}</small></div><button onclick="postForm(${p.i})">Beitrag öffnen</button></div>`,
   )
   .join("")}</section>`;
}
function postForm(i = -1, body = "") {
  const a = (db.posts ??= []),
    p = a[i] || { day: date, time: "10:00", platform: channels[channel], body };
  dialogForm(
    "Beitrag planen",
    `<div class="grid">${field("platform", "Plattform", p.platform, channels)}${field("state", "Status", p.state, ["Entwurf", "Geplant", "Veröffentlicht"])}${field("day", "Datum", p.day, "date")}${field("time", "Uhrzeit", p.time, "time")}</div>` +
      box("body", "Beitrag", p.body, 7) +
      `<button type="button" onclick="navigator.clipboard.writeText(this.form.elements.body.value).then(()=>this.textContent='Kopiert')">Kopieren</button>` +
      (i < 0
        ? ""
        : `<button type="button" onclick="if(confirm('Beitrag löschen?')){db.posts.splice(${i},1);commit()}">Löschen</button>`),
    (f) => {
      if (!f.day || !f.body.trim()) return alert("Datum und Beitrag eingeben.");
      a[i < 0 ? a.length : i] = f;
      commit();
    },
  );
}
function validExtras(x) {
  return (
    (!("posts" in x) ||
      (Array.isArray(x.posts) &&
        x.posts.every((p) =>
          ["day", "time", "body", "platform", "state"].every(
            (k) => typeof p[k] === "string",
          ),
        ))) &&
    (!("goals" in x) ||
      (x.goals && typeof x.goals === "object" && !Array.isArray(x.goals)))
  );
}
