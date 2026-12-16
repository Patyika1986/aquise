import "../shared.js";
import { makeQuote } from "./quote.js";
import { Decimal } from "decimal.js";
const fmt = (d) => d.split("-").reverse().join(".");
const label = (b) =>
  b.title +
  " · " +
  fmt(b.from) +
  " – " +
  fmt(b.to) +
  (b.ref ? " · " + b.ref : "");
function electronic(b, InvoiceType) {
  const price = new Decimal(b.net).div(100),
    rate = new Decimal(19),
    email = "peters-digital-factory@outlook.de";
  return {
    header: {
      id: b.number,
      typeCode: InvoiceType.INVOICE,
      issueDate: new Date(b.issued),
      deliveryDate: new Date(b.to),
      currency: "EUR",
      buyerReference: b.reference || undefined,
    },
    seller: {
      name: "Peter Lakatos – Peters Digital Factory",
      address: {
        street: "Schottengasse 2",
        zip: "90402",
        city: "Nürnberg",
        countryCode: "DE",
      },
      vatId: "DE452758383",
      contact: { name: "Peter Lakatos", email, phone: "+4917642794462" },
      electronicAddress: { value: email, scheme: "EM" },
      bankDetails: { iban: b.iban },
    },
    buyer: {
      name: b.name,
      address: {
        street: b.street,
        zip: b.zip,
        city: b.city,
        countryCode: "DE",
      },
      electronicAddress: { value: b.email, scheme: "EM" },
    },
    lines: [
      {
        id: "1",
        product: {
          name: label(b),
          unitCode: "C62",
          vatCategoryCode: "S",
          vatRatePercent: rate,
        },
        quantity: new Decimal(1),
        unitPrice: price,
      },
    ],
    taxBreakdowns: [
      {
        categoryCode: "S",
        ratePercent: rate,
        basisAmount: price,
        calculatedAmount: new Decimal(b.tax).div(100),
      },
    ],
    paymentMeans: {
      typeCode: "30",
      payeeIban: b.iban,
      payeeAccountName: "Peter Lakatos",
    },
    paymentTerms: {
      dueDate: new Date(b.due),
      description: "Zahlbar bis " + fmt(b.due),
    },
  };
}
export async function invoiceFile(b, format) {
  // Only E-invoices require the schemas shipped with the ESM distribution.
  const encoder =
    format === "xml" || format === "hybrid"
      ? await import("@lucaapp/zugferd-ts")
      : null;
  const model = encoder && electronic(b, encoder.InvoiceType);
  if (format === "xml") {
    if (!b.reference) throw Error("Referenz fehlt");
    return Buffer.from(encoder.serializeCiiXrechnung(model)).toString("base64");
  }
  const pdf = await makeQuote({
    ...b,
    invoice: true,
    to: [b.name, b.street, b.zip + " " + b.city, "Deutschland"].join("\n"),
    scope: label(b),
    setup: b.net / 100,
    monthly: 0,
    months: 0,
  });
  if (format === "hybrid")
    return Buffer.from(
      await encoder.embedXml(
        Buffer.from(pdf, "base64"),
        encoder.serializeToXml(model, encoder.ZugferdProfile.EN16931),
      ),
    ).toString("base64");
  return pdf;
}
const goodDate = (d) =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().startsWith(d);
const amount = (n) => Number.isSafeInteger(n) && n > 0 && n <= 999999999;
export async function financeAction(pool, b, send) {
  const { ledger, rev, payload, revision } = (
    await pool.query(
      "SELECT ledger,rev,payload,revision FROM crm_ledger CROSS JOIN aquise_state WHERE aquise_state.id=1 AND crm_ledger.id=1",
    )
  ).rows[0];
  if (rev !== b.rev || revision !== b.revision) return send(409);
  const now = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Berlin",
  });
  const bill = ledger.bills.find((x) => x.number === b.number);
  if (b.op === "file" && bill) {
    try {
      return send(200, { data: await invoiceFile(bill, b.format) });
    } catch {
      return send(422);
    }
  }
  const f = b.fields || {};
  if (b.op === "issue" || b.op === "preview") {
    if (!payload) return send(409);
    const source = billable(payload, ledger, now).find((x) => x.key === b.key);
    if (!source) return send(409);
    const {
      name,
      street,
      zip,
      city,
      email,
      reference,
      iban,
      title,
      due,
      from,
      to,
    } = f;
    if (
      ![name, street, city, email, title].every(
        (s) => typeof s === "string" && s.trim() && s.length <= 200,
      ) ||
      !/^\d{5}$/.test(zip) ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      !validIban(iban) ||
      !goodDate(due) ||
      due < now ||
      !goodDate(from) ||
      !goodDate(to) ||
      from > to ||
      to > now ||
      (source.part !== "Einmalig" &&
        (from !== source.from || to !== source.to)) ||
      typeof reference !== "string" ||
      reference.length > 80
    )
      return send(422);
    const net = source.fee,
      tax = Math.round((net * 19) / 100);
    const number =
      "PDF-RE-" +
      now.slice(0, 4) +
      "-" +
      String(ledger.bills.length + 1).padStart(6, "0");
    const invoice = {
      name,
      street,
      zip,
      city,
      email,
      reference,
      iban,
      title,
      due,
      from,
      to,
      number,
      ref: source.ref,
      key: b.key,
      cid: payload.contacts[source.i].cid,
      net,
      tax,
      gross: net + tax,
      issued: now,
      payments: [],
    };
    if (b.op === "preview")
      return send(200, {
        data: await invoiceFile({ ...invoice, number: "ENTWURF" }, "pdf"),
      });
    ledger.bills.push(invoice);
  } else if (
    b.op === "pay" &&
    bill &&
    amount(f.amount) &&
    f.amount <= balanceDue(bill) &&
    goodDate(f.day) &&
    f.day <= now &&
    f.day >= bill.issued
  ) {
    bill.payments.push({ day: f.day, amount: f.amount });
  } else if (
    b.op === "cost" &&
    amount(f.amount) &&
    goodDate(f.day) &&
    f.day <= now &&
    typeof f.title === "string" &&
    f.title.trim() &&
    f.title.length <= 200 &&
    [0, 7, 19].includes(f.rate)
  ) {
    ledger.costs.push({
      day: f.day,
      title: f.title,
      amount: f.amount,
      rate: f.rate,
      tax: Math.round((f.amount * f.rate) / (100 + f.rate)),
    });
  } else return send(422);
  const update = await pool.query(
    "UPDATE crm_ledger SET ledger=$1,rev=rev+1 WHERE id=1 AND rev=$2 AND EXISTS(SELECT 1 FROM aquise_state WHERE id=1 AND revision=$3) RETURNING rev,ledger",
    [ledger, rev, revision],
  );
  return update.rowCount ? send(200, update.rows[0]) : send(409);
}
