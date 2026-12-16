const contractModules = [
  "Website und Betrieb",
  "Modernisierung",
  "Google Unternehmensprofil",
  "Google Ads",
  "KI und Automatisierung",
  "Software und Buchung",
  "Gestaltung und Inhalte",
  "Individuelle Leistung",
];
function inferModule(q) {
  const name = q.title.toLowerCase();
  if (name.includes("modernisierung")) return contractModules[1];
  if (q.term === "monthly") return contractModules[4];
  if (/ads/.test(name)) return contractModules[3];
  if (/profil/.test(name)) return contractModules[2];
  if (/onepager|website mit|website bis/.test(name) && +q.monthly)
    return contractModules[0];
  if (/software|webanwendung|shop|buchung|hotel/.test(name))
    return contractModules[5];
  if (/flyer|speisekarte|visitenkarte|vorlage|text|inhalt/.test(name))
    return contractModules[6];
  return contractModules.at(-1);
}
const linked = (c, q) =>
  items(c, "contracts").findIndex(
    (v) => v.source === q.number && v.snapshot && v.state !== "Verworfen",
  );
const readableState = (v) =>
  v.state === "Laufend" && v.end && v.end < today() ? "Abgelaufen" : v.state;
function offerRows(c, i) {
  return (
    items(c, "quotes")
      .map((q, j) => {
        const k = linked(c, q),
          live = canReach(c);
        return `<div class="entry offerRow" id="offer-${j}"><div class="info"><strong>${esc(q.title)}</strong><small>${esc(q.number)} · ${euro(net(q))} netto · ${q.until < today() ? "abgelaufen" : "gültig bis " + esc(pretty(q.until))}</small></div>
 <div class="tools"><button onclick="downloadQuote(${i},${j})">PDF ↓</button>
 ${k >= 0 ? `<button class="on" onclick="agreementView(${i},${k})">Vertrag öffnen</button>` : live ? `<button class="primary" onclick="agreementForm(${i},${j})">Vertrag erstellen</button><button onclick="quoteForm(${i},${j})">Bearbeiten</button>` : ""}
 ${live ? `<button onclick="mailForm(${i},${j})">E-Mail zum Angebot</button><button onclick="dispatchQuote(${i},${j})">Versand / Antwort</button>` : ""}
 ${k < 0 ? `<button class="danger" onclick="mutate(${i},'quotes',${j},null)">Entfernen</button>` : ""}</div></div>`;
      })
      .reverse()
      .join("") || "<small>Noch kein Angebot</small>"
  );
}
function agreementRow(c, i, v, k) {
  return `<div class="entry"><div class="info"><strong>${esc(v.title)}</strong><small>${esc(v.number)} · ${esc(readableState(v))} · ${esc(pretty(v.start))}${v.end ? " bis " + esc(pretty(v.end)) : ""}</small><small>${euro(+v.total)} netto${+v.fee ? " im ersten Zeitraum · " + euro(+v.fee) + " / Monat" : ""}${v.notice ? " · Prüfung " + esc(pretty(v.notice)) : ""}</small></div><button onclick="agreementView(${i},${k})">Vertrag öffnen</button></div>`;
}
function priceRecap(q) {
  const m = agreementMoney(q);
  return `<div class="recap"><strong>${esc(q.title)}</strong><small>Angebot ${esc(q.number)} vom ${esc(pretty(q.issued))}</small><p>${[m.once ? euro(m.once / 100) + (q.term === "hour" ? " pro Stunde (Schätzung)" : " einmalig") : "", m.monthly ? esc(q.months) + " × " + euro(m.monthly / 100) + " monatlich" : ""].filter(Boolean).join(" + ")}</p><b>${euro(m.total / 100)} netto · ${euro(m.gross / 100)} brutto</b><small>Davon ${euro(m.tax / 100)} Umsatzsteuer (19 %)</small><details><summary>Leistung aus dem Angebot</summary><p class="copy">${esc(q.scope)}</p></details></div>`;
}
function agreementForm(i, j, k = -1) {
  const c = db.contacts[i],
    q = items(c, "quotes")[j],
    v = items(c, "contracts")[k];
  if (!canReach(c) || !q) return;
  const existing = linked(c, q);
  if (existing !== k)
    return existing >= 0 ? agreementView(i, existing) : fileView(i);
  if (v && v.state !== "Entwurf") return agreementView(i, k);
  if (!agreementValid(q) || !q.number || !q.scope || !q.issued)
    return alert("Bitte zuerst die Angaben im Angebot vervollständigen.");
  const monthly = +q.monthly > 0,
    mode = !monthly
      ? "Einmalig"
      : ["google", "monthly", "care"].includes(q.term)
        ? "Monatlich fortlaufend"
        : "Festes Ende";
  const client =
    q.to
      .split("\n")
      .filter((x) => x.trim() !== c.person?.trim())
      .join("\n") || c.firma;
  const num =
    v?.number ||
    "V-" + today().replaceAll("-", "") + "-" + uuid().slice(0, 8).toUpperCase();
  const module = v?.module || inferModule(q);
  const title = `B2B-Vertrag · ${c.firma}`;
  dialogForm(
    title,
    `<div class="steps" id="wizard"></div>
 <fieldset><legend>1 · Vertragspartner</legend>${priceRecap(q)}
 ${q.until < today() ? '<p class="late">Die Angebotsfrist ist abgelaufen. Konditionen und Gültigkeit vor Verwendung neu abstimmen.</p>' : ""}
 ${box("client", "Firma mit Rechtsform und vollständiger Anschrift", v?.client || client, 3)}
 <div class="grid">${field("signer", "Vertretungsberechtigte Person", v?.signer || c.person)}${field("email", "E-Mail", v?.email ?? c.email, "email")}${field("phone", "Telefon", v?.phone ?? c.phone)}${field("start", monthly ? "Leistungs- und Abrechnungsbeginn" : "Projektbeginn", v?.start || today(), "date")}</div>
 ${field("mode", "Vertragsdauer", v?.mode || mode, monthly && !["google", "monthly"].includes(q.term) && module !== "Website und Betrieb" ? ["Festes Ende", "Monatlich fortlaufend"] : [mode])}
 <small id="termInfo"></small>${field("notice", "Wiedervorlage zur Prüfung (intern)", v?.notice || "", "date")}</fieldset>
 <fieldset hidden><legend>2 · Leistungsbedingungen</legend>
 ${field("module", "Passende Vertragsregelungen", module, contractModules)}
 ${box("plan", "Termine, Übergabe und konkrete Prüfkriterien", v?.plan, 4)}
 <small id="planHint"></small>
 ${box("costs", "Fremdkosten, Lizenzen und Zusatzarbeiten", v?.costs || "Fremdkosten und Zusatzarbeiten nur nach vorheriger Vereinbarung in Textform.", 3)}
 ${box("payment", "Zahlung und Fälligkeit", v?.payment || "Einmalige Werkleistungen werden nach Abnahme, einmalige Dienste nach Leistung und laufende Dienste nach dem jeweiligen Abrechnungsmonat abgerechnet. Die Zahlung erfolgt innerhalb von 14 Kalendertagen nach Zugang der ordnungsgemäßen Rechnung.", 4)}
 ${box("privacy", "Datenzugriff und Verantwortlichkeiten", v?.privacy || "Vor einem Zugriff auf personenbezogene Daten klären beide Seiten die Rollen und schließen erforderliche Datenschutzvereinbarungen ab.", 3)}
 <small>Keine Zugangsdaten eintragen. Bei Auftragsverarbeitung die gesonderte Vereinbarung vor dem Zugriff abschließen.</small></fieldset>
 <fieldset hidden><legend>3 · Entwurf prüfen</legend><div id="reviewContract"></div><label class="task"><input type="checkbox" name="verified"> Geschäftskunde, Vertretung, Leistungsumfang und Preise einschließlich möglicher Abweichungen zum Angebot geprüft.</label><small>Vor der ersten Verwendung rechtlich prüfen lassen. Speichern erstellt einen Entwurf ohne Versand oder Abschluss.</small></fieldset>
 <div class="tools"><button type="button" id="backStep">Zurück</button><button type="button" id="nextStep" class="primary">Weiter</button></div>`,
    (f) => {
      if (step !== 2) {
        advance();
        return;
      }
      if (!f.verified) return alert("Bitte die Angaben bestätigen.");
      const row = {
        ...f,
        number: num,
        version: String(Number(v?.version || 0) + 1),
        state: "Entwurf",
        created: today(),
        snapshot: JSON.stringify(q),
        source: q.number,
        title: q.title,
        fee: String(q.monthly || 0),
        total: String(net(q)),
        end: f.mode === "Festes Ende" ? periodEnd(f.start, q.months) : "",
      };
      const rows = items(c, "contracts");
      const index = k < 0 ? rows.length : k;
      rows[index] = row;
      c.contracts = JSON.stringify(rows);
      record(c, "Vertragsentwurf " + num + " · Angebot " + q.number);
      save();
      render();
      agreementView(i, index);
    },
    "Entwurf speichern",
  );
  const form = $("modal").querySelector("form"),
    el = form.elements,
    steps = [...form.querySelectorAll("fieldset")],
    submit = form.querySelector(".actions .primary");
  const tips = [
    "Seiten, Korrekturen, Formulartest, Hosting, Wartungsumfang, Sicherungen und Export festlegen.",
    "Bestandssystem, Sicherung und Test der Kontaktwege beschreiben.",
    "Standort, Freigaben, Bilder und Zuständigkeit festhalten.",
    "Zielgebiet, Anzeigen, Budgetgrenze und Freigabe dokumentieren.",
    "Anbieter, erlaubte Daten, Testfälle und Abschaltung definieren.",
    "Prototyp oder Echtbetrieb, Schnittstellen, Rollen und Testfälle unterscheiden.",
    "Formate, Korrekturen und Lieferdateien festlegen.",
    "Liefergegenstand, Verantwortliche und Test konkret beschreiben.",
  ];
  const actions = form.querySelector(".actions");
  actions.prepend($("backStep"), $("nextStep"));
  el.module.onchange = () =>
    ($("planHint").textContent = tips[el.module.selectedIndex]);
  el.module.onchange();
  let step = 0,
    manual = !!v;
  const info = () => {
    const end = monthly ? periodEnd(el.start.value, q.months) : "";
    $("termInfo").textContent = !end
      ? "Einmaliger Auftrag ohne laufende Gebühren."
      : (el.mode.value === "Festes Ende"
          ? "Ende am "
          : "Erstmals kündbar zum ") +
        pretty(end) +
        (el.mode.value === "Festes Ende" ? "" : " · danach monatlich");
    if (!manual)
      el.notice.value = end ? [today(), plusDays(end, -30)].sort().at(-1) : "";
  };
  el.notice.oninput = () => (manual = true);
  el.start.oninput = el.mode.onchange = info;
  info();
  for (const name of [
    "client",
    "signer",
    "start",
    "plan",
    "costs",
    "payment",
    "privacy",
  ])
    el[name].required = true;
  function show(n) {
    step = n;
    steps.forEach((s, k) => (s.hidden = n !== k));
    $("wizard").innerHTML = ["Kunde", "Leistung", "Prüfung"]
      .map(
        (x, k) =>
          `<span class="${n === k ? "current" : ""}">${k + 1} · ${x}</span>`,
      )
      .join("");
    $("backStep").hidden = n === 0;
    $("nextStep").hidden = n === 2;
    submit.hidden = n !== 2;
    if (n === 2) {
      const f = Object.fromEntries(new FormData(form));
      $("reviewContract").innerHTML =
        priceRecap(q) +
        `<p class="copy">${esc([num, f.client, f.signer, f.email, f.phone, f.module, "Beginn " + pretty(f.start), $("termInfo").textContent].filter(Boolean).join("\n"))}</p>` +
        [f.plan, f.costs, f.payment, f.privacy]
          .map((x) => `<p class="copy">${esc(x)}</p>`)
          .join("");
      el.verified.checked = false;
    }
    $("modal").scrollTop = 0;
  }
  function advance() {
    for (const input of steps[step].querySelectorAll("input,textarea,select")) {
      input.setCustomValidity(
        input.required && !input.value.trim() ? "Bitte ausfüllen." : "",
      );
      if (!input.reportValidity()) return;
    }
    if (
      step === 0 &&
      el.client.value
        .trim()
        .split("\n")
        .filter((l) => l.trim()).length < 2
    ) {
      el.client.focus();
      return alert(
        "Bitte die Anschrift in einer eigenen Zeile unter der Firma ergänzen.",
      );
    }
    if (step < 2) show(step + 1);
  }
  form.noValidate = true;
  form.oninput = (e) => e.target.setCustomValidity("");
  $("nextStep").onclick = advance;
  $("backStep").onclick = () => show(step - 1);
  show(0);
  fileReturn(i, "offer-" + j);
}

