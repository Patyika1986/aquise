const uuid = () => crypto.randomUUID();
const plusDays = (day, n) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const box = (key, label, value = "", lines = 4) =>
  `<label>${label}<textarea name="${key}" rows="${lines}">${esc(value)}</textarea></label>`;
const cash = (key, label, val = "") =>
  `<label>${label}<input required type="number" step="0.01" min="0" max="9999999" name="${key}" value="${esc(val)}"></label>`;
function popup(title, body) {
  const m = $("modal");
  m.innerHTML = `<div class="row"><h2>${esc(title)}</h2><button onclick="$('modal').close()">Schließen</button></div>${body}`;
  m.showModal();
  m.scrollTop = 0;
}
function mutate(i, key, j, value, log) {
  const c = db.contacts[i],
    rows = items(c, key);
  if (!value) {
    if (!confirm("Eintrag entfernen?")) return;
    rows.splice(j, 1);
  } else if (j < 0) rows.push(value);
  else rows[j] = value;
  c[key] = JSON.stringify(rows);
  if (log) record(c, log);
  commit();
}
function canReach(c) {
  return !closed(c) && !duplicateSet.has(c);
}
function extraEntry(t) {
  const c = db.contacts[t.i],
    args = t.i + "," + t.j;
  return `<div class="entry"><div class="slot ${late(t) ? "late" : ""}">${esc(pretty(t.due))} · ${esc(t.time || "Ganztägig")}<small>${esc(t.kind)}</small></div><div class="info"><strong>${esc(c.firma)}</strong><small>${esc(t.next)}</small></div><div class="tools"><button class="on" onclick="fileView(${t.i})">Akte</button><button onclick="taskForm(${args})">Verschieben</button><button onclick="calendar(${args})">Kalender ↓</button><button onclick="taskDone(${args})">Erledigt</button></div></div>`;
}
function taskDone(i, j) {
  const c = db.contacts[i],
    rows = items(c, "tasks"),
    t = rows[j];
  if (!confirm(appointment(t) + " erledigt?")) return;
  rows.splice(j, 1);
  c.tasks = JSON.stringify(rows);
  record(c, "Erledigt · " + appointment(t));
  commit();
}
function taskForm(i, j = -1) {
  const c = db.contacts[i],
    t = items(c, "tasks")[j] || { due: date };
  if (!canReach(c)) return;
  dialogForm(
    c.firma,
    schedule(t) +
      (j < 0
        ? ""
        : `<button type="button" class="danger" onclick="mutate(${i},'tasks',${j},null,'Zusatztermin entfernt')">Termin löschen</button>`),
    (f) => {
      if (!f.due) return alert("Datum fehlt.");
      if (
        f.time &&
        openEvents(db).some(
          (x) =>
            x.due === f.due &&
            x.time === f.time &&
            !(j >= 0 && x.i === i && x.j === j),
        ) &&
        !confirm("Diesen Zeitpunkt doppelt belegen?")
      )
        return;
      mutate(
        i,
        "tasks",
        j,
        { ...f, id: t.id || uuid() },
        "Termin · " + appointment(f),
      );
    },
    "Termin speichern",
  );
}
function fileView(i) {
  const c = db.contacts[i],
    ok = canReach(c);
  popup(
    c.firma,
    `<p>${esc([c.person, c.phone, c.email].filter(Boolean).join(" · "))}</p><div class="tools"><button onclick="edit(${i})">Stammdaten</button><button onclick="activity(${i})">Notiz / Ergebnis</button>${ok ? `<button onclick="mailForm(${i})">E-Mail</button><button class="primary" onclick="quoteForm(${i})">＋ Angebot</button>` : ""}</div>
 <h3>Termine</h3>${ok ? `<button onclick="taskForm(${i})">＋ Aufgabe oder Termin</button>` : "<small>Kontaktaufnahme pausiert</small>"}
 ${openEvents(db)
   .filter((t) => t.i === i)
   .sort(byTime)
   .map((t) =>
     t.j < 0
       ? `<div class="entry"><div class="info">${esc(appointment(c))}</div><button onclick="edit(${i},true)">Bearbeiten</button><button onclick="finish(${i})">Erledigt</button></div>`
       : extraEntry(t),
   )
   .join("")}
 <h3>Angebote</h3>${
   items(c, "quotes")
     .map(
       (q, j) =>
         `<div class="entry"><div class="info">${esc(q.number)} · ${euro(net(q))} netto<small>${esc(q.title)}</small></div><button onclick="downloadQuote(${i},${j})">PDF ↓</button>${ok ? `<button onclick="quoteForm(${i},${j})">Bearbeiten</button>` : ""}<button onclick="mutate(${i},'quotes',${j},null)">Entfernen</button></div>`,
     )
     .join("") || "<small>Noch kein Angebot</small>"
 }
 <h3>Verträge</h3><button onclick="contractForm(${i})">＋ Vertrag</button>${contractRows(c, i)}
 <h3>Dokumente</h3><small>PDF, JPEG oder PNG bis 2 MB. Separat in der Datenbank, außerhalb der JSON-Sicherung.</small><input type="file" accept=".pdf,.jpg,.jpeg,.png" onchange="uploadDoc(${i},this.files[0])"><div id="docs">Lädt …</div>
 <h3>Datenschutz</h3><button onclick="privacyForm(${i})">${c.review ? "Prüfung am " + esc(pretty(c.review)) : "Löschfrist festlegen"}</button>${historyView(c)}`,
  );
  listDocs(i);
}
const packs = [
  ["Individuelles Projekt", 0, 0, 0],
  ["Onepager inkl. Hosting und Wartung", 299, 50, 24],
  ["Website mit bis zu fünf Seiten inkl. Hosting und Wartung", 499, 70, 24],
  ["Modernisierung Onepager", 199, 0, 0],
  ["Modernisierung bis fünf Seiten", 350, 0, 0],
  ["Google-Unternehmensprofil einrichten", 249, 0, 0],
];
const net = (q) =>
  (Math.round(+q.setup * 100) +
    Math.round(+q.monthly * 100) * Number(q.months)) /
  100;
