# Installation und Betrieb

Die App ist ein Empfehlungsplaner. Sie schreibt keine Ladefenster in den Wechselrichter und schaltet keine Verbraucher.

## Installation

1. Den Ordner der App mit `config.yaml`, `Dockerfile`, `src/`, `examples/` und `package.json` nach `local_apps/ha_energy_planner` auf dem HA-System kopieren. Bei älteren Freigaben heißt der Ordner `addons`.
2. Im App-Store nach Updates suchen bzw. die lokalen Apps neu laden. **PV- und Ladeplaner** installieren.
3. Starten, **Beim Booten starten** aktivieren und **In der Seitenleiste anzeigen** einschalten.
4. Die Weboberfläche öffnen und die private Datei `ha-options.json` importieren. Diese enthält `planner_json` (persönliche Konfiguration), `solcast_api_key` und `solcast_resource_id`. Keine Datei mit Zugangsdaten auf GitHub hochladen.
5. Beim ersten Start nach 20 Uhr wird der heutige Lauf nachgeholt. Sonst **Jetzt berechnen und benachrichtigen** verwenden. Der Knopf löst auch Handy und Alexa aus.

Die App verwendet den vom Supervisor bereitgestellten internen HA-Zugang. Ein zusätzlicher langlebiger HA-Token muss nicht hinterlegt werden. Es werden keine öffentlichen Ports geöffnet; die Ansicht läuft über HA Ingress.

Alternativ kann dieses Repository als App-Repository hinzugefügt werden. Entscheidend ist die dort veröffentlichte Version; lokale Entwicklungsstände sind nicht automatisch gepusht.

## Was täglich passiert

- Ab 20:00 Europe/Vienna: aktuelle HA-Zustände, Preisreihe bis Ende des Folgetags, gültiger SUNNY-Monatspreis und Aktualisierungsstatus aus HA und Solcast-Prognose lesen.
- Vier Szenarien berechnen: Zoe ja/nein, zwei zusätzliche Waschladungen ja/nein.
- Eingaben, Parameter, Versionsnummer, alle Viertelstunden und die Vergleichsrechnung ohne Zwangsladung dauerhaft speichern.
- Erst nach erfolgreicher Archivierung den neuen Bericht als aktuell markieren.
- `notify.mobile_app_toms_iphone` mit Link zur App aufrufen; über `notify.send_message` eine kurze Durchsage an die sechs konfigurierten Echo-Entitäten senden.
- Bei einem Fehler eine Fehlermeldung senden; ein alter Bericht wird nicht als neuer Plan ausgegeben. Sind nur einzelne Szenarien nicht berechenbar, wird ausdrücklich ein eingeschränkter Bericht veröffentlicht.

Der Zeitplan läuft im Dienst und benötigt keine zusätzliche HA-Automation. Ein Neustart am selben Abend holt einen noch nicht versuchten Lauf nach. Ein bereits versuchter Lauf wird nicht automatisch wiederholt; so werden doppelte Ansagen vermieden. Bei Fehlern kann bewusst manuell neu gerechnet werden. Ein Absturz genau während einer Benachrichtigung kann deren Ausgang unklar lassen; deshalb werden Meldungen nicht blind erneut gesendet.

## Archiv und Validierung

Die Daten liegen im privaten, persistenten App-Verzeichnis `/data` und werden bei App-Updates beibehalten. Sie gehören in die HA-App-Sicherung. Die Deinstallation der App kann ihre Daten entfernen: vorher sichern. Es gibt keine automatische Löschung des Archivs.

Jeder abgeschlossene Lauf besitzt eigene unveränderliche Eingaben und Planberichte unter `runs/`. Spätere Bestätigungen und Prüfstände werden separat mit Historie ergänzt:

- `input.json`: originale Solcast-/aWATTar-Antworten, Abrufzeitpunkte, SOC, Ansteckzustand, Einspeisetarif und optional Forecast.Solar-Zustand.
- `config.json`: sämtliche tatsächlich verwendeten Modellparameter und Stundenprofile, ohne Zugangsschlüssel.
- `manifest.json`: Format-/Programmversion, Planungshorizont und Szenariofehler. Die Datei wird als Abschlussmarkierung zuletzt geschrieben.
- `plan.json`: alle vier Szenarien samt Ladefenstern, Energiefluss, SOC und Vergleich ohne Zwangsladung im Viertelstundenraster; bei der Preisrisiko-Strategie zusätzlich geprüfte Kandidaten und Ergebnisse je PV-Fall.
- `forecast.csv`, `report.html`, `report.md`: exportierbare Viertelstundenrechnung und Berichte.
- Nach Horizontende: `validation.html`, `validation.json`, `validation.csv` mit Prognose-Ist-Vergleich; frühere Prüfstände unter `validation-history/`.
- `decisions/`: unveränderliche Ereignisse für Planbestätigung und manuell gemeldete Umsetzung; `decisions.json` stellt die Historie zum Abruf bereit.

