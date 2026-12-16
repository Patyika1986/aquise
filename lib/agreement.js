import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFileSync } from "node:fs";
import "../shared.js";

const fmt = (d) => d.split("-").reverse().join(".");
const eur = (c) =>
  (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const ink = rgb(0.08, 0.15, 0.25),
  muted = rgb(0.27, 0.34, 0.45),
  blue = rgb(0.08, 0.31, 0.72);
const moduleText = {
  "Website und Betrieb":
    "Vereinbarte Seiten und Kontaktwege werden auf Mobilgerät und Desktop geprüft. Der Kunde liefert Bilder, fachliche Angaben und freigegebene Rechtstexte. Änderungen an Domain, DNS und E-Mail bedürfen der Abstimmung. Vor der Abschaltung werden Export, Zugang und Betriebswechsel vorbereitet. Die reguläre Übergabe umfasst die vereinbarten Projektdateien und die für unabhängigen Betrieb vereinbarten Rechte.",
  Modernisierung:
    "Vor Eingriffen prüfen die Parteien den technischen Zustand, die Zugänge und die Rücksicherung des Bestands. Navigation, Kontaktwege und Darstellung werden vor und nach der Änderung verglichen. Ein Systemwechsel, neue Texte oder laufende Pflege sind nur bei ausdrücklicher Beauftragung enthalten.",
  "Google Unternehmensprofil":
    "Der Auftraggeber bleibt Profilinhaber und erteilt Verwaltungsrechte. Beide Seiten prüfen die Berechtigung und zulässige Adressdarstellung. Beiträge und Antworten werden erst nach Freigabe veröffentlicht. Google entscheidet über Verifizierung und Freischaltung. Eine bezahlte Einrichtung desselben Standorts wird ohne Neuaufbau nicht zweimal berechnet.",
  "Google Ads":
    "Vor Kampagnenstart gibt der Kunde Konto, Zielgebiete, Anzeigen, Tagesbudgets und Gesamtbudget in Textform frei. Das Anzeigenbudget zahlt er separat direkt an Google. Bei drohender Überschreitung wird die Kampagne pausiert und Rücksprache gehalten. Keine Erhöhung ohne Zustimmung. Tracking erst nach dokumentierter rechtlicher und technischer Freigabe. Bei Vertragsende werden Anzeigen pausiert, sofern der Kunde keine Übernahme anweist.",
  "KI und Automatisierung":
    "Einsatzzweck, Anbieter, Datenquellen und zulässige Eingaben werden vor Inbetriebnahme dokumentiert. Entwürfe sind vor externer Verwendung fachlich und rechtlich durch den Kunden zu prüfen. Nur ausdrücklich vereinbarte und getestete Abläufe dürfen automatisch ausgelöst werden. Die Parteien prüfen Fehlerfälle, Mehrfachauslösung, manuelle Ersatzbearbeitung, Transparenzpflichten und nötige KI-Kompetenz. Keine Verwendung von Auftragsdaten zu eigenem Modelltraining.",
  "Software und Buchung":
    "Die Parteien legen Systemgrenzen, Rollen, Zugriffsrechte, Testfälle und Schnittstellen vor Umsetzung fest. Prototypen werden mit Testdaten geprüft und sind nicht für den Echtbetrieb vorgesehen. Bei beauftragten Bestell- oder Buchungsabläufen werden Fehler, doppelte Eingaben und Storno getestet. Livebetrieb und Zahlungen erst nach ausdrücklicher Freigabe.",
  "Gestaltung und Inhalte":
    "Format, Zielmedium, Umfang und Lieferdateien richten sich nach dem Projektumfang. Der Kunde prüft Texte, Preise, Produktangaben und gegebenenfalls Allergene vor der Freigabe. Druck, Versand, offene Arbeitsdateien und zusätzliche Formate erfordern eine entsprechende Vereinbarung.",
  "Individuelle Leistung":
    "Für das vereinbarte Ergebnis dienen die dokumentierten Anforderungen und Prüfkriterien als Maßstab. Nicht ausdrücklich vereinbarte Erweiterungen, Schnittstellen und laufende Betreuung bedürfen eines gesonderten Auftrags.",
};

export async function makeAgreement(v) {
  const q = JSON.parse(v.snapshot);
  if (!agreementValid(q) || !moduleText[v.module])
    throw Error("Ungültige Vertragsdaten");
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const asset = (name) => readFileSync(process.cwd() + "/" + name);
  const [normal, bold, logo] = await Promise.all([
    pdf.embedFont(asset("fonts/DejaVuSans.ttf"), { subset: true }),
    pdf.embedFont(asset("fonts/DejaVuSans-Bold.ttf"), { subset: true }),
    pdf.embedPng(asset("brand.png")),
  ]);
  const supported = new Set(normal.getCharacterSet());
  const draft = v.state === "Entwurf";
  pdf.setTitle((draft ? "Entwurf · " : "") + "Vertrag " + v.number);
  pdf.setAuthor("Peters Digital Factory · Peter Lakatos");
  let page, y;
  function text(s, x, top, size = 10, font = normal, color = ink) {
    page.drawText(s, { x, y: 842 - top, font, size, color });
  }
  function newPage() {
    page = pdf.addPage([595, 842]);
    page.drawImage(logo, { x: 46, y: 765, width: 38, height: 38 });
    text("Peters Digital Factory", 94, 57, 14, bold);
    text("Peter Lakatos   /   Nürnberg", 94, 73, 9, normal, muted);
    text(
      draft ? "VERTRAGSENTWURF" : "VERTRAG",
      392,
      55,
      11,
      bold,
      draft ? rgb(0.67, 0.29, 0.02) : blue,
    );
    text(v.number, 392, 72, 8.5);
    page.drawRectangle({ x: 46, y: 749, width: 503, height: 1.6, color: blue });
    text(
      "Peter Lakatos  ·  Schottengasse 2  ·  90402 Nürnberg  ·  USt-IdNr. DE452758383",
      46,
      785,
      8.3,
      normal,
      muted,
    );
    text(
      "peters-digital-factory@outlook.de  ·  +49 176 42794462  ·  peters-digital-factory.de",
      46,
      801,
      8.3,
      normal,
      muted,
    );
    y = 122;
  }
  function room(n) {
    if (y + n > 757) newPage();
  }
  function lines(s, size, font) {
    const out = [];
    for (const raw of String(s).replace(/\r/g, "").split("\n")) {
      let row = "";
      for (const word of raw.trim().split(/\s+/)) {
        if (row && font.widthOfTextAtSize(row + " " + word, size) > 500) {
          out.push(row);
          row = "";
        }
        if (row) row += " ";
        if (font.widthOfTextAtSize(word, size) <= 500) row += word;
        else
          for (const ch of word) {
            if (font.widthOfTextAtSize(row + ch, size) > 500) {
              out.push(row);
              row = "";
            }
            row += ch;
          }
      }
      out.push(row);
    }
    return out;
  }
  function p(s, size = 10, font = normal, color = ink) {
    const clean = String(s).replace(/\t/g, " ");
    if (
      Array.from(clean).some(
        (x) => x !== "\n" && x !== "\r" && !supported.has(x.codePointAt(0)),
      )
    )
      throw Error("Schriftzeichen");
    const rows = lines(clean, size, font);
    room(Math.min(2, rows.length) * (size + 5));
    for (const row of rows) {
      room(size + 5);
      if (row) text(row, 46, y, size, font, color);
      y += size + 5;
    }
    y += 7;
  }
  function h(s) {
    room(65);
    p(s, 12, bold, blue);
  }
  function section(label) {
    newPage();
    p(label, 19, bold);
  }
  const { once, monthly, total, tax, gross } = agreementMoney(q);
  const ongoing = v.mode === "Monatlich fortlaufend";
  const hours = q.term === "hour";
  const minimum = periodEnd(v.start, q.months);
  section("Vertrag über digitale Leistungen");
  p(
    "Geschäftskunden   /   " + fmt(v.created) + "   /   Fassung " + v.version,
    10,
    bold,
    blue,
  );
  h("1   Vertragsparteien");
  p(
    "Auftragnehmer   ·   Peter Lakatos, handelnd unter Peters Digital Factory\nSchottengasse 2, 90402 Nürnberg, Deutschland\npeters-digital-factory@outlook.de   ·   +49 176 42794462",
  );
  p(
    "Auftraggeber   ·   " +
      v.client +
      "\nVertreten durch " +
      v.signer +
      "\n" +
      [v.email, v.phone].filter(Boolean).join("   ·   "),
  );
  p(
    "Der Auftraggeber handelt im Rahmen seiner gewerblichen oder selbstständigen beruflichen Tätigkeit. Die Parteien schließen diesen Vertrag für das nachfolgende Projekt.",
  );
  h("2   Grundlage und Vergütung");
  p(q.title, 12, bold);
  p(
    "Angebot " +
      q.number +
      " vom " +
      fmt(q.issued) +
      "   ·   Beginn " +
      fmt(v.start),
  );
  room(196);
  function row(label, n, highlight = false) {
    const f = highlight ? bold : normal;
    if (highlight)
      page.drawRectangle({
        x: 46,
        y: 842 - y - 9,
        width: 503,
        height: 26,
        color: rgb(0.9, 0.95, 1),
      });
    text(label, 54, y, 10, f);
    text(eur(n), 537 - f.widthOfTextAtSize(eur(n), 10), y, 10, f, blue);
    y += 28;
  }
  if (once)
    row(hours ? "Schätzwert für eine Stunde" : "Einmalige Leistungen", once);
  if (monthly)
    row(
      q.months +
        (+q.months === 1 ? " Monat" : " Monate") +
        " × " +
        eur(monthly) +
        " netto",
      monthly * +q.months,
    );
  row(hours ? "Schätzung netto" : "Summe netto", total);
  row("Umsatzsteuer 19 %", tax);
  row(hours ? "Schätzung brutto" : "Summe inkl. Umsatzsteuer", gross, true);
  p(
    hours
      ? "Abrechnung nach tatsächlichen Minuten zum Stundensatz von " +
          eur(once) +
          " netto. Die Summe ist eine Schätzung, kein Festpreis."
      : monthly
        ? "Die Summe umfasst die Einrichtung, soweit vereinbart, und die Zeit bis " +
          fmt(minimum) +
          ". " +
          (ongoing
            ? "Danach zusätzlich " +
              eur(monthly) +
              " netto je weiterem Monat bis zur Beendigung."
            : "Die Betreuung endet ohne automatische Verlängerung.")
        : "Einmaliger Auftrag ohne laufende Vergütung.",
  );
  section("Leistungen und Projektablauf");
  h("3   " + v.module);
  p(q.scope);
  p(moduleText[v.module]);
  h("4   Projektplan und Übergabe");
  p(v.plan);
  p(
    "Der Kunde stellt die vereinbarten Unterlagen, Inhalte und geeigneten Zugänge rechtzeitig bereit. Fehlende Mitwirkung wird mit Auswirkung und angemessener Nachholfrist mitgeteilt. Die Parteien stimmen eine durch die tatsächliche Verzögerung erforderliche Terminverschiebung ab.",
  );
  h("5   Änderungen und weitere Kosten");
  p(v.costs);
  p(
    "Eine Korrekturrunde umfasst die gebündelte Rückmeldung zu einem Entwurfsstand innerhalb des vereinbarten Konzepts. Neue Anforderungen werden vor Umsetzung mit Aufwand, Preis und Terminauswirkung angeboten. Zusatzkosten bedürfen vorheriger Vereinbarung. Schweigen ist keine Freigabe. Mängelbeseitigung wird nicht als Zusatzkorrektur berechnet.",
  );
  h("6   Abnahme und Inbetriebnahme");
  p(
    "Für vereinbarte Werke wird das beschriebene Ergebnis geschuldet. Nach Fertigstellung erhält der Kunde die prüfbare Fassung mit Testhinweisen. Er prüft anhand des vereinbarten Umfangs und erklärt bei vertragsgerechtem Werk die Abnahme. Unwesentliche Mängel berechtigen nicht zur Verweigerung. Bekannte Mängel und entsprechende Rechtsvorbehalte sind bei Abnahme ausdrücklich festzuhalten.",
  );
  p(
    "Der Auftragnehmer beseitigt geschuldete Mängel innerhalb angemessener Frist und legt den betroffenen Teil erneut zur Prüfung vor. Für eine Abnahmefiktion gelten die gesetzlichen Voraussetzungen. Die Freigabe zur Veröffentlichung wird gesondert dokumentiert. Für laufende Dienste ist die fachgerechte Tätigkeit geschuldet.",
  );
  section("Verantwortung und Datenschutz");
  h("7   Vergütung und Zahlung");
  p(v.payment);
  p(
    "Vereinbarte Abschläge sind auf die Schlussrechnung anzurechnen. Die Abrechnung von Zusatzaufwand nennt Tätigkeiten, Zeitpunkt und Umfang. Gesetzliche Einwendungen, Zurückbehaltungsrechte und Verzugsregelungen bleiben unberührt.",
  );
  h("8   Rechte und Lizenzen");
  p(
    "Der Kunde räumt die für die Durchführung nötigen Rechte an den bereitgestellten Materialien ein. Beide Seiten prüfen ihre eigenen Beiträge auf Rechte Dritter. Eine öffentliche Referenznutzung erfordert eine gesonderte Zustimmung.",
  );
  p(
    "An eigenen Arbeitsergebnissen räumt der Auftragnehmer zunächst die für Prüfung und vereinbarten Betrieb erforderlichen Nutzungsrechte ein. " +
      (v.module === "Website und Betrieb"
        ? "Spätestens zum regulären Ende der vereinbarten Betriebszeit"
        : "Nach vollständiger Zahlung des jeweiligen Werkpreises") +
      " erhält der Kunde ein einfaches, zeitlich und räumlich unbeschränktes Recht zur Nutzung im eigenen Geschäftsbetrieb, einschließlich Vervielfältigung, Bearbeitung, öffentlicher Zugänglichmachung und Betrieb durch beauftragte Dienstleister.",
  );
  p(
    "Drittsoftware, Schriften, Plattformen und bestehende Komponenten unterliegen ihren Lizenzbedingungen. Für den Betrieb nötige Rechte, Einschränkungen und Folgekosten sind vor Beauftragung zu klären. Zwingende gesetzliche Rechte bleiben unberührt.",
  );
  h("9   Vertraulichkeit und personenbezogene Daten");
  p(v.privacy);
  p(
    "Vertrauliche Informationen dürfen nur für den Vertragszweck und nur berechtigten Personen zugänglich gemacht werden. Die Pflicht gilt fort, solange ein Geheimhaltungsinteresse besteht. Rechtmäßig öffentliche und zwingend offenzulegende Informationen sind ausgenommen.",
  );
  p(
    "Die Parteien klären je Verarbeitung ihre Rollen, Rechtsgrundlage, Datenarten, Empfänger und mögliche Drittlandzugriffe. Bei Auftragsverarbeitung ist vor Beginn eine gesonderte Vereinbarung nach Art. 28 DSGVO einschließlich Schutzmaßnahmen erforderlich. Bis zur Klärung werden nur synthetische Testdaten verwendet. Berechtigungen werden auf das Nötige begrenzt. Sicherheitsvorfälle werden der betroffenen Partei unverzüglich mitgeteilt.",
  );
  section("Laufzeit und Abschluss");
  h("10   Vertragsdauer und Kündigung");
  p(
    !monthly
      ? "Dieser Auftrag enthält keine automatische Anschlussbetreuung."
      : ongoing
        ? "Die laufende Betreuung beginnt am " +
          fmt(v.start) +
          ". Eine ordentliche Kündigung ist erstmals zum " +
          fmt(minimum) +
          " und anschließend zum Ende jedes Abrechnungsmonats möglich. Sie muss spätestens zum jeweiligen Ende zugehen. Ohne Kündigung läuft die Betreuung auf unbestimmte Zeit weiter."
        : "Die Betreuung beginnt am " +
          fmt(v.start) +
          " und endet am " +
          fmt(minimum) +
          " ohne automatische Verlängerung. Eine weitere Betreuung bedarf einer gesonderten Vereinbarung.",
  );
  p(
    "Kündigungen können zur Dokumentation per E-Mail erklärt werden. Gesetzliche Kündigungsrechte, insbesondere aus wichtigem Grund, bleiben bestehen. Soweit Werkvertragsrecht gilt, bleibt das Kündigungsrecht des Bestellers bis zur Vollendung nach ` 648 BGB unberührt. Ersparte Aufwendungen sowie anderweitiger und böswillig unterlassener Erwerb werden nach dem Gesetz berücksichtigt. Offene Raten werden nicht automatisch vollständig fällig.",
  );
  h("11   Beendigung und Haftung");
  p(
    "Zum Ende stimmen die Parteien Export, Zugangstransfer, Abschaltung und den Entzug entbehrlicher Rechte ab. Daten werden nach der geltenden Datenschutzvereinbarung zurückgegeben oder gelöscht. Gesetzliche Aufbewahrungspflichten bleiben unberührt.",
  );
  p(
    "Es gelten die gesetzlichen Haftungs- und Mängelregelungen einschließlich Verjährung. Eine Betreuungspauschale begrenzt diese Ansprüche nicht. Bestimmte Umsätze, Plattformentscheidungen oder Suchränge sind ohne ausdrückliche Vereinbarung nicht geschuldet.",
  );
  h("12   Vereinbarungen und Unterschriften");
  p(
    "Individuelle Abreden haben Vorrang. Ergänzend gilt das in Abschnitt 2 bezeichnete Angebot. Bei abweichenden Angaben dieses Vertrags und des Angebots sind die ausdrücklich vereinbarten individuellen Regelungen maßgebend. Es gilt deutsches Recht. Der Gerichtsstand folgt den gesetzlichen Vorschriften.",
  );
  p(
    "Beide Parteien bestätigen, als Unternehmer zu handeln und die vereinbarten Unterlagen erhalten zu haben. Dieser Vertrag dokumentiert die getroffenen Vereinbarungen. Bereits wirksame Abreden bleiben bis zu ihrer einvernehmlichen Änderung bestehen.",
  );
  room(85);
  y += 37;
  for (const [x, label] of [
    [46, "Auftraggeber"],
    [310, "Peter Lakatos"],
  ]) {
    page.drawLine({
      start: { x, y: 842 - y },
      end: { x: x + 235, y: 842 - y },
      thickness: 0.6,
      color: muted,
    });
    text("Ort, Datum und Unterschrift · " + label, x, y + 17, 8, normal, muted);
  }
  const pages = pdf.getPages();
  pages.forEach((pg, i) => {
    page = pg;
    text(i + 1 + " / " + pages.length, 503, 801, 9, bold, blue);
  });
  return pdf.saveAsBase64();
}
