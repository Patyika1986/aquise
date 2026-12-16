# Akquise für Peters Digital Factory

## Einrichtung auf Vercel

1. Im Projekt **aquise** unter **Storage → Create Database → Neon** ein eigenes PostgreSQL-Projekt in Frankfurt anlegen und für Production verbinden. Bei einer vorhandenen dedizierten Datenbank **Connect** verwenden. Die Integration muss `DATABASE_URL` bereitstellen. Eine gepoolte TLS-Verbindung verwenden. Keine Produktivdatenbank für Vorschauversionen freigeben.
2. Unter **Settings → Environment Variables** für Production `APP_PASSWORD` mit einem zufällig generierten Passwort (mindestens 16, empfohlen 24 oder mehr Zeichen) als Sensitive eintragen und im Passwortmanager sichern. Keine Geheimnisse im Repository ablegen.
3. **Deployments → aktuelles Production-Deployment → … → Redeploy**. Ein Aufruf von /api/sync per POST mit X-Aquise: 1 und JSON initialisiert die Tabellen automatisch. Die Startseite macht das selbst.
4. Auf dem bisherigen Gerät anmelden und gegebenenfalls die alte lokale Kopie übernehmen. Der Import ersetzt den gesamten Serverstand. Vorher sichern. Erst nach der Kontrolle am zweiten Gerät die alte Browserkopie entfernen.

## Betrieb

Ein gemeinsamer Zugang für eine Person. Die API prüft Sitzungen bei jedem Zugriff. Das Sitzungscookie läuft nach sieben Tagen ab. Abmelden widerruft die aktuelle Sitzung. Für einen Passwortwechsel APP_PASSWORD ändern und neu deployen. Alte Deployments mit Zugriff auf die Datenbank ebenfalls sperren oder entfernen. Die Oberfläche und der Quelltext sind öffentlich. Die Daten sind nur mit gültiger Sitzung abrufbar. Datenbankzugriffe, Backups, Löschfristen und Auftragsverarbeitung vor der Nutzung mit echten Kundendaten prüfen.

Alle Daten liegen in einem versionierten JSONB-Datensatz (maximal 3 MB). Geänderte Einträge werden nach kurzer Pause gesendet. Geöffnete Geräte fragen alle zehn Sekunden nach Änderungen, solange keine Eingabe aktiv ist. Vor Gerätewechsel auf „Synchronisiert“ warten. Bei Konflikten lokale Fassung sichern, Serverstand laden und fehlende Änderungen manuell nachtragen. Kein Offlinebetrieb. Sicherungen enthalten Klartext.

## Entwicklung

Node 22 oder 24 und PostgreSQL verwenden. Mit `npm ci` installieren. DATABASE_URL und APP_PASSWORD lokal als Umgebungsvariablen setzen, dann `node test/server.js` aufrufen und http://127.0.0.1:3041 öffnen. Für `npm test` die Variable TEST_DATABASE_URL auf eine separate lokale Datenbank namens aquise_test unter 127.0.0.1 setzen.

## Erste Woche

1. Stelle in allen vier Profilen dein Angebot und den Weg zur Projektanfrage vor. Starte mit dem Reinigungsplaner als Bildschirmvideo.
2. Zeige den Kontaktweg am Handy. Suche eine regionale Veranstaltung für Unternehmer und plane die Teilnahme.
3. Vergleiche dein Google-Profil mit deiner Website. Prüfe, ob Leistung, Ort und Kontakt übereinstimmen.
4. Zeige eine Zimmerfreigabe mit fiktiven Daten. Bitte beim persönlichen Austausch um eine Vorstellung bei einem passenden Betrieb.
5. Demonstriere eine wiederkehrende Büroaufgabe. Beantworte offene Anfragen und vereinbare den nächsten Schritt.
6. Bereite zwei Videos vor und prüfe die Lesbarkeit auf deinem Handy.
7. Vergleiche Anfragen nach Herkunft. Plane mehr Zeit für den Kanal mit den meisten passenden Gesprächen.

Die App zeigt täglich ein Thema aus zwölf Angeboten. Wochenenden dienen der Vorbereitung. Die Tagesbilanz zählt nur manuell eingetragene Ergebnisse. Eine Wiedervorlage erscheint beim Öffnen des Tagesplans ab dem eingetragenen Datum. Die App verschickt keine Nachrichten und veröffentlicht keine Beiträge.

