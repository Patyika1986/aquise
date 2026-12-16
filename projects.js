let siteChecks = {};
function milestones(module) {
  const plans = {
    "Website und Betrieb": [
      "Domain und Hosting klären",
      "Logo, Texte und Bilder erhalten",
      "Design abnehmen lassen",
      "Website entwickeln",
      "Mobilansicht und Formulare testen",
      "Impressum und Datenschutz prüfen lassen",
      "Veröffentlichung freigeben lassen",
      "Website veröffentlichen",
    ],
    Modernisierung: [
      "Backup sichern",
      "Änderungen abstimmen",
      "Bestand aktualisieren",
      "Mobilansicht, Links und Formulare testen",
      "Veröffentlichung freigeben lassen",
    ],
    "Google Ads": [
      "Kontozugriff prüfen",
      "Budget und Region bestätigen",
      "Anzeigen und Tracking freigeben lassen",
      "Kampagne starten",
      "Ergebnisse prüfen",
    ],
    "Google Unternehmensprofil": [
      "Inhaberschaft und Zugriff prüfen",
      "Öffnungszeiten und Kategorien abstimmen",
      "Fotos und Text freigeben lassen",
      "Profil aktualisieren",
    ],
    "KI und Automatisierung": [
      "Datenflüsse und AVV prüfen",
      "Testdaten vorbereiten",
      "Ablauf bauen",
      "Fehlerfälle und manuelle Übernahme testen",
      "Betrieb freigeben lassen",
    ],
    "Software und Buchung": [
      "Rollen und Schnittstellen klären",
      "Prototyp prüfen",
      "Funktionen umsetzen",
      "Testfälle und Datenschutz prüfen",
      "Betriebsfreigabe dokumentieren",
    ],
    "Gestaltung und Inhalte": [
      "Formate und Nutzungsrechte prüfen",
      "Entwurf abstimmen",
      "Korrekturen umsetzen",
      "Dateien liefern",
    ],
  };
  return [
    "Auftrag und Kundendaten prüfen",
    ...(plans[module] || ["Anforderungen abstimmen", "Umsetzen und testen"]),
    "Übergabe und Abnahme dokumentieren",
    "Abrechnung prüfen",
    "Betreuung oder Abschluss klären",
  ];
}
function projectList() {
  return db.contacts
    .flatMap((c, i) => {
      const rows = items(c, "projects");
      return [
        ...rows.map((p, j) => ({ ...p, i, j })),
        ...items(c, "contracts")
          .filter(
            (v) =>
              v.signed && v.number && !rows.some((p) => p.ref === v.number),
          )
          .map((v) => ({
            i,
            j: -1,
            title: v.title,
            ref: v.number,
            module: v.module,
            start: v.start,
          })),
      ].map((p) => {
        const steps = milestones(p.module),
          done = (p.done || "").split(",").filter(Boolean);
        return { ...p, steps, done, closed: done.length === steps.length };
      });
    })
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
}
function storeProject(p) {
  const c = db.contacts[p.i],
    rows = items(c, "projects");
  const { i, j, steps, closed, done, ...entry } = p;
  rows[j < 0 ? rows.length : j] = { ...entry, done: done.join(",") };
  c.projects = JSON.stringify(rows);
  save();
  render();
}
function projectForm(i) {
  dialogForm(
    "Neues Projekt",
    field("title", "Projektname") +
      field("module", "Projektart", "Website und Betrieb", contractModules) +
      field("due", "Zieltermin", "", "date"),
    (f) => {
      if (!f.title.trim()) return alert("Projektname fehlt");
      $("modal").close();
      storeProject({ ...f, i, j: -1, ref: uuid(), done: [], start: today() });
      jump(10, "portfolio");
    },
  );
}
function showProject(k) {
  const p = projectList()[k],
    c = db.contacts[p.i];
  popup(
    p.title,
    `<p>${esc(c.firma)} · ${esc(p.module)} · ${p.done.length} / ${p.steps.length}</p>
 <progress max="${p.steps.length}" value="${p.done.length}"></progress>
 ${field("due", "Zieltermin", p.due, "date")}
 ${p.steps.map((s, n) => `<label class="task"><input type="checkbox" value="${n}" ${p.done.includes(String(n)) ? "checked" : ""}>${s}</label>`).join("")}
 ${box("notes", "Vereinbarungen und offene Fragen", p.notes)}
 <div class="actions tools"><button class="primary" id="saveProject">Stand speichern</button><button onclick="fileView(${p.i},'documents')">Dokumente</button><button onclick="jump(9,'billable')">Abrechnung</button></div>`,
  );
  $("saveProject").onclick = () => {
    const root = $("modal");
    p.done = [...root.querySelectorAll("input:checked")].map((e) => e.value);
    p.notes = root.querySelector("textarea").value;
    p.due = root.querySelector("[name=due]").value;
    root.close();
    storeProject(p);
  };
}
function projectRows(i) {
  return projectList()
    .map((p, k) =>
      p.i !== i
        ? ""
        : `<div class="entry"><div class="info"><strong>${esc(p.title)}</strong><small class="${!p.closed && p.due && p.due < date ? "late" : ""}">${p.due ? esc(pretty(p.due)) + " · " : ""}${p.done.length}/${p.steps.length} · ${p.steps.find((_, n) => !p.done.includes(String(n))) || "Abgeschlossen"}</small></div><button onclick="showProject(${k})">Checkliste</button></div>`,
    )
    .join("");
}
function workForm(i) {
  const c = db.contacts[i];
  dialogForm(
    "Leistung erfassen · " + c.firma,
    field("day", "Datum", today(), "date") +
      field("minutes", "Minuten", 30, "number") +
      cash("rate", "Kostensatz pro Stunde (€)", c.rate || 0) +
      cash("expense", "Zusätzliche Kosten netto (€)", 0) +
      box("text", "Arbeit für Kundenbericht"),
    (f) => {
      if (
        !f.text.trim() ||
        !f.day ||
        f.day > today() ||
        !Number.isInteger(+f.minutes) ||
        +f.minutes < 0 ||
        !f.minutes
      )
        return alert("Datum, Zeit und Beschreibung prüfen");
      c.rate = f.rate;
      mutate(i, "work", -1, f, "Leistung · " + f.minutes + " min");
    },
  );
}
function clientReport(i) {
  const c = db.contacts[i],
    m = date.slice(0, 7),
    work = items(c, "work").filter((w) => w.day.startsWith(m));
  const times = totalOf(work, (w) => +w.minutes),
    cost = totalOf(work, (w) => (w.rate * w.minutes) / 60 + Number(w.expense));
  const sales =
    totalOf(
      ledger.bills.filter((b) => b.cid === c.cid && b.issued.startsWith(m)),
      (b) => b.net,
    ) / 100;
  const report = [
    "Leistungsbericht · " + m,
    c.firma,
    "Peters Digital Factory · Peter Lakatos",
    "",
    ...work.map((w) => pretty(w.day) + " · " + w.minutes + " min · " + w.text),
    "",
    "Gesamtzeit " + times + " Minuten",
  ].join("\n");
  popup(
    "Monatsbericht · " + m,
    `<p>Intern · Rechnungen netto ${euro(sales)} · Aufwand ${euro(cost)} · Differenz ${euro(sales - cost)}</p><small>Die Differenz berücksichtigt die hier erfassten Kosten. Interne Beträge fehlen bewusst im Kundenbericht.</small>${box("report", "Kundenbericht prüfen", report, 10)}<button id="printWork">Drucken / als PDF speichern</button>`,
  );
  $("printWork").onclick = () => {
    const win = window.open("", "_blank");
    if (!win) return alert("Bitte Druckfenster erlauben");
    win.opener = null;
    win.document.title = "Leistungsbericht " + m;
    win.document.body.style.cssText =
      "white-space:pre-wrap;font:16px/1.7 sans-serif;margin:50px;color:#12234a";
    win.document.body.textContent = $("modal").querySelector("textarea").value;
    win.print();
  };
}
function savedAnalysis(c) {
  try {
    return siteMessage(JSON.parse(c.analysis || "null"));
  } catch {
    return "Bitte neu prüfen";
  }
}
function siteMessage(r) {
  if (!r) return "Noch keine Messung";
  return (
    new Date(r.at).toLocaleString("de-DE") +
    " · " +
    (!r.status
      ? "HTTPS nicht erreichbar oder Zertifikat ungültig"
      : `HTTP ${r.status} · ${r.ms} ms · SSL bis ${pretty(r.ssl)}` +
        (r.status >= 300
          ? " · Weiterleitung oder Fehler prüfen"
          : ` · ${r.mobile ? "Mobilangabe vorhanden" : "Mobilangabe prüfen"} · ${r.contact ? "Kontaktweg erkannt" : "Kontaktweg prüfen"} · ${r.title ? "Titel vorhanden" : "Titel prüfen"}${r.ms > 2000 ? " · Antwortzeit prüfen" : ""}`))
  );
}
function siteAlert(c) {
  const r = siteChecks[c.cid]?.[0],
    lim = plusDays(today(), 30);
  return (
    (c.domainEnd && c.domainEnd <= lim) ||
    (c.monitor === "on" &&
      (!r ||
        !r.status ||
        r.status >= 400 ||
        r.ssl <= lim ||
        Date.now() - Date.parse(r.at) > 36 * 3600000))
  );
}
function siteForm(i) {
  const c = db.contacts[i];
  dialogForm(
    "Website · " + c.firma,
    field("site", "Domain ohne Unterseite", c.site) +
      field("domainEnd", "Domainverlängerung", c.domainEnd, "date") +
      field("provider", "Anbieter und Kosten", c.provider) +
      `<label class="task"><input type="checkbox" name="monitor" ${c.monitor === "on" ? "checked" : ""}> Täglich prüfen. Ich bin dazu berechtigt.</label>
 <small>HTTPS-Startseite, Zertifikat und erste 200.000 Zeichen. Die Messung umfasst keine Bilder oder Browserdarstellung. Bei Abschalten wird der Prüfverlauf gelöscht.</small>
 <button type="button" id="inspectNow">Jetzt analysieren</button><p role="status" id="siteResult">${esc(savedAnalysis(c))}</p><details><summary>Automatische Prüfungen · 90 Tage</summary>${(siteChecks[c.cid] || []).map((r) => "<p>" + esc(siteMessage(r)) + "</p>").join("")}</details>`,
    (f) => {
      if ((f.monitor || f.site) && !validSite(f.site))
        return alert("Bitte eine Domain wie beispiel.de eingeben.");
      if (c.site !== f.site || !f.monitor) delete siteChecks[c.cid];
      Object.assign(c, f, {
        monitor: f.monitor || "",
        analysis:
          result && f.site === checked
            ? JSON.stringify(result)
            : c.site === f.site
              ? c.analysis || ""
              : "",
      });
      commit();
    },
  );
  let result, checked;
  const validSite = (s) =>
    /^(https:\/\/)?([a-z0-9-]+\.)+[a-z]{2,63}\/?$/i.test(s);
  const button = $("inspectNow"),
    out = $("siteResult");
  button.onclick = async () => {
    result = null;
    checked = button.form.elements.site.value;
    if (!validSite(checked))
      return alert("Bitte eine Domain wie beispiel.de eingeben.");
    button.disabled = true;
    out.textContent = "Website wird geprüft …";
    try {
      result = await api("site", { site: checked });
      out.textContent = siteMessage(result);
    } catch {
      out.textContent = "Prüfung nicht möglich.";
    } finally {
      button.disabled = false;
    }
  };
}
function clientTools(i) {
  return `<div class="tools"><button onclick="projectForm(${i})">＋ Projekt</button><button onclick="siteForm(${i})">Website prüfen</button><button onclick="workForm(${i})">Zeit erfassen</button><button onclick="clientReport(${i})">Monatsbericht</button></div>`;
}
function projects() {
  const list = projectList();
  return `<section id="portfolio"><div class="row"><h2>Projekte · ${list.filter((p) => !p.closed).length} aktiv</h2><button onclick="navTo(1)">Kunden wählen</button></div><small>Bestätigte Verträge erhalten automatisch eine Checkliste. Weitere Projekte in der Kundenakte anlegen.</small>
 ${db.contacts.map((c, i) => (!list.some((p) => p.i === i) && !c.work && c.phase !== "Gewonnen" ? "" : `<h3>${esc(c.firma)}</h3>${projectRows(i)}${clientTools(i)}`)).join("")}</section>
 <section id="monitoring"><div class="row"><h2>Websites und Fristen</h2><button onclick="jump(6,'dueOffice')">Vertragsfristen</button></div><small>Tägliche Prüfung um 06 Uhr UTC bei aktivierter Überwachung. Warnung 30 Tage vor Ablauf. Domaintermin selbst pflegen.</small>
 ${db.contacts.map((c, i) => (!c.site && !c.domainEnd ? "" : `<div class="entry"><div class="info"><strong>${esc(c.firma)} · ${esc(c.site)}</strong><small class="${siteAlert(c) ? "late" : ""}">${c.domainEnd ? "Domain bis " + esc(pretty(c.domainEnd)) + " · " : ""}${c.monitor === "on" ? esc(siteMessage(siteChecks[c.cid]?.[0])) : "Automatik aus"}</small></div><button onclick="siteForm(${i})">Prüfung</button></div>`)).join("")}</section>`;
}
function openContractProject(i, j) {
  const v = items(db.contacts[i], "contracts")[j];
  const k = projectList().findIndex((p) => p.i === i && p.ref === v.number);
  go(10);
  if (k >= 0) showProject(k);
}
function openContractBill(i, j) {
  jump(9, "billable");
  const k = billable(db, ledger, today()).findIndex(
    (r) => r.i === i && r.j === j,
  );
  if (k >= 0) billForm(k);
  else {
    const number = items(db.contacts[i], "contracts")[j].number;
    const prior = ledger.bills.findLastIndex(
      (b) => b.ref === number && b.cid === db.contacts[i].cid,
    );
    if (prior >= 0) billView(prior);
    else
      popup(
        "Abrechnung",
        "Noch keine abgeschlossene Abrechnungsperiode für diesen Vertrag.",
      );
  }
}
