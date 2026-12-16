let inboxRows = [],
  candidates = [];
function intake() {
  return `<section><h2>Website-Anfragen</h2><p>Ungeprüfte Eingänge von peters-digital-factory.de. Angaben vor der Übernahme prüfen. Nach 30 Tagen wird die Eingangskopie gelöscht.</p><button onclick="loadInbox()">Aktualisieren</button><div class="entries" id="inboxList">Lädt …</div></section>
 <section id="researchStart"><h2>Firmenrecherche</h2><div class="grid">${field("sector", "Branche", "Hotel", ["Hotel", "Restaurant", "Bäckerei", "Friseur", "Autowerkstatt", "Zahnarzt"])}${field("area", "Region", "Nürnberg", ["Nürnberg", "Fürth", "Erlangen", "Schwabach"])}</div><div class="tools"><button class="primary" onclick="research()">Betriebe suchen</button><button onclick="mapSearch()">In Google Maps suchen ↗</button></div><small>Öffentliche Einträge von © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkenden</a> über Overpass oder Photon. Keine Kontaktfreigabe. Daten direkt beim Betrieb prüfen.</small>
 <h3>Eigene CSV-Datei</h3><p>Bis 200 Zeilen. Spalten mit Komma oder Semikolon trennen.</p><small>Firma, Person, Telefon, E-Mail, Quelle, Leistung, Notiz</small><input type="file" accept=".csv" onchange="readCSV(this.files[0])"><div id="preview"></div></section>`;
}
async function loadInbox() {
  const target = $("inboxList"),
    count = $("inboxCount");
  if (!target && !count) return;
  try {
    const r = await api("inbox");
    if (count) count.textContent = "Website-Eingang · " + r.leads.length;
    if (!target?.isConnected) return;
    inboxRows = r.leads;
    target.innerHTML =
      inboxRows
        .map(({ data: d, received }, j) => {
          const row = lead(d),
            reason = collision(row, -1),
            match = duplicateOf(row, -1);
          return `<div class="entry"><div class="info"><strong>${esc(row.firma)}</strong> · ${esc(new Date(received).toLocaleString("de-DE"))}<small>${esc([d.name, d.phone, d.email, d.service].join(" · "))}</small><p class="copy">${esc(d.message)}</p><small class="late">${esc(reason)}</small></div><div class="tools">${!reason ? `<button onclick="reviewLead(${j})">Übernehmen</button>` : match && canReach(match) && !db.blacklist.some((o) => matches(row, o)) ? `<button onclick="linkLead(${j})">An Akte anfügen</button>` : ""}<button onclick="discardLead(${j})">Eingang löschen</button></div></div>`;
        })
        .join("") || "<small>Keine offenen Anfragen</small>";
  } catch {
    if (target) target.textContent = "Eingang konnte nicht geladen werden.";
  }
}
function lead(d) {
  return {
    firma: d.company || d.name,
    person: d.name,
    email: d.email,
    phone: d.phone,
    topic: d.service,
    notes: d.message,
    origin: "Website",
    source: "peters-digital-factory.de",
    phase: "Anfrage",
    permit: "Keine Freigabe",
  };
}
async function discardLead(j) {
  if (!confirm("Eingangskopie dauerhaft entfernen?")) return;
  const id = inboxRows[j].id;
  try {
    await api("dismiss", { id });
    loadInbox();
  } catch {
    alert("Löschen fehlgeschlagen.");
  }
}
function reviewLead(j) {
  const { data, id } = inboxRows[j];
  edit(-1, false, id);
  const f = $("modal").querySelector("form");
  for (const [k, v] of Object.entries(lead(data)))
    if (f.elements[k]) f.elements[k].value = v;
}
function linkLead(j) {
  const { data, id } = inboxRows[j],
    row = lead(data),
    c = duplicateOf(row, -1);
  if (!c || !canReach(c) || !confirm("Anfrage an " + c.firma + " anfügen?"))
    return;
  record(
    c,
    "Website-Anfrage · " +
      [data.name, data.email, data.phone, data.service, data.message].join(
        "\n",
      ),
  );
  c.requestId = id;
  commit(c);
}
const choose = (n) => $("app").querySelector("[name=" + n + "]");
function mapSearch() {
  window.open(
    "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(choose("sector").value + " " + choose("area").value),
    "_blank",
    "noopener",
  );
}
async function research() {
  const node = $("preview");
  node.textContent = "Suche läuft …";
  try {
    const { rows } = await api("research", {
      area: choose("area").selectedIndex,
      sector: choose("sector").selectedIndex,
    });
    if (node.isConnected) showPreview(rows);
  } catch {
    node.textContent =
      "OpenStreetMap derzeit nicht erreichbar. Bitte später versuchen oder die Kartensuche nutzen.";
  }
}
async function readCSV(file) {
  if (!file) return;
  if (file.size > 500000) return alert("CSV bis 500 KB verwenden.");
  const parsed = Papa.parse(await file.text(), {
    header: true,
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t"],
    transformHeader: (x) => x.trim().toLowerCase(),
  });
  if (
    !parsed.meta.fields?.includes("firma") ||
    parsed.errors.some((e) => e.code !== "UndetectableDelimiter") ||
    parsed.data.length > 200
  )
    return alert("Spalte Firma, maximal 200 Zeilen und Trennzeichen prüfen.");
  showPreview(
    parsed.data.map((d) => ({
      firma: d.firma,
      person: d.person,
      phone: d.telefon,
      email: d["e-mail"] || d.email,
      topic: d.leistung,
      notes: d.notiz,
      source: d.quelle,
    })),
  );
}
function showPreview(rows) {
  if (!rows.length) {
    $("preview").textContent =
      "Keine Treffer. Andere Branche oder Kartensuche versuchen.";
    return;
  }
  candidates = rows.map((c) =>
    Object.fromEntries(
      Object.entries(c).map(([k, v]) => [k, String(v || "").trim()]),
    ),
  );
  $("preview").innerHTML =
    `<h3>Vorschau · ${rows.length} Betriebe</h3><small>Nur ausgewählte Betriebe werden als Recherche ohne Freigabe angelegt.</small>` +
    candidates
      .map((c, j) => {
        const warning = !crmKeys({ firma: c.firma }).length
          ? "Firma fehlt"
          : collision(c, -1) ||
            (candidates.slice(0, j).some((o) => matches(o, c))
              ? "Doppelt in Vorschau"
              : "");
        return `<label class="task"><input type="checkbox" value="${j}" ${warning ? "disabled" : ""}><span>${esc(c.firma)}<small>${esc([c.person, c.phone, c.email, c.source, c.topic, c.notes].filter(Boolean).join(" · "))}</small><small class="late">${esc(warning)}</small></span></label>`;
      })
      .join("") +
    `<button onclick="importSelected()">Auswahl übernehmen</button>`;
}
function importSelected() {
  const list = Array.from(
    $("preview").querySelectorAll("input:checked:not(:disabled)"),
    (el) => candidates[+el.value],
  );
  if (!list.length || !confirm(list.length + " Kontakte übernehmen?")) return;
  let n = 0;
  for (const c of list)
    if (!collision(c, -1)) {
      db.contacts.push({
        ...c,
        phase: "Recherche",
        phaseSince: today(),
        origin: "Eigene Recherche",
        permit: "Keine Freigabe",
      });
      n++;
    }
  commit();
  $("preview").innerHTML = n+" Kontakte übernommen. "+db.contacts.slice(db.contacts.length-n).map((c,k)=>`<button onclick="fileView(${db.contacts.length-n+k})">${esc(c.firma)} öffnen</button>`).join("")
  toSection("preview")
}
function connections() {
  return `<section><h2>Erinnerungen</h2><p>Morgens zwischen 7 und 8 Uhr im Winter bzw. 8 und 9 Uhr im Sommer, wenn etwas fällig ist. Keine minutengenauen Alarme. Auf dem iPhone die App in Safari über Teilen zum Home-Bildschirm hinzufügen und dort öffnen.</p><div class="tools"><button class="primary" onclick="pushSetup(true)">Push aktivieren & testen</button><button onclick="pushSetup(false)">Dieses Gerät abmelden</button></div><p id="pushStatus"></p></section>
 <section><h2>Google Kalender</h2><p>Einseitiges Abo für offene CRM-Termine. Alle mit dem privaten Link sehen Firma, Terminart und Zeit. Google bestimmt die Aktualisierung. Änderungen bitte in der Akquise-App vornehmen.</p><div class="tools"><button onclick="feedSetup(true)">Privaten Link erzeugen</button><button onclick="feedSetup(false)">Link widerrufen</button><a target="_blank" rel="noopener" href="https://calendar.google.com/calendar/u/0/r/settings/addbyurl">Bei Google eintragen ↗</a></div><p id="feedStatus"></p><small>Am Computer unter Weitere Kalender → Über URL den Link einfügen. Beim Erzeugen eines neuen Links das Abo ersetzen. Bereits geladene Kopien separat entfernen.</small></section>`;
}
async function feedSetup(enable) {
  if (
    !confirm(
      enable
        ? "Link erstellen? Ein bisheriger Link wird ungültig."
        : "Kalenderzugriff widerrufen?",
    )
  )
    return;
  try {
    const r = await api("feed", { enable });
    $("feedStatus").innerHTML = enable
      ? `<label>Jetzt kopieren<input readonly onclick="this.select()" value="${esc(location.origin)}/api/calendar?key=${esc(r.token)}"></label>`
      : "Link widerrufen.";
  } catch {
    alert("Kalender konnte nicht aktualisiert werden.");
  }
}
async function pushSetup(on) {
  const node = $("pushStatus");
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    node.textContent =
      "Web Push ist auf diesem Gerät oder in diesem Browser nicht verfügbar.";
    return;
  }
  try {
    if (on && (await Notification.requestPermission()) !== "granted") {
      node.textContent =
        "Bitte Benachrichtigungen in den Geräteeinstellungen erlauben.";
      return;
    }
    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (on && !sub) {
      const { key } = await api("settings");
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
    }
    if (sub) {
      await api(on ? "subscribe" : "unsubscribe", { sub });
      if (!on) await sub.unsubscribe();
    }
    node.textContent = on
      ? "Testnachricht an den Push-Dienst übergeben."
      : "Auf diesem Gerät deaktiviert.";
  } catch {
    node.textContent =
      "Einrichtung fehlgeschlagen. Berechtigung und Netzwerk prüfen.";
  }
}
