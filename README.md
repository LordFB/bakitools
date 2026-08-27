# bakitools

Gereedschap voor de ambachtelijke bakkerij. Eén npm-workspace met drie apps die
dezelfde database delen.

| Tool | Poort | Wat het doet |
| --- | --- | --- |
| **BAKESYS** | 6600 | Voorraad, houdbaarheid, inkoopprijzen en winstinzicht. Startpunt voor de rest. |
| **Labelgen** | 6601 | Etiketten die voldoen aan EU 1169/2011, voor Brother QL-printers. |
| **Flyergen** | 6602 | Sandwichmenu's en allergenenlijsten als PDF. |

## Starten

```bash
npm run setup    # eenmalig: dependencies installeren en beide apps bouwen
npm start        # database bijwerken + BAKESYS op http://localhost:6600
```

Labelgen en Flyergen start je vanaf het overzicht in BAKESYS (of los met
`npm run start:labelgen` / `npm run start:flyergen`).

## Scripts

| Script | Wat het doet |
| --- | --- |
| `npm run setup` | `npm install` + alle apps bouwen |
| `npm start` | Database bijwerken en BAKESYS starten |
| `npm run start:labelgen` | C-kern bouwen indien nodig, daarna Labelgen starten |
| `npm run build` | Alle apps bouwen |
| `npm run build:native` | Alleen de C-kern van Labelgen (`labelgen/build/bakelabel`) |
| `npm run build:labelgen:linux` | Bouwt de Linux-desktopapp van Labelgen (`.deb` en AppImage) |
| `npm run bootstrap` | Database aanmaken/bijwerken, migreren en back-uppen |
| `node scripts/start-tool.mjs <id>` | Eén tool starten zonder npm/shell — dit gebruikt BAKESYS intern |
| `npm run cleanup:tools` | Achtergebleven Labelgen/Flyergen-processen op hun vaste poorten stoppen |
| `npm run dev` | BAKESYS in dev-modus |
| `npm run start:flyergen` | Flyergen bouwen indien nodig en starten |
| `npm run dev:labelgen` | Labelgen in dev-modus |
| `npm run dev:flyergen` | Flyergen in dev-modus |

Draai `npm run dev` en `npm run build` niet tegelijk: de build leegt `.next/`
onder de dev-server vandaan.

## Structuur

```
bakitools/
├── package.json            npm workspaces + alle scripts
├── scripts/
│   ├── build-native.mjs    bouwt de C-kern (Windows, Linux, macOS)
│   └── start-tool.mjs      start één tool zonder npm/shell (geen cmd-venster)
├── data/
│   ├── bakesys.db          SQLite: enige bron van waarheid
│   ├── backups/            dagelijkse kopie (14 bewaard)
│   └── logs/               uitvoer van tools die BAKESYS start
├── BAKESYS/                beheer-app (Next.js)
├── labelgen/               etikettentool (C-kern + Next.js)
└── flyergen/               flyers en allergenenlijsten (Next.js)
```

## Poorten

Alle tools draaien in het bereik **6600–6700**: 6600 voor BAKESYS, 6601 voor
Labelgen, 6602 voor Flyergen, 6603 en verder voor wat er nog bij komt. Te overschrijven
met `BAKESYS_PORT` en `BAKELABEL_PORT`.

## Vereisten

- Node.js 18+ (getest op 22)
- Een C-compiler voor de kern van Labelgen: `gcc` via MinGW-w64 op Windows,
  `build-essential` op Debian/Ubuntu, Xcode command line tools op macOS.

## Meer

- [BAKESYS/README.md](BAKESYS/README.md) — datamodel, koppeling, back-ups
- [labelgen/README.md](labelgen/README.md) — CLI, sjablonen, wettelijke basis
- [flyergen/README.md](flyergen/README.md) — PDF-layout, bronnen, API
