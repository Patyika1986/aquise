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

Die App zeigt täglich ein Thema aus zwölf Angeboten. Wochenenden dienen der Vorbereitung. Gespeicherte Anrufversuche werden am Anrufdatum automatisch gezählt. Weitere Kennzahlen und Korrekturen trägst du selbst ein. Eine Wiedervorlage erscheint beim Öffnen des Tagesplans ab dem eingetragenen Datum. Die App verschickt keine Kundennachrichten und veröffentlicht keine Beiträge.


## Kontakte und Rückrufe

Unter **Kontakte → Anruf erfassen** zuerst die Notizen oder eines der 15 Gesprächsskripte öffnen. Bei einem tatsächlich gewünschten Rückruf **Rückruf vereinbart** wählen und den Termin festlegen. Ein Kontakt hat einen Haupttermin und beliebig viele weitere Termine im Rahmen des Speicherlimits. Frühere Termine stehen im Verlauf. Die Phase bleibt unabhängig vom letzten Anrufergebnis filterbar. Der Telefonlink erscheint bei hinterlegter Rückruffreigabe und passender Nummer. Eine Kontaktsperre entfernt offene Termine.

Das Dashboard zeigt zum Plandatum alle offenen und überfälligen Termine. **Danach** öffnet die Vorschau. **Kalender ↓** erzeugt eine statische ICS-Kopie in Ortszeit mit Firmenname und Terminart. Für Termine mit Uhrzeit sind 15 Minuten Dauer und ein Erinnerungsvorschlag zehn Minuten vorher hinterlegt. Der Kalender entscheidet, ob er die Erinnerung übernimmt. Das laufende Abo und Push werden separat unter Daten aktiviert.

**Löschen** verschiebt einen Kontakt mit Verlauf in den Papierkorb. Dort bleibt er einschließlich aller Angaben bis zur endgültigen Löschung oder Wiederherstellung. Bereits exportierte Sicherungen und Kalenderkopien bleiben separat erhalten.

Der Browser-Test in test/crm.py benötigt Playwright, Chromium und eine leere lokale Testdatenbank mit der Test-App auf Port 3049. Er verwendet ausschließlich Testkontakte.

## Notizen, Ergebnisse und Vertrieb

* **Notiz / Ergebnis** am Kontakt oder im Dashboard erfasst einzelne Einträge unabhängig von Telefonaten. Notiz oder Ergebnis genügt. Die Gesprächsphase und ein bestehender Termin bleiben standardmäßig erhalten. Die Freigabe für einen Rückruf wird weiterhin über den Anrufdialog oder das Kontaktformular dokumentiert.
* Im Dialog unten **Verlauf** aufklappen, um eigene Einträge zu bearbeiten, anzuheften oder endgültig zu löschen. Änderungen am Text korrigieren keine früheren Entscheidungen, Verkaufsphasen oder Termine. Diese bei Bedarf separat aktualisieren. Der Filter **Alle Ergebnisse** wertet das letzte datierte Ergebnis aus diesem Dialog aus. Telefonate haben einen separaten Filter.
* **Vertrieb** zeigt den aktuellen Bestand nach Herkunft und Phase. Eine Chance je Kontakt. Aktive Chancen umfassen Anfrage, Gespräch und Angebot. Die Abschlussquote ist Gewonnen geteilt durch Gewonnen plus Beendet. Sie ist keine historische Monatsauswertung. Fehlende Werte zählen als null. Die Kacheln ohne Termin und mit überfälliger Entscheidung können sich überschneiden.
* Unter **Bearbeiten → Verkaufschance & Herkunft** lassen sich Herkunft, Entscheidungstermin, Entscheidungsträger und Absagegrund pflegen. Die freie Quellenangabe bleibt erhalten. Bei einer Kontaktsperre sind weiterhin interne Notizen möglich.
* Die neuen Angaben bleiben Teil der bisherigen JSON-Sicherung. Alte Kontakte müssen nicht neu importiert werden. Bitte vor der Arbeit auf allen Geräten die Seite neu laden.

## Schutz vor Doppelkontakten