function quoteForm(i, j = -1) {
  const c = db.contacts[i],
    q = items(c, "quotes")[j] || {
      number:
        "A-" +
        today().replaceAll("-", "") +
        "-" +
        uuid().slice(0, 6).toUpperCase(),
      issued: today(),
      until: plusDays(today(), 14),
      to: [c.firma, c.person].filter(Boolean).join("\n"),
      title: c.topic,
      setup: c.value || 0,
      monthly: "0",
      months: "0",
    };
  if (!canReach(c)) return;
  dialogForm(
    "Angebot erstellen",
    field(
      "pack",
      "Paket übernehmen",
      null,
      packs.map((p) => p[0]),
    ) +
      `<div class="grid">${field("number", "Angebotsnummer", q.number)}${field("issued", "Datum", q.issued, "date")}${field("until", "Gültig bis", q.until, "date")}${field("title", "Projekt", q.title)}</div>` +
      box("to", "Empfänger und Anschrift", q.to, 3) +
      box("scope", "Leistungen, Übergabe und Zahlungsbedingungen", q.scope) +
      `<div class="grid">${cash("setup", "Einmalig netto (€)", q.setup)}${cash("monthly", "Monatlich netto (€)", q.monthly)}${field("months", "Mindestlaufzeit in Monaten", q.months, "number")}</div><p id="quoteTotal"></p><small>Der Gesamtwert ersetzt den Wert der Verkaufschance. Die Phase bleibt unverändert. Download danach unter Akte → Angebote.</small>`,
    async (f) => {
      delete f.pack;
      if (
        !f.title.trim() ||
        !f.to.trim() ||
        !f.scope.trim() ||
        !f.number.trim() ||
        !f.issued ||
        f.until < f.issued ||
        +f.months < 0 ||
        +f.months > 600 ||
        (+f.monthly > 0 && !+f.months) ||
        !net(f)
      )
        return alert(
          "Bitte Leistungsumfang, Daten, Preis und Laufzeit prüfen.",
        );
      if (
        db.contacts.some((x, k) =>
          items(x, "quotes").some(
            (o, l) => (k !== i || l !== j) && o.number === f.number,
          ),
        )
      )
        return alert("Angebotsnummer bereits vergeben.");
      c.value = String(net(f));
      mutate(
        i,
        "quotes",
        j,
        f,
        "Angebot gespeichert · " + f.number + " · " + euro(net(f)),
      );
    },
    "Angebot speichern",
  );
  const form = $("modal").querySelector("form"),
    el = form.elements;
  el.pack.onchange = () => {
    const [title, setup, monthly, months] = packs[el.pack.selectedIndex];
    Object.assign(el.title, { value: title });
    el.setup.value = setup;
    el.monthly.value = monthly;
    el.months.value = months;
    form.oninput();
  };
  form.oninput = () => {
    const n = net(Object.fromEntries(new FormData(form)));
    $("quoteTotal").textContent =
      euro(n) +
      " netto · " +
      euro(Math.round(n * 119) / 100) +
      " inkl. 19 % USt.";
  };
  form.oninput();
}
function download64(data, name, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([Uint8Array.from(atob(data), (x) => x.charCodeAt(0))], { type }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function downloadQuote(i, j) {
  const q = items(db.contacts[i], "quotes")[j];
  try {
    const r = await api("quote", { q });
    download64(r.data, q.number + ".pdf", "application/pdf");
  } catch {
    alert("PDF konnte nicht erstellt werden. Textlänge und Verbindung prüfen.");
  }
}
async function listDocs(i) {
  const node = $("docs");
  try {
    const { files } = await api("files", { cid: db.contacts[i].cid });
    node.innerHTML =
      files
        .map(
          (f, k) =>
            `<div class="entry"><span class="info">${esc(f.name)} · ${Math.ceil(f.size / 1024)} KB</span><button data-get="${k}">Laden</button><button data-del="${k}" class="danger">Löschen</button></div>`,
        )
        .join("") || "<small>Keine Dateien</small>";
    node.onclick = async (e) => {
      const { get, del } = e.target.dataset;
      if (get == null && del == null) return;
      const f = files[get ?? del];
      if (del != null && !confirm(f.name + " endgültig löschen?")) return;
      try {
        const r = await api(del != null ? "removeFile" : "getFile", {
          id: f.id,
          cid: db.contacts[i].cid,
        });
        if (del == null) download64(r.data, f.name, "application/octet-stream");
        else listDocs(i);
      } catch {
        alert("Datei nicht verfügbar.");
      }
    };
  } catch {
    node.textContent = "Dokumente nach der Synchronisierung erneut öffnen.";
  }
}
async function uploadDoc(i, file) {
  if (!file) return;
  if (file.size > 2000000 || !/\.(pdf|jpe?g|png)$/i.test(file.name))
    return alert("Bitte PDF, JPEG oder PNG bis 2 MB auswählen.");
  const reader = new FileReader(),
    cid = db.contacts[i].cid;
  reader.onload = async () => {
    try {
      await api("upload", {
        cid,
        name: file.name,
        data: reader.result.split(",")[1],
      });
      if ($("docs") && db.contacts[i]?.cid === cid) listDocs(i);
    } catch {
      alert(
        "Upload fehlgeschlagen. Synchronisierung, Format und Speicherplatz prüfen.",
      );
    }
  };
  reader.readAsDataURL(file);
}
function mailForm(i) {
  const c = db.contacts[i],
    q = items(c, "quotes").at(-1);
  if (!canReach(c)) return;
  const templates = [
    [
      "Antwort auf Ihre Anfrage",
      "vielen Dank für Ihre Nachricht. Was soll sich durch das Projekt in Ihrem Arbeitsalltag konkret verbessern? Gerne kläre ich die nächsten Schritte mit Ihnen.",
    ],
    [
      "Ihr Angebot" + (q ? " " + q.number : ""),
      "anbei erhalten Sie wie besprochen mein Angebot" +
        (q
          ? " über " + euro(net(q)) + " netto, gültig bis " + pretty(q.until)
          : "") +
        ". Welche Fragen sind für Ihre Entscheidung noch offen?",
    ],
    [
      "Termin bestätigen",
      "gerne bestätige ich unseren Termin" +
        (c.due ? " am " + pretty(c.due) + " " + (c.time || "") : "") +
        ". Was möchten Sie dabei als Erstes besprechen?",
    ],
    [
      "Rückfrage zum Angebot",
      "wie vereinbart melde ich mich zu meinem Angebot. Passt der Umfang oder sollen wir einzelne Leistungen noch einmal gemeinsam durchgehen?",
    ],
  ];
  const allowed =
    ["Beides", "E-Mail"].includes(c.permit) &&
    /^[^\s@,;]+@[^\s@,;]+$/.test(c.email);
  popup(
    c.firma,
    field(
      "tpl",
      "Vorlage",
      "",
      templates.map((a) => a[0]),
    ) +
      field("subject", "Betreff") +
      box(
        "body",
        "Entwurf für " + esc(c.email || "fehlende E-Mail-Adresse"),
        "",
        10,
      ) +
      `<small>${allowed ? "Vor dem Versand prüfen. PDF im E-Mail-Programm selbst anhängen." : "Öffnen erst mit Adresse und dokumentierter E-Mail-Freigabe."}</small><button id="openMail" ${allowed ? "" : "disabled"}>Im E-Mail-Programm öffnen</button>`,
  );
  const input = (n) => $("modal").querySelector("[name=" + n + "]"),
    tpl = input("tpl");
  tpl.onchange = () => {
    const [title, body] = templates[tpl.selectedIndex];
    input("subject").value = title + " · " + (c.topic || c.firma);
    input("body").value =
      "Guten Tag " +
      (c.person || "an das Team von " + c.firma) +
      ",\n\n" +
      body +
      "\n\nFreundliche Grüße\nPeter Lakatos\nPeters Digital Factory\nhttps://peters-digital-factory.de\n+49 176 42794462";
  };
  tpl.onchange();
  $("openMail").onclick = async () => {
    if (!allowed || dirty || blocked || busy)
      return alert("Synchronisierung abwarten.");
    const uri =
      "mailto:" +
      encodeURIComponent(c.email).replace("%40", "@") +
      "?subject=" +
      encodeURIComponent(input("subject").value) +
      "&body=" +
      encodeURIComponent(input("body").value);
    if (
      (recentTouch(c) >= today() || c.mailDay === today()) &&
      !confirm(
        "Heute wurde bereits ein Kontakt oder Entwurf erfasst. Noch einen Entwurf öffnen?",
      )
    )
      return;
    const next = { ...c, mailDay: today() };
    record(next, "E-Mail-Entwurf geöffnet · Versand separat dokumentieren");
    const payload = {
      ...db,
      contacts: db.contacts.map((x) => (x === c ? next : x)),
    };
    busy = true;
    $("modal").inert = true;
    try {
      const r = await api("write", { revision, payload });
      db = payload;
      revision = r.revision;
      $("modal").close();
      render();
      location.href = uri;
    } catch {
      alert("Datenstand prüfen und neu laden.");
    } finally {
      busy = false;
      $("modal").inert = false;
    }
  };
}
