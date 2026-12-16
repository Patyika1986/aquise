let ledger = { bills: [], costs: [] },
  ledgerRev = -1,
  posting = false;
const cents = (n) => euro(n / 100);
const totalOf = (rows, get) => rows.reduce((s, x) => s + get(x), 0);
function finance() {
  const m = date.slice(0, 7),
    bills = ledger.bills.filter((b) => b.issued.startsWith(m)),
    costs = ledger.costs.filter((c) => c.day.startsWith(m));
  const sales = totalOf(bills, (b) => b.net),
    spent = totalOf(costs, (c) => c.amount - c.tax);
  const received = totalOf(
    ledger.bills.flatMap((b) => b.payments).filter((p) => p.day.startsWith(m)),
    (p) => p.amount,
  );
  const due = billable(db, ledger, today());
  return `<section><div class="row"><h2>Monatsübersicht · ${m}</h2><button onclick="costForm()">＋ Ausgabe</button><button onclick="bookExport()">CSV für Steuerberatung</button></div>
 <div class="manageGrid">${[
   ["Berechnet netto", sales],
   ["Ausgaben netto", spent],
   ["Differenz netto", sales - spent],
   ["Erhalten brutto", received],
   ["Umsatzsteuer", totalOf(bills, (b) => b.tax)],
   ["Vorsteuer laut Eingabe", totalOf(costs, (c) => c.tax)],
 ]
   .map(
     ([l, v]) =>
       `<button onclick="toSection('accounts')">${l}<b>${cents(v)}</b></button>`,
   )
   .join("")}</div>
 <small>Nach Belegdatum, Eingänge nach Zahlungsdatum. Vereinfachte Auswertung für deutsche B2B-Leistungen mit 19 % USt. Belege separat archivieren. Das Finanzbuch bleibt bei einer CRM-Wiederherstellung erhalten.</small>
 <details><summary>12 Monate · geplante Vertragsraten netto</summary>${Array.from(
   { length: 12 },
   (_, k) => {
     const d = plusDays(periodEnd(m + "-01", k + 1), 1),
       last = plusDays(d, -1);
     const fee = totalOf(
       db.contacts
         .flatMap((c) => items(c, "contracts"))
         .filter((v) => running(v, last)),
       (v) => +v.fee || 0,
     );
     return `<div class="row">${last.slice(0, 7)}<b>${euro(fee)}</b></div>`;
   },
 ).join(
   "",
 )}<small>Aktive Verträge zum jeweiligen Monatsende. Ohne Einmalbeträge.</small></details></section>
 <section id="billable"><h2>Abrechnung prüfen · ${due.length}</h2><small>Einmalbeträge erst nach erbrachter Leistung bzw. Abnahme abrechnen. Volle Monatsraten erscheinen nach Ablauf des Zeitraums. Frühere Leistungen unter Stammdaten → Frühere Abrechnungen ausschließen.</small>
 ${due.map((r, k) => `<div class="entry"><div class="info"><strong>${esc(db.contacts[r.i].firma)}</strong><small>${esc(r.title)} · ${r.part} · ${pretty(r.to)} · ${cents(r.fee)} netto</small></div><button onclick="edit(${r.i})">Stammdaten</button><button onclick="billForm(${k})">Rechnung erstellen</button></div>`).join("") || "Keine fälligen Vertragsleistungen."}</section>
 <section id="accounts"><h2>Rechnungen · alle Monate</h2>${
   ledger.bills
     .map((b, k) => {
       const left = balanceDue(b),
         late = left && b.due < today();
       return `<div class="entry"><div class="info"><b>${esc(b.name)} · ${b.number}</b><small>${pretty(b.issued)} · ${cents(b.gross)} brutto · fällig ${pretty(b.due)}</small><strong class="${late ? "late" : ""}">${left ? (late ? "Überfällig · " : "") + (left < b.gross ? "Teilbezahlt · " : "") + cents(left) + " offen" : "Bezahlt"}</strong></div><button onclick="billView(${k})">Beleg öffnen</button></div>`;
     })
     .reverse()
     .join("") || "Noch keine Rechnungen."
 }<h3>Ausgaben · ${m}</h3>${costs.map((c) => `<p>${pretty(c.day)} · ${esc(c.title)} · ${cents(c.amount)} brutto</p>`).join("")}</section>`;
}
async function postBook(op, extra = {}, filename) {
  if (posting || dirty || blocked || busy)
    return alert("Bitte Synchronisierung abwarten.");
  posting = true;
  try {
    const r = await api("finance", { op, revision, rev: ledgerRev, ...extra });
    if (!active) return;
    if (filename)
      return download64(
        r.data,
        filename,
        filename.endsWith(".xml") ? "application/xml" : "application/pdf",
      );
    ledger = r.ledger;
    ledgerRev = r.rev;
    $("modal").close();
    render();
    if (op === "issue") billView(ledger.bills.length - 1);
    else if (op === "pay")
      billView(ledger.bills.findIndex((x) => x.number === extra.number));
  } catch (e) {
    if (e.code === 401) return lock("Bitte erneut anmelden.");
    alert(
      e.code === 422
        ? "Eingaben, Zeitraum und Format prüfen."
        : "Bitte neu laden und Buchungsstand prüfen, bevor du es erneut versuchst.",
    );
  } finally {
    posting = false;
  }
}
function billForm(k) {
  const r = billable(db, ledger, today())[k];
  if (!r) return alert("Bitte Abrechnung aktualisieren.");
  const c = db.contacts[r.i],
    v = items(c, "contracts")[r.j],
    parts = (v.client || "").split("\n"),
    city =
      parts.at(-1)?.match(/^(\d{5})\s+(.+)/) ||
      c.city?.match(/^(\d{5})\s+(.+)/);
  const submit = (f, preview) => {
    f.iban = f.iban.replace(/\s/g, "").toUpperCase();
    if (!validIban(f.iban))
      return alert("Gültige deutsche Empfänger-IBAN eingeben.");
    if (
      !preview &&
      (!f.checked ||
        !confirm(
          "Rechnung verbindlich nummerieren? Die Buchung bleibt erhalten.",
        ))
    )
      return;
    postBook(
      preview ? "preview" : "issue",
      { key: r.key, fields: f },
      preview ? "Entwurf.pdf" : "",
    );
  };
  dialogForm(
    "Rechnung · " + c.firma,
    `<p>${r.part} · ${cents(r.fee)} netto · ${cents(r.fee + Math.round(r.fee * 0.19))} brutto</p>
 ${field("title", "Leistung und Umfang", r.title + " · " + r.part)}${field("name", "Firma", parts[0] || c.firma)}${field("street", "Straße und Hausnummer", parts[1] || c.street)}
 <div class="grid">${field("zip", "PLZ", city?.[1])}${field("city", "Ort", city?.[2])}${field("email", "Rechnungs-E-Mail", v.email || c.email, "email")}${field("reference", "Käuferreferenz für XRechnung")}</div>
 ${field("iban", "Deine IBAN (DE)", ledger.bills.at(-1)?.iban)}<div class="grid">${field("from", "Leistung von", r.from, "date")}${field("to", "Bis", r.to, "date")}${field("due", "Zahlbar bis", plusDays(today(), 14), "date")}</div>
 <button type="button" id="sampleBill">Vorschau als PDF</button><label class="task"><input type="checkbox" name="checked" required> In Deutschland steuerpflichtig, geleistet, bisher nicht abgerechnet und Angaben geprüft.</label>`,
    (f) => submit(f, false),
    "Rechnung festschreiben",
  );
  const form = $("sampleBill").form;
  if (r.part !== "Einmalig")
    form.elements.from.readOnly = form.elements.to.readOnly = true;
  $("sampleBill").onclick = () =>
    submit(Object.fromEntries(new FormData(form)), true);
}
function billView(k) {
  const b = ledger.bills[k],
    left = balanceDue(b);
  popup(
    b.number + " · " + b.name,
    `<p>${esc(b.title)} · ${cents(b.gross)} brutto</p><div class="tools">${["pdf", "hybrid", "xml"].map((f, i) => (i === 2 && !b.reference ? "" : `<button onclick="getBill(${k},'${f}')">${["PDF", "ZUGFeRD", "XRechnung XML"][i]} ↓</button>`)).join("")}</div><small>XRechnung nur mit Käuferreferenz. E-Rechnungen vor dem Versand extern validieren.</small>
 ${b.payments.map((p) => `<p>${pretty(p.day)} · ${cents(p.amount)} bezahlt</p>`).join("")}
 ${left ? `<h3>${cents(left)} offen</h3><button onclick="payForm(${k})">Zahlung erfassen</button>${b.due < today() ? ["Zahlungserinnerung", "Mahnung"].map((t) => box("reminder", t + " · Entwurf", t + " zu " + b.number + "\nGuten Tag,\nfür die Rechnung vom " + pretty(b.issued) + " sind seit dem Fälligkeitstag " + pretty(b.due) + " noch " + cents(left) + " offen. Bitte überweisen Sie diesen Betrag bis " + pretty(plusDays(today(), 7)) + " unter Angabe der Rechnungsnummer. Falls sich Ihre Zahlung überschnitten hat, betrachten Sie dieses Schreiben bitte als gegenstandslos.\nPeter Lakatos", 7)).join("") : ""}` : "Bezahlt"}`,
  );
}
function getBill(k, format) {
  const number = ledger.bills[k].number;
  postBook(
    "file",
    { number, format },
    number +
      (format === "xml"
        ? ".xml"
        : format === "hybrid"
          ? "-ZUGFeRD.pdf"
          : ".pdf"),
  );
}
function payForm(k) {
  const b = ledger.bills[k];
  dialogForm(
    "Zahlung · " + b.number,
    field("day", "Eingang", today(), "date") +
      cash("amount", "Betrag brutto (€)", balanceDue(b) / 100),
    (f) => {
      if (confirm("Zahlung verbindlich erfassen?"))
        postBook("pay", {
          number: b.number,
          fields: { day: f.day, amount: Math.round(f.amount * 100) },
        });
    },
  );
}
function costForm() {
  dialogForm(
    "Ausgabe",
    field("day", "Belegdatum", today(), "date") +
      field("title", "Lieferant, Belegnummer und Zweck") +
      cash("amount", "Brutto (€)") +
      field("rate", "Abziehbare Vorsteuer (%)", "0", ["0", "7", "19"]),
    (f) => {
      if (confirm("Ausgabe verbindlich erfassen?"))
        postBook("cost", {
          fields: { ...f, rate: +f.rate, amount: Math.round(f.amount * 100) },
        });
    },
  );
}
function bookExport() {
  const money = (n) => (n / 100).toFixed(2).replace(".", ",");
  const rows = [
    [
      "Art",
      "Datum",
      "Beleg",
      "Partner / Zweck",
      "Netto EUR",
      "Steuer EUR",
      "Brutto EUR",
      "Fällig",
    ],
  ];
  for (const b of ledger.bills) {
    rows.push([
      "Rechnung",
      b.issued,
      b.number,
      b.name,
      money(b.net),
      money(b.tax),
      money(b.gross),
      b.due,
    ]);
    for (const p of b.payments)
      rows.push([
        "Eingang",
        p.day,
        b.number,
        b.name,
        "",
        "",
        money(p.amount),
        "",
      ]);
  }
  for (const c of ledger.costs)
    rows.push([
      "Ausgabe",
      c.day,
      "",
      c.title,
      money(c.amount - c.tax),
      money(c.tax),
      money(c.amount),
      "",
    ]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        "\ufeff" +
          rows
            .map((r) =>
              r
                .map(
                  (s) =>
                    '"' +
                    s.replace(/^\s*[=+@-]/, "'$&").replaceAll('"', '""') +
                    '"',
                )
                .join(";"),
            )
            .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  a.download = "Finanzen-" + today() + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