Zusätzlich unter `actual/`:

- Jede Minute eine JSONL-Zeile mit relevanten aktuellen HA-Zuständen, Zeitstempeln, Einheiten, Zoe-Ladestatus und Standort. Das sind Stichproben, keine sekundengenaue Leistungsmessung.
- Stündlich werden fünfminütige Recorder-Statistiken für Hauslast, PV, Netz, Batterie, SOC und Energiezähler nachgesichert. Bei Neustarts werden bis zu sieben Tage nachgeholt; die HA-Aufbewahrung kann kürzer sein. Fehlende Zeilen werden nicht erfunden.
- Der detaillierte Zoe-Ladestatus-/SOC-/Steckerverlauf des Vortags wird vor der Löschung in HA archiviert.

Die automatische Prüfung beginnt frühestens zwei Stunden nach Ende des Planungshorizonts, also für den Folgetagsplan typischerweise am übernächsten Morgen. Sie läuft mit der stündlichen Ist-Sicherung. Für jede Viertelstunde sind alle drei fünfminütigen Mittelwerte nötig. Fehler sind **Ist minus Prognose**. Summen und mittlere absolute Abweichung werden ausschließlich auf gemeinsam vollständig belegten Intervallen verglichen. Fehlende Werte bleiben `null`. Unvollständige Prüfungen werden bis sieben Tage nach Horizontende erneut versucht und danach mit den vorhandenen Lücken abgeschlossen.

Der Prüfbericht vergleicht alle Szenarien und enthält die für den konkreten Lauf protokollierte Planbestätigung sowie die separat gemeldete manuelle Umsetzung. Ohne solche Angaben bleibt die Zuordnung unbekannt. Eine Umsetzungsmeldung ist eine Nutzerangabe, kein am Gerät gemessener Ausführungsnachweis. Deshalb ist der Prüfbericht kein Nachweis einer erzielten Kostenersparnis. Gemessene Stromkosten nutzen die beim Plan archivierten Preise; Grundgebühren und Batterieverschleiß gehören nicht zum gemessenen Stromsaldo. Der Energie-Bilanzrest kann DC/AC-Verluste und zeitversetzte Messungen enthalten. SOC-Ist ist ein Intervallmittelwert, Modell-SOC der Endwert.

## Verbrauchsprofile

Montags ab 02:00 werden die Profile aus den letzten 42 Tagen nachgezogen; jüngere Werte erhalten mehr Gewicht (Halbwertszeit 14 Tage). Pro Tagesgruppe und Stunde sind mindestens drei geeignete Messstunden nötig, sonst bleibt der bisherige Wert erhalten. Ein Update wird mit Eingangsanzahlen und Warnungen unter `profiles/` archiviert. Jeder Plan speichert sein verwendetes Profil erneut vollständig.

Geeignet sind nur vollständige Messstunden mit explizit ausgeschaltetem Zoe-Ladestatus und frischer Fahrzeugaktivität. Die gepufferten Legionellenzeiten werden ausgeschlossen. Bei fehlender Historie findet keine stillschweigende Freigabe statt. Normale Wäsche bleibt Teil des Grundprofils; zwei zusätzliche Waschladungen werden weiterhin ausdrücklich als Mehrverbrauch modelliert. Wochenend-/Saisoneffekte werden mit zunehmendem Archiv besser belegt; Abwesenheiten und ungemessene Sonderverbraucher sind keine automatisch erkennbaren Ursachen.

## Konfiguration und Grenzen

Die sechs Alexa-Entitäten und der Handy-Dienst lassen sich in den App-Optionen ändern. Nach Änderungen die App neu starten. Der Berichtslink wird aus der eigenen App-ID abgeleitet und kann mit `report_url` überschrieben werden.

