let revision = -1,
  busy = false,
  dirty = false,
  blocked = false,
  timer,
  active = false;
const statusText = (m) => ($("syncState").textContent = m);
async function api(action, extra = {}) {
  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Aquise": "1" },
    body: JSON.stringify({ action, protectionVersion: 2, ...extra }),
    signal: AbortSignal.timeout(action === "assistant" ? 30000 : 16000),
  });
  const result = await response.json();
  if (!response.ok)
    throw { code: response.status, setup: result.setup, issues: result.issues };
  return result;
}
function lock(message) {
  catalog = [];
  internalView = false;
  active = false;
  $("workspace").hidden = true;
  $("modal").close();
  $("gate").hidden = false;
  $("notice").textContent = message;
  $("pass").value = "";
}
function failure(e) {
  if (e.code === 401) return lock("Bitte melde dich erneut an.");
  if (e.code === 409 || e.code === 413) {
    blocked = true;
    $("conflict").hidden = false;
    statusText(
      e.code === 409
        ? "Auf einem anderen Gerät geändert. Deine Änderungen wurden nicht übertragen."
        : "Speichergrenze von 3 MB erreicht. Änderungen nicht übertragen.",
    );
    return;
  }
  const msg = e.setup
    ? (e.issues?.join(" ") || "Einrichtung unvollständig.") +
      " Bitte in Vercel für Production prüfen und neu bereitstellen."
    : e.code === 429
      ? "Zu viele Versuche. Bitte nach 15 Minuten erneut versuchen."
      : "Verbindung fehlgeschlagen. Datenbank und Internet prüfen.";
  if (active)
    statusText(
      dirty ? "Nicht gespeichert · Erneuter Versuch in 10 Sekunden" : msg,
    );
  else $("notice").textContent = msg;
}
function save() {
  reconcile(db);
  dirty = true;
  clearTimeout(timer);
  if (blocked) return;
  statusText("Wird gespeichert …");
  timer = setTimeout(flush, 250);
}
async function flush() {
  if (!active || blocked || busy || !dirty) return;
  busy = true;
  dirty = false;
  let ok = false;
  try {
    const result = await api("write", { revision, payload: db });
    revision = result.revision;
    ok = true;
    statusText(dirty ? "Wird gespeichert …" : "Synchronisiert ✓");
  } catch (e) {
    dirty = true;
    failure(e);
  } finally {
    busy = false;
    if (ok && dirty) save();
    else if (ok && page === 7) loadInbox();
  }
}
function editing() {
  return (
    $("modal").open ||
    ["TEXTAREA", "INPUT", "SELECT"].includes(document.activeElement.tagName)
  );
}
async function refresh() {
  if (busy || blocked) return;
  if (active && dirty) return flush();
  if (active && editing()) return;
  busy = true;
  try {
    const result = await api("read");
    if (!active) {
      try {
        catalog = (await api("pricing", { name: "catalog" })).data;
      } catch {
        catalog = [];
      }
    }
    if (active && (dirty || editing())) return;
    if (
      active &&
      result.revision === revision &&
      (page === 0 || page === 7) &&
      !document.querySelector("#preview input")
    )
      loadInbox();
    if (
      !active ||
      result.revision !== revision ||
      result.rev !== ledgerRev ||
      JSON.stringify(result.checks) !== JSON.stringify(siteChecks)
    ) {
      if (!dirty) {
        siteChecks = result.checks || {};
        ledgerRev = result.rev;
        ledger = result.ledger;
        revision = result.revision;
        db = result.payload || { start: today(), contacts: [], days: {} };
        const upgrade = [...db.contacts, ...(db.trash || [])].some(
          (c) => !c.cid,
        );
        reconcile(db);
        if (upgrade) save();
        theme = index();
        render();
      }
      active = true;
      $("gate").hidden = true;
      $("workspace").hidden = false;
      $("legacy").hidden = !localStorage.getItem(key);
      if (!result.payload && !dirty && !localStorage.getItem(key)) save();
    }
    if (!dirty) statusText("Synchronisiert ✓");
  } catch (e) {
    failure(e);
  } finally {
    busy = false;
    if (active && dirty) flush();
  }
}
$("login").onsubmit = async (e) => {
  e.preventDefault();
  $("enter").disabled = true;
  try {
    await api("login", { password: $("pass").value });
    $("pass").value = "";
    await refresh();
  } catch (err) {
    if (err.code === 401) lock("Passwort stimmt nicht.");
    else failure(err);
  } finally {
    $("enter").disabled = false;
  }
};
async function logout() {
  if (dirty || busy)
    return alert(
      "Bitte zuerst die Synchronisierung abwarten oder bei einem Konflikt die Sicherung herunterladen und neu laden.",
    );
  try {
    await api("logout");
    lock("Abgemeldet");
    location.replace(location.pathname);
  } catch {
    alert("Abmeldung fehlgeschlagen. Bitte erneut versuchen.");
  }
}
function migrate() {
  let old = localStorage.getItem(key);
  if (old) restore(new Blob([old]));
}
function forget() {
  if (
    confirm(
      "Alte lokale Kopie löschen? Prüfe zuerst deine synchronisierten Daten.",
    )
  ) {
    localStorage.removeItem(key);
    $("legacy").hidden = true;
  }
}
addEventListener("beforeunload", (e) => {
  if (
    dirty ||
    (busy && active && $("syncState").textContent.includes("gespeichert"))
  ) {
    e.preventDefault();
    e.returnValue = true;
  }
});
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
addEventListener("online", () => {
  if (active) refresh();
});
document.addEventListener("visibilitychange", () => {
  if (active) refresh();
});
setInterval(() => {
  if (active && !document.hidden) refresh();
}, 10000);
refresh();