* Unter **Kontakte → Sperrliste** können Betriebe auch ohne Kontaktakte gesperrt werden. **Sperren** am Kontakt, die Phase Kontaktsperre und das gleichnamige Anrufergebnis sperren alle passenden Einträge inklusive verknüpfter Varianten. Termine und Freigaben entfallen. Die App verschickt keine Kundennachrichten. Externe Kalenderkopien, Telefon und Postfach separat prüfen.
* Die Sperrliste speichert Firma, Telefon, E-Mail, Erfassungsdatum, Grund und Kennung unabhängig von der Kontaktakte. Sie übersteht auch endgültiges Löschen und wird mit wiederhergestellten Sicherungen vereinigt. Alte Sicherungen können damit frühere Sperren reaktivieren. **Sperre aufheben** erfordert Begründung und Bestätigung für die angezeigte Gruppe. Verbleibende Akten stehen danach auf Beendet ohne Freigabe.
* Firma (inklusive verbreiteter Rechtsformvarianten), E-Mail oder Rufnummer (deutsche Vorwahlvarianten) genügen einzeln für einen Treffer. Neue Dubletten werden blockiert, auch bei Treffern im Papierkorb. Bestehende aktive Dubletten bleiben unter **Dubletten prüfen** erhalten, Wählen und Terminanzeige pausieren. Bei einer gemeinsamen Zentrale können mehrere Betriebe betroffen sein. Geänderte Kontaktdaten und Tippfehler sind nicht zuverlässig erkennbar.
* **Anrufen** prüft Rückrufdatum und Synchronisationsstand. Der Wählversuch wird vor Übergabe an die Telefon-App gespeichert, auch wenn dort abgebrochen wird. **Anruf erfassen** anschließend für das tatsächliche Ergebnis verwenden. Bei einem bereits heute protokollierten Kontakt oder Versuch erfordert ein weiterer Anruf eine ausdrückliche Bestätigung. Externe Kontakte selbst dokumentieren.
* Nach dem Update offene Tabs auf allen Geräten neu laden, sobald bisherige Änderungen synchronisiert sind. Ältere App-Versionen können keine Daten mehr schreiben.

## Kundenakte und Büro

* In der Akte lassen sich weitere Aufgaben und Termine anlegen, bearbeiten, abschließen und löschen. Nach Abschluss des Haupttermins rückt der nächste Zusatztermin nach. Auch hier entsteht durch einen Termin allein keine Freigabe. Die Haupttermine werden weiterhin über Anruf, Ergebnis und Bearbeiten gepflegt.
* **Akte → Angebot** übernimmt einen Paketpreis oder individuelle Beträge. Empfänger, Leistungsumfang, Zahlung, Laufzeit und Gültigkeit vor Verwendung prüfen. Das zuletzt gespeicherte Angebot bestimmt den Netto-Auftragswert. Nach dem Speichern die Akte erneut öffnen und PDF herunterladen. Das P stammt aus dem Website-Favicon. Für den Versand selbst anhängen. Vier E-Mail-Entwürfe übernehmen die Kundendaten und lassen sich vor der Übergabe an das Mailprogramm ändern.
* **Büro** zeigt gewonnene Kunden und Verträge, monatliche Beträge, Prüftermine und individuelle Löschfristen. Keine automatische Löschung der Akten. Kündigungen mit Enddatum zählen bis zum Ende. Die Erinnerungen lassen sich über die Datumsfelder zurücksetzen.
* PDF, PNG und JPEG werden in Neon separat gespeichert. Grenzen sind 2 MB pro Datei und 200 MB insgesamt. Die JSON-Sicherung enthält Angebote und Verträge, aber keine Dokumentdateien, Push-Abos, Kalenderfreigaben oder offenen Website-Anfragen. Vor Wiederherstellung Dokumente sichern. Fehlende Akten verlieren ihre Dokumente. Der Papierkorb bewahrt Dateien bis zum endgültigen Löschen auf.
* **Vertrieb** zeigt Karten zum Ziehen oder Auswählen, Tages-, Wochen- und Monatsvergleich der Tagesbilanz sowie den Auftragswert im Monat des Plandatums. Die Prognose ist eine Schätzung auf Basis aktueller Phasen und erwarteter Entscheidungsdaten. Sie bildet keine Rechnungen oder Zahlungsflüsse ab.
* **Social Media** zeigt den Redaktionskalender. Vorlagen direkt aus dem Tagesvorschlag übernehmen. Texte und Publikationsstatus werden manuell gepflegt.

