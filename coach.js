const prompts = [
  "Gespräch vorbereiten",
  "Heute priorisieren",
  "Angebot entwerfen",
  "Gespräche zusammenfassen",
  "Offene Angebote prüfen",
  "Facebook-Beitrag schreiben",
  "Zusatzleistung finden",
];
let coachId = "",
  coachMode = 0;
function rankLeads() {
  return db.contacts
    .map((c, i) => {
      const need = c.need?.trim() ? 30 : 0,
        volume = valueOfDeal(c) >= 1000 ? 20 : valueOfDeal(c) > 0 ? 10 : 0;
      const phase = { Anfrage: 10, Gespräch: 20, Angebot: 30 }[c.phase] || 0;
      const interest =
        ["Interesse", "Angebot angefragt", "Zusage"].includes(
          latestResult(c)?.result,
        ) || ["Interesse", "Angebot gewünscht"].includes(c.result)
          ? 20
          : 0;
      return { c, i, score: need + volume + phase + interest };
    })
    .filter((x) => canReach(x.c) && x.c.phase !== "Gewonnen")
    .sort((a, b) => b.score - a.score);
}
function followQueue() {
  return db.contacts.flatMap((c, i) =>
    !canReach(c)
      ? []
      : items(c, "quotes").flatMap((q, j) => {
          if (linked(c, q) >= 0) return [];
          const sent = items(c, "dispatch").find((x) => x.number === q.number);
          const due = sent ? plusDays(sent.day, 5) : "";
          const soon = q.until <= plusDays(date, 3);
          if (sent?.reply || (!soon && (!due || due > date))) return [];
          return [
            {
              c,
              i,
              j,
              q,
              reason:
                q.until < date
                  ? "Abgelaufen"
                  : soon
                    ? "Läuft bald ab"
                    : "Seit 5 Tagen ohne erfasste Antwort",
            },
          ];
        }),
  );
}
function dispatchQuote(i, j) {
  const c = db.contacts[i],
    q = items(c, "quotes")[j],
    rows = items(c, "dispatch");
  let k = rows.findIndex((x) => x.number === q.number);
  dialogForm(
    "Versand dokumentieren · " + q.number,
    field("day", "Tatsächlich versandt am", rows[k]?.day || today(), "date") +
      field("reply", "Antwort erhalten am (optional)", rows[k]?.reply, "date") +
      "<small>Nach fünf Tagen ohne erfasste Antwort erscheint eine interne Wiedervorlage. Es wird nichts versendet.</small>",
    (f) => {
      if (
        !f.day ||
        f.day < q.issued ||
        f.day > today() ||
        (f.reply && (f.reply < f.day || f.reply > today()))
      )
        return alert("Versand- und Antwortdatum prüfen.");
      mutate(
        i,
        "dispatch",
        k,
        { ...f, number: q.number },
        "Versandstatus · " +
          q.number +
          " · " +
          pretty(f.day) +
          (f.reply ? " · Antwort " + pretty(f.reply) : ""),
      );
    },
  );
}
function coaching() {
  const rows = followQueue();
  return `<section id="followQueue"><h2>Angebote prüfen · ${rows.length}</h2><small>Versand und Antwort direkt am Angebot erfassen. Nach fünf Tagen ohne Antwort oder drei Tage vor Ablauf prüfen. Eine Erinnerung erteilt keine Kontaktfreigabe.</small>${rows.map(({ i, j, c, q, reason }) => `<div class="entry"><div class="info"><b>${esc(c.firma)} · ${esc(q.number)}</b><small>${reason} · gültig bis ${esc(pretty(q.until))}</small></div><button onclick="fileView(${i},'offer-${j}')">Angebot prüfen</button></div>`).join("")}</section>
 <section><h2>Chancen nach Priorität</h2><small>Bis 30 Punkte für konkreten Bedarf, 20 für Auftragswert, 30 für Verkaufsphase, 20 für Interesse. Interne Orientierung, keine Abschlusswahrscheinlichkeit.</small>${rankLeads()
   .map(
     ({ i, c, score }) =>
       `<div class="entry"><b>${score}/100</b><div class="info">${esc(c.firma)}<small>${esc(c.need || "Bedarf klären")} · ${esc(c.permit || "Keine Freigabe")}</small></div><button onclick="startCoach(${i})">Gespräch planen</button><button onclick="fileView(${i})">Akte</button></div>`,
   )
   .join("")}</section>`;
}
function startCoach(i) {
  coachId = db.contacts[i].cid;
  coachMode = 0;
  go(11);
}
function coach() {
  const list = db.contacts
    .map((c, i) => ({ c, i }))
    .filter((o) => canReach(o.c));
  const selected = list.find((o) => o.c.cid === coachId) || list[0],
    c = selected?.c,
    i = selected?.i;
  return `<section><h2>Vertriebsassistent</h2>
 <div class="grid"><label>Aufgabe<select id="coachMode" onchange="coachMode=+this.value;render()">${prompts.map((p, n) => `<option value="${n}" ${n === coachMode ? "selected" : ""}>${p}</option>`).join("")}</select></label>
 <label>Kundenkontext<select onchange="coachId=this.value;render()">${list.map((o) => `<option value="${esc(o.c.cid)}" ${c === o.c ? "selected" : ""}>${esc(o.c.firma)}</option>`).join("")}</select></label></div>
 ${c ? `<p>Freigabe laut Akte · ${esc(c.permit || "Keine Freigabe")} · nur im vereinbarten Umfang verwenden.</p><div class="tools"><button onclick="fileView(${i})">Kundenakte</button><button onclick="siteForm(${i})">Website prüfen</button><button onclick="quoteForm(${i})">Angebot erstellen</button></div>` : ""}
 <h3>Lokale Arbeitshilfe</h3><p class="copy">${esc(localDraft(c))}</p>
 <details><summary>Einwände im Gespräch</summary><p>„Zu teuer“ · Was möchten Sie zuerst lösen? Wir können den ersten Schritt eingrenzen und die Gesamtkosten vergleichen.</p><p>„Schon versorgt“ · Verstanden, dann belasse ich es dabei. Vielen Dank für Ihre Zeit.</p><p>„Kein Interesse“ · Danke für die klare Rückmeldung. Ich beende das Gespräch. Bei Widerspruch direkt in der Akte sperren.</p></details>
 </section><section><h2>KI-Assistent</h2><small id="aiState">Verbindung wird geprüft …</small>
 ${box("prompt", "Anfrage an OpenAI · vor dem Senden anonymisieren", prompts[coachMode] + " für Peters Digital Factory in Nürnberg. " + (c && [0, 2, 6].includes(coachMode) ? "Thema: " + (c.topic || "Webdesign") + ". " : "") + "Bitte gib einen konkreten Entwurf mit nächstem Schritt.", 5)}
 <button onclick="appendContext()">Lokale Arbeitshilfe in Vorschau übernehmen</button>
 <label class="task"><input id="aiConsent" type="checkbox"> Inhalt geprüft. Nur den sichtbaren Text an OpenAI übermitteln. API-Kosten möglich.</label>
 <button class="primary" id="askAI" onclick="askAI()" disabled>KI-Entwurf erstellen</button><p class="copy" id="aiAnswer" role="status"></p><small>Ergebnisse prüfen. Keine automatische Übernahme oder Kontaktaufnahme.</small></section>`;
}
function appendContext() {
  document.querySelector("[name=prompt]").value +=
    "\n" + document.querySelector("section .copy").innerText;
  $("aiConsent").checked = false;
}
async function aiStatus() {
  const status = $("aiState"),
    button = $("askAI");
  document.querySelector("[name=prompt]").oninput = () =>
    ($("aiConsent").checked = false);
  try {
    const r = await api("aiStatus");
    status.textContent = r.enabled
      ? "OpenAI ist konfiguriert."
      : "Zum Aktivieren in Vercel unter Environment Variables OPENAI_API_KEY als Secret für Production speichern und neu deployen. Lokale Arbeitshilfen sind verfügbar.";
    button.disabled = !r.enabled;
  } catch {
    status.textContent = "KI-Verbindung nicht verfügbar.";
  }
}
async function askAI() {
  if (!$("aiConsent").checked)
    return alert("Bitte die Übermittlung bestätigen.");
  const button = $("askAI"),
    out = $("aiAnswer");
  const prompt = document.querySelector("[name=prompt]").value;
  button.disabled = true;
  $("aiConsent").checked = false;
  out.textContent = "Entwurf wird erstellt …";
  try {
    out.textContent = (await api("assistant", { prompt, consent: true })).text;
  } catch {
    out.textContent =
      "Entwurf nicht verfügbar. Textlänge (maximal 6.000 Zeichen), API-Schlüssel und Guthaben prüfen.";
  } finally {
    button.disabled = false;
  }
}
function localDraft(c) {
  if (coachMode === 1)
    return [
      nextWork(executiveData())[0],
      ...rankLeads()
        .slice(0, 5)
        .map(
          (x) =>
            x.c.firma +
            " · " +
            x.score +
            " Punkte · " +
            (x.c.next || "Bedarf klären"),
        ),
    ].join("\n");
  if (coachMode === 4)
    return (
      db.contacts
        .flatMap((x) =>
          !canReach(x)
            ? []
            : items(x, "quotes")
                .filter((q) => linked(x, q) < 0)
                .map(
                  (q) =>
                    x.firma +
                    " · " +
                    q.number +
                    " · gültig bis " +
                    pretty(q.until),
                ),
        )
        .join("\n") || "Keine offenen Angebote."
    );
  if (coachMode === 5)
    return "Wie schnell finden Kunden auf Ihrer Website den Kontakt? Öffnen Sie Ihre Seite am Handy und prüfen Sie, ob Leistung, Einsatzgebiet und Kontakt auf Anhieb sichtbar sind. Wo hakt es bei Ihnen?\nPeter Lakatos · Nürnberg · peters-digital-factory.de";
  if (!c) return "Bitte zuerst einen aktiven Kontakt anlegen.";
  const need = c.need || c.topic || "Ihre Website",
    sector = c.sector || "Ihrem Betrieb";
  const idea = /hotel|praxis|friseur|termin|buchung/i.test(sector + " " + need)
    ? "Online-Terminbuchung"
    : /lager|planung|aufgabe|prozess/i.test(need)
      ? "Webanwendung für interne Abläufe"
      : /such|google|sichtbarkeit/i.test(need)
        ? "Google Unternehmensprofil"
        : /website|webdesign/i.test(need)
          ? "Mobile Kontaktanfrage und lokale Auffindbarkeit"
          : "Website mit Kontaktformular";
  const history = logs(c)
    .filter((x) => x.activity || x.result)
    .map((x) => x.at + " · " + x.text)
    .join("\n");
  if (coachMode === 3)
    return (
      (history || "Keine Gesprächseinträge.") +
      "\nNächster Schritt · " +
      (c.next || "offen")
    );
  if (coachMode === 6)
    return (
      "Prüfen, ob " +
      idea +
      " zum Bedarf „" +
      need +
      "“ passt. Bestehende Verträge vorab vergleichen."
    );
  if (coachMode === 2)
    return (
      "Angebotsentwurf für " +
      c.firma +
      "\nZiel · " +
      need +
      "\nVorschlag · " +
      idea +
      "\nUmfang, Übergabetermin und Abnahme abstimmen. Preise aus der Preisliste im Angebot festlegen."
    );
  return (
    (callable(c)
      ? "Guten Tag, hier ist Peter Lakatos aus Nürnberg. Passt es gerade für unser vereinbartes Gespräch zu „"
      : "Nur für ein angefragtes Gespräch vorbereiten. Keine Telefonfreigabe. Thema „") +
    need +
    "“?\nWie läuft das heute bei " +
    sector +
    " ab? Wo geht am meisten Zeit verloren?\nDarf ich Ihnen zeigen, wie " +
    idea +
    " dabei helfen könnte?\nWelche Ergebnisse sind Ihnen wichtig und wann wollen Sie entscheiden?\nZum Abschluss nächsten Schritt und Kontaktweg ausdrücklich vereinbaren."
  );
}
