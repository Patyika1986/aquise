import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readFileSync } from "node:fs";
export async function makeQuote(q) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(
      q.invoice
        ? readFileSync("fonts/DejaVuSans.ttf")
        : StandardFonts.Helvetica,
      { subset: true },
    ),
    bold = await pdf.embedFont(
      q.invoice
        ? readFileSync("fonts/DejaVuSans-Bold.ttf")
        : StandardFonts.HelveticaBold,
      { subset: true },
    );
  const logo = await pdf.embedPng(readFileSync(process.cwd() + "/brand.png"));
  const ink = rgb(0.08, 0.14, 0.25),
    blue = rgb(0.02, 0.35, 0.8),
    muted = rgb(0.28, 0.35, 0.46);
  const eur = (n) =>
      (n / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" }),
    date = (x) => x.split("-").reverse().join(".");
  const safe = (s) =>
    Array.from(String(s).replace(/\s/g, " "), (x) =>
      font.getCharacterSet().includes(x.codePointAt(0)) ? x : "?",
    ).join("");
  let page, y;
  function text(s, x, top, size = 11, f = font, color = ink) {
    page.drawText(safe(s), { x, y: 842 - top, size, font: f, color });
  }
  function start() {
    page = pdf.addPage([595, 842]);
    page.drawImage(logo, { x: 46, y: 752, width: 46, height: 46 });
    text("Peters Digital Factory", 103, 65, 17, bold);
    text("Peter Lakatos   /   Nürnberg", 104, 82, 10, font, muted);
    text(q.invoice ? "RECHNUNG" : "ANGEBOT", 438, 63, 12, bold, blue);
    text(date(q.issued), 438, 81, 10);
    page.drawRectangle({ x: 46, y: 734, width: 503, height: 2, color: blue });
    text(
      "Peter Lakatos  ·  Schottengasse 2  ·  90402 Nürnberg  ·  USt-IdNr. DE452758383",
      46,
      780,
      9,
      font,
      muted,
    );
    text(
      "peters-digital-factory@outlook.de  ·  +49 176 42794462  ·  peters-digital-factory.de",
      46,
      798,
      9,
      font,
      muted,
    );
    text(String(pdf.getPageCount()), 536, 798, 10, bold, blue);
    y = 138;
  }
  function para(value, size = 11, f = font, color = ink) {
    for (const line of value.split("\n")) {
      let row = "";
      const flush = () => {
        if (y > 735) start();
        text(row, 46, y, size, f, color);
        y += size + 6;
        row = "";
      };
      for (const word of line.split(/\s+/)) {
        if (row && f.widthOfTextAtSize(row + " " + safe(word), size) > 498)
          flush();
        if (row) row += " ";
        for (const ch of safe(word)) {
          if (f.widthOfTextAtSize(row + ch, size) > 498) flush();
          row += ch;
        }
      }
      flush();
    }
    y += 9;
  }
  start();
  para(q.to);
  y += 10;
  para((q.invoice ? "Rechnung " : "Angebot ") + q.number, 12, bold, blue);
  if (!q.invoice) para(q.title, 21, bold);
  else if (q.reference) para("Käuferreferenz " + q.reference);
  para((q.invoice ? "1 × " : "") + q.scope);
  if (q.term === "monthly")
    para(
      "Zum Ende jedes Abrechnungsmonats kündbar. Die Summe gilt für den ersten Monat. Danach " +
        eur(Math.round(100 * q.monthly)) +
        " netto pro weiterem Monat.",
      10,
      font,
      muted,
    );
  if (q.term === "google")
    para(
      "Nach der Mindestlaufzeit monatlich kündbar. Danach " +
        eur(Math.round(100 * q.monthly)) +
        " netto pro weiterem Monat.",
      10,
      font,
      muted,
    );
  if (y > (q.invoice ? 460 : 520)) start();
  const setup = Math.round(100 * q.setup),
    m = Math.round(100 * q.monthly),
    total = setup + m * q.months,
    tax = Math.round(total * 0.19);
  function row(label, n, highlight = false) {
    const val = eur(n),
      f = highlight ? bold : font;
    if (highlight)
      page.drawRectangle({
        x: 46,
        y: 842 - y - 10,
        width: 503,
        height: 30,
        color: rgb(0.9, 0.95, 1),
      });
    text(label, 55, y, 11, f);
    text(val, 537 - f.widthOfTextAtSize(val, 11), y, 11, f, blue);
    y += 31;
  }
  if (setup)
    row(q.invoice ? "Einzelpreis netto" : "Einmalige Leistungen", setup);
  if (m)
    row(
      (q.term === "monthly" || q.term === "care"
        ? "Berechnung  ·  "
        : "Mindestlaufzeit  ·  ") +
        q.months +
        (+q.months === 1 ? " Monat × " : " Monate × ") +
        eur(m),
      m * q.months,
    );
  row("Gesamt netto", total);
  row("Umsatzsteuer 19 %", tax);
  row("Gesamt inkl. Umsatzsteuer", total + tax, true);
  if (q.invoice)
    para(
      "Zahlbar bis " +
        date(q.due) +
        " an Peter Lakatos\nIBAN " +
        q.iban +
        "\nVerwendungszweck " +
        q.number,
      10,
    );
  else
    para(
      "Gültig bis " +
        date(q.until) +
        ". Bei Fragen erreichen Sie mich direkt per E-Mail oder Telefon.",
      10,
      font,
      muted,
    );
  return pdf.saveAsBase64();
}