## Import und Verbindungen

* **Eingang** zeigt ungeprüfte Formularkopien nach EmailJS-Annahme. Öffentlich beschreibbar mit Herkunftsfilter, Mengenlimit und Referenzprüfung. Die Herkunft ist kein Identitätsnachweis. Eingang nie als Einwilligung interpretieren. Die App hat keinen Zugriff auf das Postfach. Übernahme und Verknüpfung erfolgen nach Sichtprüfung. Die Kopie entfällt bei Übernahme oder im täglichen Lauf nach 30 Tagen. Bei Verbindungsfehlern das Postfach prüfen.
* Firmen manuell nach Stadt und Branche suchen. OpenStreetMap über Overpass und Photon liefert je nach Datenbestand auch unvollständige Treffer. Alternativ eigene CSV mit Kopfzeile Firma,Person,Telefon,E-Mail,Quelle,Leistung,Notiz bis 500 KB und 200 Zeilen. Nur ausgewählte Einträge werden übernommen.
* **Daten → Push aktivieren & testen** auf jedem gewünschten Gerät. Auf iOS zuerst zum Home-Bildschirm hinzufügen. VAPID-Schlüssel werden in Neon angelegt. Vercel Cron ruft /api/reminders täglich um 06 Uhr UTC auf. Es gibt eine generische Tagesmeldung für offene Termine, Fristen und Beiträge. Für signierte Aufrufe CRON_SECRET als geheime Vercel-Variable setzen. Ohne diese Variable wird der Aufruf nach Zeitfenster und User-Agent gefiltert und auf einen Versand pro Tag begrenzt. Das ist keine Authentifizierung.
* **Daten → Privaten Link erzeugen** erstellt einen widerrufbaren, vertraulichen Kalenderlink. Am Desktop in Google Kalender unter Weitere Kalender → Über URL abonnieren. Einseitig, Aktualisierung durch Google. Firma, Terminart und Zeit werden an den Kalenderdienst übertragen. Der Link gewährt Lesezugriff ohne Login. Bei Verlust widerrufen und externes Abo löschen.
* Die lokale Test-Suite test/office.py benötigt eine separate leere Datenbank wie test/crm.py und CRM_PORT. Keine Tests mit Produktionsdaten durchführen.

## Preislisten

**Preise** zeigt die B2B-Einstiegspreise zeilenweise. Antippen öffnet die Leistungsbeschreibung und Gesamtkosten. Kopieren übernimmt alle Kundenzeilen, unabhängig vom Suchfilter. Interne Kalkulation und Kundenunterlagen haben getrennte Downloads. Die Preise und Dokumente liegen separat in Neon unter dem Präfix pricing-v1 und sind ausschließlich über die angemeldete Sitzung abrufbar. Die JSON-Kontaktsicherung enthält sie nicht.

**Angebot erstellen** übernimmt die gewählte Leistung und ihren Einstiegspreis. Bei veröffentlichten Paketen steht zusätzlich der Websitepreis zur Wahl. Die Beträge im erstellten Angebot werden unabhängig vom Katalog gespeichert. Ohne installierten Katalog können individuelle Angebote weiterhin manuell erstellt werden.

## Vom Angebot zum B2B-Vertrag

1. Im Büro unter „Angebote ohne Vertrag“ ein Angebot öffnen oder in der Kundenakte eines anlegen. Bei abgelaufenen Angeboten zuerst die Konditionen klären.
2. „Vertrag erstellen“ wählen. Anschrift, Vertretung, Beginn und Vertragsdauer prüfen. Die App übernimmt die Preise aus dem gespeicherten Angebot und rechnet mit 19 % Umsatzsteuer.
3. Leistungsbaustein, konkrete Prüfkriterien, Termine, Fremdkosten, Zahlung und Datenschutz mit dem Angebot abgleichen. Nur für Geschäftskunden verwenden. Das Muster vor dem Einsatz rechtlich prüfen lassen.
4. Entwurf speichern und das Entwurfs-PDF lesen. Die Freigabe fixiert die Eingaben. Das Vertrags-PDF selbst übermitteln und die Unterschrift separat einholen. Die unterschriebene Fassung in der Kundenakte ablegen. Ein neu erzeugtes PDF ersetzt kein unterschriebenes Original.
5. Erst nach verbindlichem Abschluss „Abschluss erfassen“ wählen. Das setzt den Kontakt auf „Gewonnen“. Termine bleiben erhalten. Offene Verträge sind über das Dashboard erreichbar.

