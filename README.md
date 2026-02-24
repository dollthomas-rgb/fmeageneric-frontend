# fmeageneric-frontend

Generisches FMEA-Frontend – Workspace-Template-Bibliothek für Failure Mode and Effects Analysis (FMEA).

## Workspace Templates

Vordefinierte Arbeitsbereichsvorlagen für verschiedene FMEA-Typen. Alle Templates befinden sich in `src/templates/`.

| ID | Name | Standard | Spalten |
|----|------|----------|---------|
| `process-fmea-aiag-vda` | Prozess-FMEA (AIAG-VDA) | AIAG-VDA 2019 | 19 |
| `design-fmea-aiag-vda`  | Design-FMEA (AIAG-VDA)  | AIAG-VDA 2019 | 19 |
| `software-fmea-iec60812` | Software-FMEA (IEC 60812) | IEC 60812:2018 | 20 |

### Struktur

```
src/
├── schemas/
│   └── workspace-template.schema.json   # JSON-Schema für Template-Validierung
└── templates/
    ├── index.json                        # Template-Verzeichnis
    ├── process-fmea.template.json        # Prozess-FMEA nach AIAG-VDA
    ├── design-fmea.template.json         # Design-FMEA nach AIAG-VDA
    └── software-fmea.template.json       # Software-FMEA nach IEC 60812
scripts/
└── check-workspace-templates.js         # Validierungsskript
```

### Template-Aufbau

Jedes Template enthält:
- **Metadaten**: Name, Typ, Version, Standard (z.B. AIAG-VDA, IEC 60812)
- **Bewertungsskalen**: Bedeutung (S), Auftreten (O), Entdeckung (D) – jeweils 1–10
- **Spalten-Definitionen**: Typ (`text`, `number`, `rating`, `computed`, `select`), Pflichtfelder, Standardwerte
- **Beispielzeilen**: Vorgefüllte Demozeilen zum Einstieg

### Templates prüfen

```bash
node scripts/check-workspace-templates.js
node scripts/check-workspace-templates.js --verbose
```

Das Skript prüft:
1. Datei- und JSON-Gültigkeit
2. Schema-Konformität (Pflichtfelder, Typen, Enum-Werte)
3. Bewertungsskalen vollständig (Werte 1–10)
4. Konsistenz zwischen Index und Template-Dateien
5. Gültige Spaltenreferenzen in berechneten Feldern und Beispielzeilen

## RPZ-Berechnung

Der Risiko-Prioritäts-Zahlenwert (RPZ) wird automatisch berechnet:

```
RPZ = Bedeutung (S) × Auftreten (O) × Entdeckung (D)
```

Spalten vom Typ `computed` mit `"computedFrom": ["severity", "occurrence", "detection"]` werden
im Frontend automatisch berechnet.

## Lizenz

Siehe [LICENSE](LICENSE).