function agreementView(i, k) {
  const c = db.contacts[i],
    v = items(c, "contracts")[k],
    q = JSON.parse(v.snapshot),
    ok = canReach(c);
  const j = items(c, "quotes").findIndex((x) => x.number === v.source);
  const draft = v.state === "Entwurf",
    waiting = v.state === "Zur Unterschrift";
  popup(
    v.number,
    `<p>${esc(c.firma)} · <span class="badge">${esc(readableState(v))}</span> · Fassung ${esc(v.version)}</p>${priceRecap(q)}
 <p class="copy">${esc(v.client)}\n${esc(v.signer)} · ${esc(pretty(v.start))}${v.end ? " bis " + esc(pretty(v.end)) : ""}</p>
 <div class="tools"><button id="contractDownload" class="primary">${draft ? "Entwurfs-PDF" : "Vertrags-PDF"} ↓</button>
 ${draft && ok && j >= 0 ? `<button onclick="agreementForm(${i},${j},${k})">Entwurf ändern</button>` : ""}</div>
 <p id="downloadInfo" role="status"></p>
 ${
   draft || waiting
     ? `<div class="recap"><b>${draft ? "PDF prüfen und zur Unterschrift freigeben" : "Unterschrift ausstehend"}</b><p>${draft ? "Die Freigabe fixiert die Vertragsdaten. Es wird nichts verschickt." : "Vertrags-PDF herunterladen und separat unterzeichnen lassen. Erst danach den Abschluss dokumentieren."}</p>
 ${ok ? (draft ? `<button onclick="changeAgreement(${i},${k},'Zur Unterschrift')">Zur Unterschrift freigeben</button>` : `<button class="primary" onclick="confirmAgreement(${i},${k})">Abschluss erfassen</button>`) : "<small>Kontaktaufnahme pausiert.</small>"}
 <button onclick="changeAgreement(${i},${k},'Verworfen')">Verwerfen</button></div>`
     : `<div class="tools"><button onclick="manageAgreement(${i},${k})">Status und Fristen</button><button onclick="fileView(${i},'documents')">Unterschrift ablegen</button><button onclick="openContractProject(${i},${k})">Zum Projekt</button><button onclick="openContractBill(${i},${k})">Zur Abrechnung</button></div>`
 }
 <button onclick="fileView(${i},'agreements')">Zur Kundenakte</button>`,
  );
  fileReturn(i, "agreements");
  $("contractDownload").onclick = async (e) => {
    const button = e.target,
      note = $("downloadInfo");
    button.disabled = true;
    note.textContent = "PDF wird erstellt …";
    try {
      if (dirty) await flush();
      for (let n = 0; busy && n < 100; n++)
        await new Promise((r) => setTimeout(r, 100));
      if (blocked || busy || dirty) throw Error();
      const r = await api("agreement", {
        cid: c.cid,
        number: v.number,
        revision,
      });
      if (!button.isConnected) return;
      download64(
        r.data,
        v.number + "-" + v.version + (draft ? "-Entwurf" : "") + ".pdf",
        "application/pdf",
      );
      note.textContent =
        "Download gestartet. Bitte das Dokument vor Verwendung prüfen.";
    } catch (e) {
      note.textContent =
        e.code === 422
          ? "PDF nicht möglich. Bitte Sonderzeichen oder Eingabelänge prüfen."
          : "PDF nicht erstellt. Bitte Synchronisierung prüfen und bei abweichendem Datenstand neu laden.";
    } finally {
      button.disabled = false;
    }
  };
}
function changeAgreement(i, k, state, more = {}) {
  const c = db.contacts[i],
    rows = items(c, "contracts"),
    v = rows[k];
  if (
    state === "Zur Unterschrift" &&
    (v.state !== "Entwurf" ||
      !canReach(c) ||
      !confirm(
        "Entwurfs-PDF und Vertragsdaten geprüft? Die Fassung wird festgeschrieben. Es erfolgt kein Versand.",
      ))
  )
    return;
  if (
    state === "Verworfen" &&
    !confirm(
      "Diesen nicht abgeschlossenen Vorgang verwerfen? Das Angebot wird wieder bearbeitbar. Der Vorgang bleibt im Verlauf vermerkt.",
    )
  )
    return;
  if (state === "Laufend" && v.state === "Zur Unterschrift") {
    if (!canReach(c) || !more.signed) return;
    const old = { ...c };
    c.phase = "Gewonnen";
    c.value = v.total;
    trackPhase(c, old);
  }
  Object.assign(v, more, { state });
  if (state === "Verworfen") rows.splice(k, 1);
  c.contracts = JSON.stringify(rows);
  record(
    c,
    "Vertrag " +
      v.number +
      " · " +
      state +
      (more.signed ? " · bestätigt am " + pretty(more.signed) : ""),
  );
  save();
  render();
  if (state === "Verworfen") fileView(i, "offers");
  else agreementView(i, k);
}
function confirmAgreement(i, k) {
  const v = items(db.contacts[i], "contracts")[k];
  dialogForm(
    "Abschluss dokumentieren",
    `<p>${esc(v.client)} · ${esc(v.number)}</p>${field("signed", "Datum des Abschlusses", today(), "date")}<label class="task"><input required type="checkbox" name="accepted"> Der Vertrag wurde verbindlich abgeschlossen. Kontakt auf „Gewonnen“ setzen und den Auftragswert übernehmen.</label><small>Die Angabe ersetzt keine Unterschrift. Bestehende Termine bleiben erhalten.</small>`,
    (f) => {
      if (!f.signed || f.signed > today() || !f.accepted)
        return alert("Abschlussdatum und Bestätigung prüfen.");
      changeAgreement(i, k, "Laufend", { signed: f.signed });
    },
    "Abschluss bestätigen",
  );
  fileReturn(i, "agreements");
}
function manageAgreement(i, k) {
  const v = items(db.contacts[i], "contracts")[k];
  dialogForm(
    v.number,
    `<small>Interne Verwaltung. Die Vertragsfassung bleibt unverändert.</small>${field("state", "Status", v.state, ["Laufend", "Gekündigt", "Beendet"])}${field("end", "Tatsächliches Ende", v.end, "date")}${field("notice", "Nächste Frist prüfen", v.notice, "date")}${box("memo", "Interne Notiz", v.memo)}`,
    (f) => {
      if ((f.state === "Gekündigt" && !f.end) || (f.end && f.end < v.start))
        return alert("Enddatum prüfen.");
      if (f.state === "Laufend" && v.mode === "Festes Ende")
        f.end = periodEnd(v.start, JSON.parse(v.snapshot).months);
      changeAgreement(i, k, f.state, f);
    },
  );
  fileReturn(i, "agreements");
}