Der mobile Test in test/agreement.py verwendet eine leere lokale Testdatenbank, CRM_PORT und APP_PASSWORD sowie Chromium, Playwright und pdftotext.

## Tagessteuerung, Projekte und Vertrieb

Das Dashboard schlägt zuerst fällige Termine und Prüfungen vor. „Tagesplan vorziehen“ schaltet für das gewählte Datum zu den sechs Arbeitsblöcken um. Die Zielquote folgt dem gewonnenen Auftragswert im Vertrieb. Raten, tatsächliche Zahlungseingänge und offene Rechnungsbeträge laufen separat.

Unter Kontakte in der Akte Branche, Bedarf und angeforderten Kontakt mit Nachweis pflegen. Die Vertriebsrangfolge ist eine einfache Punktwertung. Versand und Antwort am jeweiligen Angebot eintragen. Nach fünf Tagen ohne erfasste Antwort und vor Ablauf erscheint eine interne Prüfung. Keine Kontaktaufnahme erfolgt automatisch.

Bestätigte Verträge erzeugen eine Projektcheckliste. Weitere Projekte, Zeiten, Kosten und Website über die Kundenakte pflegen. Der Monatsbericht verwendet den gewählten Monat und lässt interne Kosten weg. Der Browserdruck ermöglicht eine PDF-Datei.

## Überwachung und Assistent

Nur berechtigte Domains aktivieren. Der tägliche Vercel-Job ab 06 Uhr UTC prüft öffentliche HTTPS-Startseiten über IPv4 und bewahrt Tagesmessungen bis zu 90 Tage auf. Er erkennt einfache HTML-Merkmale und das Zertifikatsende. Domainverlängerungen manuell eintragen. Die Messung liefert eine Momentaufnahme. Warnungen stehen im Dashboard und sind bei aktivierten Push-Erinnerungen Teil der Tagesmeldung. Für den Cronjob CRON_SECRET setzen.

Die lokale Arbeitshilfe braucht keinen API-Schlüssel. Für KI-Texte OPENAI_API_KEY als Vercel-Secret setzen und neu deployen. Optional OPENAI_MODEL konfigurieren. Nur der bestätigte Bearbeitungstext wird an die OpenAI Responses API übertragen. Personenbezogene Angaben vorab entfernen, Datenschutz und API-Kosten prüfen.

## Finanzen

Der Finanzbereich ist auf inländische B2B-Leistungen mit 19 % Umsatzsteuer, deutscher IBAN und EUR ausgelegt. Bei Bestandskunden zuerst unter Stammdaten die bereits extern abgerechneten Zeiträume ausschließen. Einmalige Leistungen und volle abgelaufene Vertragsmonate sind eigene Abrechnungsvorschläge. Preis, Leistungszeitraum, Abnahme, Kundendaten, Rechnungsnummernkreis und Zahlungsziel vor dem Festschreiben prüfen. Die Kontodaten der letzten Rechnung dienen als Vorschlag. Bei Stundenleistungen den tatsächlichen Betrag vorab abgleichen.

Das separate Finanzbuch bleibt beim Wiederherstellen der CRM-Sicherung erhalten. Rechnungen sind nach Freigabe festgeschrieben. Belege exportieren und separat archivieren. Der CSV-Export ist eine Arbeitshilfe. Storno, Korrekturen und Sonderfälle mit der Steuerberatung außerhalb der App bearbeiten. E-Rechnungen einschließlich benötigter Käuferreferenz und empfangsspezifischer Vorgaben vor dem Versand prüfen. Keine automatische Bankanbindung oder Übermittlung.

Die Browsertests in test/business.py und test/agreement.py nur auf einer jeweils leeren lokalen Testdatenbank ausführen. Die Tests erzeugen verbindliche Testbuchungen bzw. Testverträge.