Forecast.Solar wird über die vorhandene HA-Aktion forecast_solar.get_forecast aus dem HA-Cache gelesen, sobald forecastSolar.configEntry und forecastSolar.dailyEntity (der kWh-Sensor für morgen) zugeordnet sind. Die gesamte native Zeitreihe und der Tageswert werden archiviert. Es wird keine zusätzliche Forecast.Solar-API-Abfrage ausgelöst. Der Bericht vergleicht den vollständigen Folgetag mit Solcast P10/P50/P90; die Ladeplanung kann mit `pvStrategy: "price_risk"` P10/P50/P90 wirtschaftlich abwägen; P50 bleibt die zentrale Referenz. Nach Tagesende wird der Quellenvergleich gegen den gemessenen PV-Ertrag geprüft. Ohne vollständige Tagesmessung bleibt die Tagesabweichung unbekannt. Der alte einzelne Entitäts-Snapshot über entities.forecastSolar bleibt als Alternative unterstützt. Ohne Quelle bleibt im Bericht eine Warnung. Solcast nutzt unverändert die einzelne vereinfachte Modellanlage.

Lade-/Entladewirkungsgrade, Batteriegrenzen und Waschenergie sind teilweise noch Annahmen. Die Fenstersuche ist heuristisch. Eine Prognoseprüfung verbessert diese Grundlagen; eine automatische Gerätesteuerung ist ausdrücklich nicht Teil dieser Version.

Details zu den vorläufigen Parametern: [Kalibrierung](docs/calibration.md).

## Neu in 0.3.0: Wiederholung und Bestätigung

Nach einer fehlgeschlagenen Planung kann jederzeit mit oder ohne Handy-/Alexa-Meldung neu gerechnet werden. Der Link zum aktuellen gültigen Plan wird aus den abgeschlossenen Archivläufen ermittelt. Der Berichtskopf zeigt Lauf, Zeitraum und Bestätigungsstatus.

Über **Variante bestätigen / Umsetzung** wird die geplante Variante ausdrücklich gespeichert. Die tatsächlich manuell am Wechselrichter gesetzten Fenster und Ziel-SOC-Werte werden danach separat protokolliert. Änderungen bleiben als zusätzliche Ereignisse erhalten und gelten nur für den konkreten Lauf; sie werden nicht auf neu gerechnete Pläne übertragen. Es findet keine Gerätesteuerung statt. Details und Sicherungskonzept: [Korrekturen und Auswahlhistorie](docs/0.3.0-fixes.md).

## Korrektur 0.3.1: Zwei Gerätefenster insgesamt

Der Plan darf höchstens zwei unterschiedliche Batterie-Zeit-/SOC-Fenster über den gesamten Planungshorizont enthalten, auch wenn dieser zwei Kalendertage berührt. Bis 0.3.0 war die Begrenzung fälschlich je Kalendertag umgesetzt. Die Suche und die manuelle Umsetzungserfassung verwenden jetzt dieselbe globale Grenze. Frühere Archivberichte bleiben unverändert; enthält ein alter Bericht mehr als zwei Fenster, warnt die Ansicht davor und verlangt vor einer neuen Planbestätigung eine Neuberechnung.

## Wirtschaftliche PV-Unsicherheit und erreichbarer SOC

Mit `pvStrategy: "price_risk"` werden für jede der vier Verbrauchsvarianten die bestehenden heuristischen Ladepläne für Solcast P10, P50 und P90 mit allen Kombinationen der zulässigen Zielwerte im 10-Prozentpunkte-Raster (einschließlich konfiguriertem Maximum), Weglassen einzelner Fenster sowie keine Zwangsladung verglichen. Jeder Kandidat wird bei allen drei PV-Verläufen mit denselben Verbrauchern und den aktuellen Bezugs- und Einspeisepreisen simuliert. Gewählt wird die kleinste maximale Kostenabweichung zum jeweils besten geprüften Kandidaten (Minimax-Regret). Das ist keine gewichtete Erwartungswertrechnung: Die Quantile sind keine drei Ereignisse mit bekannten Eintrittswahrscheinlichkeiten. Fehlende Quantile brechen diese Strategie ab. Ohne Einstellung bzw. mit `"p50"` bleibt die bisherige P50-Suche aktiv.

