let catalog = [],
  internalView = false,
  priceQuery = "",
  priceGroup = "";
const sheetName = () =>
  internalView ? "Preise-und-Pruefung" : "Preisliste-B2B";
async function downloadSheet(ext) {
  const name = sheetName() + "." + ext;
  try {
    const { data } = await api("pricing", { name });
    download64(
      data,
      name,
      ext === "pdf"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
  } catch {
    alert("Preisliste nicht verfügbar. Verbindung und Anmeldung prüfen.");
  }
}
const priceTerm = (p) =>
  p.term === "hour"
    ? "pro Stunde"
    : p.term === "monthly" || p.term === "care"
      ? "erster Monat"
      : p.months
        ? p.months + " Monate"
        : "einmalig";
function pricePage() {
  return `<section class="pricehead"><div class="row"><div class="tools"><button class="${internalView ? "" : "on"}" onclick="internalView=false;render()">Kundenpreisliste</button><button class="${internalView ? "on" : ""}" onclick="internalView=true;render()">Interne Kalkulation</button></div><div class="tools">${internalView ? "" : '<button onclick="copyPriceLines(this)">Alle Zeilen kopieren</button>'}<button class="primary" onclick="downloadSheet('pdf')">${internalView ? "Internes PDF" : "Kunden-PDF"} ↓</button><button onclick="downloadSheet('docx')">Word ↓</button></div></div>
 <h2>${internalView ? "Einstiegs- und Websitepreise im Vergleich" : "Einstiegspreise für Geschäftskunden"}</h2><p>${internalView ? "Nur für dich. Die Dateien enthalten die interne Kalkulation und Vertragsprüfung. Der Vergleich gilt für den gleichen Zeitraum." : "Alle Preise netto zzgl. 19 % USt. Leistung antippen für Details und Gesamtkosten. Website-Neubau 24 Monate, Google-Betreuung mindestens 3 Monate, KI monatlich kündbar. Anzeigenbudget separat."}</p>
 <div class="tools"><input type="search" id="priceQuery" placeholder="Leistung suchen" aria-label="Leistung suchen" value="${esc(priceQuery)}" oninput="priceQuery=this.value;drawPrices()"><select aria-label="Bereich" onchange="priceGroup=this.selectedIndex?this.value:'';drawPrices()">${options(["Alle Bereiche", ...new Set(catalog.map((p) => p.group))], priceGroup)}</select><small id="hitCount"></small></div></section><div id="priceRows"></div>`;
}
function drawPrices() {
  if (!catalog.length) {
    $("priceRows").innerHTML =
      '<section>Die Preisliste konnte nicht geladen werden. <button onclick="location.reload()">Neu laden</button></section>';
    return;
  }
  let group = "",
    count = 0;
  const rows = catalog
    .map((p, k) => {
      if (
        (priceGroup && priceGroup !== p.group) ||
        ![p.title, p.group, p.scope]
          .join(" ")
          .toLowerCase()
          .includes(priceQuery.toLowerCase().trim())
      )
        return "";
      count++;
      const heading = group === p.group ? "" : `<h2>${esc(p.group)}</h2>`;
      group = p.group;
      const amount = net(p),
        prior = p.website && p.website[0] + p.months * p.website[1];
      const start = p.website || p.term === "hour" ? "" : "ab ";
      const line = parts(p, p.setup, p.monthly);
      return (
        heading +
        `<div class="priceitem"><details><summary><strong>${esc(serviceTitle(p))}</strong><span>${esc(line)}</span></summary>
 <p>${esc(p.scope)} ${esc(termNote(p.term))}</p><small>${priceTerm(p)} · ${start}${euro(amount)} netto · ${start}${euro(Math.round(amount * 119) / 100)} brutto</small></details>
 <button class="on" onclick="fromPrice(${k})">Angebot erstellen</button>
 ${internalView ? `<small class="oldprice">Website · ${p.website ? parts(p, ...p.website) + (prior === amount ? " · gleicher Preis" : " · " + euro(prior - amount) + " Ersparnis für " + priceTerm(p)) : "Individuelles Angebot"}</small>` : ""}</div>`
      );
    })
    .join("");
  $("hitCount").textContent = count + " von " + catalog.length + " Leistungen";
  $("priceRows").innerHTML =
    `<section>${rows || "Keine passenden Leistungen gefunden."}</section>`;
}
function fromPrice(k) {
  const choices = db.contacts
    .map((c, i) => ({ c, i }))
    .filter((o) => canReach(o.c))
    .sort((a, b) => a.c.firma.localeCompare(b.c.firma, "de"));
  const create = `<button type="button" onclick="edit(-1,false,'',${k})">Kontakt anlegen</button>`;
  if (!choices.length)
    return popup(
      "Kontakt benötigt",
      "<p>Bitte zuerst einen aktiven Kontakt anlegen. Gesperrte, beendete und doppelte Kontakte bleiben ausgeblendet.</p>" +
        create,
    );
  dialogForm(
    catalog[k].title,
    `<label>Aktiver Kontakt<select name="client" required><option value="">Kontakt auswählen</option>${choices.map(({ c, i }) => `<option value="${i}">${esc(c.firma)}</option>`).join("")}</select></label><small>Gesperrte, beendete und doppelte Kontakte bleiben ausgeblendet.</small>${create}`,
    (f) => quoteForm(Number(f.client), -1, k),
    "Zum Angebot",
  );
}
function termNote(t) {
  return t === "google"
    ? "Nach der Mindestlaufzeit monatlich kündbar."
    : t === "monthly"
      ? "Zum Ende jedes Abrechnungsmonats kündbar. Die Summe gilt für den ersten Monat."
      : "";
}
function priceSelector() {
  return `<label>Paket übernehmen<select name="pack"><option value="">Individuelles Projekt</option>${catalog.map((p, k) => `<option value="${k}">${esc(p.title)}</option>`).join("")}</select></label>
 <div id="rates" class="tools" hidden><label>Preisbasis<select name="basis"><option value="start">Einstiegspreis</option><option value="web">Websitepreis</option></select></label><label id="paidLabel" class="task"><input type="checkbox" name="paid"> Einrichtung schon bezahlt, kein Neuaufbau</label></div>
 <input type="hidden" name="term"><small id="priceHint"></small>`;
}
function setupRates(form, selected, q) {
  const el = form.elements;
  el.term.value = q.term || "";
  let previous = "",
    lastText = "";
  const update = (replace) => {
    const p = catalog[el.pack.value];
    $("rates").hidden = !p?.website;
    $("paidLabel").hidden = !(
      p?.term === "google" && p.title.startsWith("Profil")
    );
    if (!p) {
      el.term.value = "";
      $("priceHint").textContent = "";
      if (el.scope.value === lastText) el.scope.value = "";
      el.months.value = 0;
      el.monthly.value = 0;
      el.setup.value = 0;
      el.title.value = "";
      form.oninput();
      return;
    }
    const [a, b] =
      el.basis.value === "web" && p.website ? p.website : [p.setup, p.monthly];
    el.setup.value = el.paid.checked && !$("paidLabel").hidden ? 0 : a;
    el.monthly.value = b;
    el.months.value = p.months;
    el.term.value = p.term;
    if (replace) {
      el.title.value = p.title;
      el.scope.value = lastText = p.scope;
    }
    $("priceHint").textContent =
      (p.website
        ? ""
        : "Richtpreis. Umfang und Preis vor dem Speichern prüfen. ") +
      termNote(p.term);
    form.oninput();
  };
  el.pack.onchange = () => {
    if (
      el.scope.value &&
      el.scope.value !== lastText &&
      !confirm(
        "Paket übernehmen und bisherigen Leistungstext sowie Preise ersetzen?",
      )
    ) {
      el.pack.value = previous;
      form.oninput();
      return;
    }
    previous = el.pack.value;
    el.basis.value = "start";
    el.paid.checked = false;
    update(true);
  };
  el.basis.onchange = el.paid.onchange = () => update(false);
  if (selected >= 0) {
    el.pack.value = String(selected);
    el.pack.onchange();
  }
}

function serviceTitle(p) {
  if (p.title === "Webanwendung" || p.title === "Hotel oder Ferienwohnung")
    return p.title + " (Prototyp)";
  if (p.title === "Onlineshop") return "Onlineshop (Grundeinrichtung)";
  return p.title;
}
function parts(p, a, b) {
  const money = (v) => v.toLocaleString("de-DE") + " €";
  if (p.term === "hour") return money(a) + " pro Stunde";
  if (!b)
    return (
      (p.website ? "" : "ab ") +
      money(a) +
      (p.title === "Einzelner Profilbeitrag" ? " pro Beitrag" : " einmalig")
    );
  if (!a) return "ab " + money(b) + " monatlich";
  return money(a) + " Einrichtung · " + money(b) + " monatlich";
}
async function copyPriceLines(button) {
  const lines = [
    "Peters Digital Factory · Einstiegspreise für Geschäftskunden",
    "Netto zzgl. 19 % USt.",
  ];
  let group;
  for (const p of catalog) {
    if (p.group !== group) {
      group = p.group;
      lines.push("", group);
    }
    lines.push(serviceTitle(p) + " · " + parts(p, p.setup, p.monthly));
  }
  lines.push(
    "",
    "Website-Neubau inkl. Hosting und Wartung für 24 Monate. Google-Betreuung mindestens 3 Monate, danach monatlich kündbar. Werbebudget zusätzlich direkt an Google. Keine doppelte Profileinrichtung beim gleichen Standort ohne Neuaufbau. KI monatlich kündbar. Externe Dienste separat. Individuelle Leistungen nach Angebot.",
  );
  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    button.textContent = "Liste kopiert ✓";
  } catch {
    popup(
      "Zum Kopieren markieren",
      box("listCopy", "Kundenpreisliste", lines.join("\n"), 14),
    );
  }
}
