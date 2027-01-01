## 0.5.6

- Alle zulässigen Einzelfenster im 15-Minuten-Raster mit den konfigurierten Zielstufen über drei PV-Fälle vergleichen. Zwei Fenster bleiben eine heuristische Suche. Bei höchstens 0,5 Cent zusätzlicher maximaler Kostenabweichung hat der einfachere Plan Vorrang.
- Direkt angrenzende identische Ziele am selben Tag ausschließen. Mittag ist keine Grenze. Unterschiedliche Zielstufen und die Trennung am Tageswechsel bleiben möglich.
- Ab erreichtem Ziel bei freiem Speicher werden bereits innerhalb der Zeitreserve Fenster mit mindestens 100 W prognostiziertem PV-Überschuss ausgeschlossen. Der Viertelstundenwert bildet keine Live-Schaltverzögerung ab.
- HTML zeigt Ladung, Netzbezug einschließlich Verbraucher, Einspeisung und Startpreis pro Fenster. Reine Entladesperren sind gekennzeichnet.
- Die bisherige Mindestverbesserung von 0,5 Cent gilt bei der Vorplanung pro zusätzlichem Fenster erst nach dem Vergleich aller Startzeiten.

## 0.5.5

Fehlt der gültige SUNNY-Preis, verwendet die App den letzten bestätigten Sensorwert aus dem laufenden Abruf oder dem letzten erfolgreichen Plan. Bericht, iPhone und Alexa kennzeichnen die Schätzung. Der ursprüngliche Monat und Abrufzeitpunkt bleiben erhalten. Ohne bestätigten Wert stoppt die Berechnung.

# 0.5.4

- Monatliche SUNNY-Einspeisevergütung und Monitorstatus aus HA lesen und archivieren.
- Wirtschaftliche Planung bei fehlender Monatsabdeckung abbrechen. Bestätigten Monatswert bei Warnstatus weiterverwenden.

# 0.5.3

- Zoe-Varianten verwenden die Frische der SoC-Entität. Die Stecker-Vorwahl prüft weiterhin die Renault-Aktivitätszeit.

# 0.5.2

- Bezugstarif bei jedem Live-Lauf aus zwei HA-Helfern lesen, validieren und archivieren.
- Historische Offline-Eingaben behalten ihre archivierten Tarife.

# 0.5.1

- Herstellerbestätigte Lade- und Entladesperre nach Zielerreichung modelliert.
- Lange PV-Haltefenster nach einer konservativen Ladezeitreserve ausgeschlossen, Nachtfenster erhalten.
- PV-Exportsignal im minütlichen Archiv; keine automatische Steuerung.

# 0.5.0

- Zeitlich begrenzte Zusatzlasten separat planen und archivieren.
- Betroffene Stunden bei automatischer und manueller Profilpflege ausschließen, auch nach erfasstem Ende.
- Keine dauerhafte Übernahme geschätzter Sonderlasten in das Hausprofil.

# 0.4.1

- Preisrisiko-Suche prüft auch mittlere Ziel-SOC-Kombinationen und das Weglassen einzelner Fenster, statt nur drei fertige PV-Vorschläge und keine Zwangsladung zu vergleichen.
- Regressionstest für einen wirtschaftlich besseren Kompromiss zwischen Vorladung und späterem Netzbezug. Globale Zwei-Fenster-Grenze und Energieflussmodell bleiben unverändert.
- Bericht nennt Kandidatenanzahl und erklärt, dass die wirtschaftliche Risikoabwägung Netzbezug bei P50 bewusst zulassen kann.

# 0.4.0

- Preisrisiko-Abwägung über Solcast P10/P50/P90 einschließlich Bezugspreisen, Einspeisevergütung und Ladeverlusten; keine pauschale pessimistische PV-Annahme.
- Vergleich der drei bisherigen heuristischen Vorschläge und keiner Zwangsladung: kleinste maximale vermeidbare Kostenabweichung unter diesen Kandidaten. Keine Wahrscheinlichkeiten oder globale Optimalität unterstellt.
- Vier Verbrauchsvarianten und höchstens zwei Gerätefenster bleiben erhalten. P50 bleibt Referenz für zentrale Salden und Diagramme; Mehrkosten zur Absicherung werden ausdrücklich benannt.
- Je Fenster Ziel-SOC und Modell-SOC am Ende getrennt, auch bei höherem vorhandenen SOC oder wegen Leistungsgrenzen unerreichtem Ziel. Keine Änderung der physikalischen Ladegrenzen.
- Alle PV-Fälle und geprüften Kandidaten werden im Planarchiv gespeichert.

# 0.3.1

- Fehler behoben: höchstens zwei Batterie-Zeit-/SOC-Fenster insgesamt pro Planlauf statt je Kalendertag.
- Gleiche globale Grenze bei manuellen Umsetzungsmeldungen; alte unzulässige Vorschläge sind nicht neu bestätigbar.
- Unveränderte Archivberichte mit unzulässigen Varianten erhalten einen Warnhinweis.
- Regressionstest für drei über Mitternacht verteilte Fenster.

# 0.3.0

- Frischeprüfung des Hausbatterie-SOC über den live gelesenen HA-Meldezeitpunkt. Unveränderte 0 % bleiben gültig; ungültige, alte und echte Zukunftswerte werden getrennt erkannt.
- Aktueller Bericht wird über `/latest` aus abgeschlossenen Archivläufen ermittelt. Jeder Bericht zeigt Lauf-ID, Planungshorizont, Ablaufstatus und Bestätigungsstatus, ohne seine Archivdatei zu verändern.
- Manueller Wiederholungsversuch mit und ohne Benachrichtigung, unabhängig vom täglichen Einmallauf.
- Vier stabile Szenario-IDs mit ausdrücklicher, dauerhafter Planbestätigung pro Lauf.
- Manuell eingestellte Batteriefenster werden getrennt als Nutzerangabe mit Bezug zur damaligen Planbestätigung gespeichert; keine Gerätesteuerung.
- Änderungen an Bestätigungen und Validierungsständen bleiben als unveränderliche Historie erhalten.

# 0.2.1

- Vollständige vorhandene Forecast.Solar-Zeitreihe über die HA-Aktion lesen und getrennt archivieren.
- Tagesvergleich mit Solcast P10/P50/P90 im Bericht und später gegen gemessenen Ertrag.
- Fehlende Quellen bleiben ausdrücklich fehlend; die Ladeplanung verwendet weiterhin Solcast P50.

# 0.2.0

- Installierbare HA-App für Raspberry Pi 5 (aarch64) und amd64.
- Tägliche Berechnung um 20:00 Europe/Vienna mit Neustart-Nachholung am selben Abend.
- Geschützte Berichtsansicht über HA Ingress, iPhone-Benachrichtigung und Alexa-Durchsage.
- Dauerhaftes Prognosearchiv, minütliche Zustände, fünfminütige Recorder-Statistiken und Zoe-Verlauf.
- Nachträglicher Prognose-Ist-Vergleich mit expliziter Abdeckung und CSV-Export.
- Empfehlungsbetrieb: keine automatischen Verbraucher- oder Wechselrichterbefehle.