P50 dient weiterhin als zentrale Referenz. Ein vorsorglicher Vorschlag kann bei P50 gegenüber keiner Zwangsladung mehr kosten; Bericht und Archiv weisen das aus. Kandidaten, PV-Erträge, Import, Export, Kosten und End-SOC je PV-Fall werden archiviert. Die Suche variiert Zielwerte an den Zeitgrenzen der drei ursprünglichen PV-Vorschläge, sucht also noch nicht global über alle Zeit-/Zielkombinationen. Sie bewertet Restenergie nach Horizontende nicht. Das begrenzt die wirtschaftliche Aussagekraft; Forecast.Solar bleibt eine getrennte Vergleichsquelle.

Die Fenstertabelle trennt den eingestellten Zielwert vom erwarteten SOC am Ende (P50). Bei einem niedrigen Ziel kann der SOC höher bleiben, während das Netz die Verbraucher versorgt. Ein hohes Ziel kann bei kurzem Fenster unerreicht bleiben. Die vorhandene Leistungsgrenze von 10 kW AC und angenommene Ladeeffizienz von 95 % erlauben bei 16 kWh höchstens 59,375 Prozentpunkte je Stunde. Das ist eine vorläufige Modellgrenze, keine neu gemessene Hardwarekalibrierung. Der beobachtete Zeitraum 22:30–00:00 umfasst 90 Minuten.

## Temporäre Dauerverbraucher (0.5.0)

`temporaryLoads` enthält Einträge mit `name`, `powerKw`, `start` und `end`. Zeitstempel brauchen eine Zeitzone. `end: null` bedeutet Betrieb bis zur ausdrücklich erfassten Beendigung. Beispielschema: `{"name":"Zusatzgerät","powerKw":0.8,"start":"2026-01-01T11:00:00+01:00","end":null}`. Die Werte sind konfigurierbar in der privaten Planerkonfiguration (`planner_json`). Nach einer Änderung die App neu starten.

Die Zusatzenergie wird minutengenau auf die Viertelstunden verteilt und separat in JSON, CSV und Berichten ausgewiesen. Zum Beenden das tatsächliche Ende setzen und den Eintrag behalten, nicht löschen: Jede auch nur teilweise betroffene historische Stunde wird vom Profil-Lernen ausgeschlossen, auch nach dem Abbau. So wird eine unsichere Schätzung weder vom Messwert abgezogen noch dauerhaft in die Grundlast übernommen. Bei zu wenigen geeigneten Stunden bleibt das frühere Profil erhalten. Diese Regel gilt für automatische und CLI-Profilberechnungen; Profilarchive speichern die Ausschlusskonfiguration und Anzahl ausgeschlossener geeigneter Stunden.

Bei nachträglich erfassten Lasten ein bereits belastetes gelerntes Profil zuerst durch einen unbelasteten Stand ersetzen bzw. aus unbelasteten Daten neu erstellen. Der Ausschluss bereinigt keine bereits kontaminierten Rückfallwerte automatisch. Aktive Zusatzlasten enden nicht nach einer geratenen Dauer.

Sungrow-Zielerreichung: [PV-Ladesperre und Fensterreserve](docs/sungrow-forced-charge.md).

Für Live-Läufe sind die HA-Helfer input_number.awattar_market_multiplier und input_number.awattar_fixed_surcharge (ct/kWh brutto) erforderlich. Der Planer liest beide zu Laufbeginn und archiviert die verwendeten Werte in input.json und config.json. Historische Offline-Läufe verwenden ihre archivierten Tarifwerte.

### SUNNY-Einspeisevergütung

Live-Läufe lesen sensor.awattar_sunny_feed_in_price (EUR/kWh) und binary_sensor.awattar_sunny_update_problem. Ein gültiger Monatswert bleibt bei Abrufproblemen mit Warnung nutzbar. Fehlt der gültige SUNNY-Preis, verwendet die App den letzten bestätigten Sensorwert aus dem laufenden Abruf oder dem letzten erfolgreichen Plan. Bericht, iPhone und Alexa kennzeichnen die Schätzung. Der ursprüngliche Monat und Abrufzeitpunkt bleiben erhalten. Ohne bestätigten Wert stoppt die Berechnung. Der Horizont endet exklusiv. input.json, config.json und plan.json archivieren Quelle, Wert, Monat, erfolgreichen Abruf und Monitorstatus. Historische Archive behalten ihre damalige Quelle und ihren Preis.
