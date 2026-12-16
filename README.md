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

Die App zeigt täglich ein Thema aus zwölf Angeboten. Wochenenden dienen der Vorbereitung. Gespeicherte Anrufversuche werden am Anrufdatum automatisch gezählt. Weitere Kennzahlen und Korrekturen trägst du selbst ein. Eine Wiedervorlage erscheint beim Öffnen des Tagesplans ab dem eingetragenen Datum. Die App verschickt keine Nachrichten und veröffentlicht keine Beiträge.


## Kontakte und Rückrufe

Unter **Kontakte → Anruf erfassen** zuerst die Notizen oder eines der 15 Gesprächsskripte öffnen. Bei einem tatsächlich gewünschten Rückruf **Rückruf vereinbart** wählen und den Termin festlegen. Ein Kontakt hat einen aktiven Folgetermin. Frühere Termine stehen im Verlauf. Die Phase bleibt unabhängig vom letzten Anrufergebnis filterbar. Der Telefonlink erscheint bei hinterlegter Rückruffreigabe und passender Nummer. Eine Kontaktsperre entfernt offene Termine.

Das Dashboard zeigt zum Plandatum alle offenen und überfälligen Termine. **Danach** öffnet die Vorschau. **Kalender ↓** erzeugt eine statische ICS-Kopie in Ortszeit mit Firmenname und Terminart. Für Termine mit Uhrzeit sind 15 Minuten Dauer und ein Erinnerungsvorschlag zehn Minuten vorher hinterlegt. Der Kalender entscheidet, ob er die Erinnerung übernimmt. Kein automatischer Kalenderabgleich oder Push-Versand.

**Löschen** verschiebt einen Kontakt mit Verlauf in den Papierkorb. Dort bleibt er einschließlich aller Angaben bis zur endgültigen Löschung oder Wiederherstellung. Bereits exportierte Sicherungen und Kalenderkopien bleiben separat erhalten.

Der Browser-Test in test/crm.py benötigt Playwright, Chromium und eine leere lokale Testdatenbank mit der Test-App auf Port 3049. Er verwendet ausschließlich Testkontakte.

## Notizen, Ergebnisse und Vertrieb

* **Notiz / Ergebnis** am Kontakt oder im Dashboard erfasst einzelne Einträge unabhängig von Telefonaten. Notiz oder Ergebnis genügt. Die Gesprächsphase und ein bestehender Termin bleiben standardmäßig erhalten. Die Freigabe für einen Rückruf wird weiterhin über den Anrufdialog oder das Kontaktformular dokumentiert.
* Im Dialog unten **Verlauf** aufklappen, um eigene Einträge zu bearbeiten, anzuheften oder endgültig zu löschen. Änderungen am Text korrigieren keine früheren Entscheidungen, Verkaufsphasen oder Termine. Diese bei Bedarf separat aktualisieren. Der Filter **Alle Ergebnisse** wertet das letzte datierte Ergebnis aus diesem Dialog aus. Telefonate haben einen separaten Filter.
* **Vertrieb** zeigt den aktuellen Bestand nach Herkunft und Phase. Eine Chance je Kontakt. Aktive Chancen umfassen Anfrage, Gespräch und Angebot. Die Abschlussquote ist Gewonnen geteilt durch Gewonnen plus Beendet. Sie ist keine historische Monatsauswertung. Fehlende Werte zählen als null. Die Kacheln ohne Termin und mit überfälliger Entscheidung können sich überschneiden.
* Unter **Bearbeiten → Verkaufschance & Herkunft** lassen sich Herkunft, Entscheidungstermin, Entscheidungsträger und Absagegrund pflegen. Die freie Quellenangabe bleibt erhalten. Bei einer Kontaktsperre sind weiterhin interne Notizen möglich.
* Die neuen Angaben bleiben Teil der bisherigen JSON-Sicherung. Alte Kontakte müssen nicht neu importiert werden. Bitte vor der Arbeit auf allen Geräten die Seite neu laden.

## Schutz vor Doppelkontakten

* Unter **Kontakte → Sperrliste** können Betriebe auch ohne Kontaktakte gesperrt werden. **Sperren** am Kontakt, die Phase Kontaktsperre und das gleichnamige Anrufergebnis sperren alle passenden Einträge inklusive verknüpfter Varianten. Termine und Freigaben entfallen. Die App verschickt keine Nachrichten. Externe Kalenderkopien, Telefon und Postfach separat prüfen.
* Die Sperrliste speichert Firma, Telefon, E-Mail, Erfassungsdatum, Grund und Kennung unabhängig von der Kontaktakte. Sie übersteht auch endgültiges Löschen und wird mit wiederhergestellten Sicherungen vereinigt. Alte Sicherungen können damit frühere Sperren reaktivieren. **Sperre aufheben** erfordert Begründung und Bestätigung für die angezeigte Gruppe. Verbleibende Akten stehen danach auf Beendet ohne Freigabe.
* Firma (inklusive verbreiteter Rechtsformvarianten), E-Mail oder Rufnummer (deutsche Vorwahlvarianten) genügen einzeln für einen Treffer. Neue Dubletten werden blockiert, auch bei Treffern im Papierkorb. Bestehende aktive Dubletten bleiben unter **Dubletten prüfen** erhalten, Wählen und Terminanzeige pausieren. Bei einer gemeinsamen Zentrale können mehrere Betriebe betroffen sein. Geänderte Kontaktdaten und Tippfehler sind nicht zuverlässig erkennbar.
* **Anrufen** prüft Rückrufdatum und Synchronisationsstand. Der Wählversuch wird vor Übergabe an die Telefon-App gespeichert, auch wenn dort abgebrochen wird. **Anruf erfassen** anschließend für das tatsächliche Ergebnis verwenden. Bei einem bereits heute protokollierten Kontakt oder Versuch erfordert ein weiterer Anruf eine ausdrückliche Bestätigung. Externe Kontakte selbst dokumentieren.
* Nach dem Update offene Tabs auf allen Geräten neu laden, sobald bisherige Änderungen synchronisiert sind. Ältere App-Versionen können keine Daten mehr schreiben.
