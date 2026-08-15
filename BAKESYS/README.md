# BAKESYS

Bakkerijbeheer voor de ambachtelijke bakkerij: voorraad, houdbaarheid en winstinzicht.
BAKESYS is het startpunt van de andere tools — het start ze en deelt één database met ze.

## Starten

Vanuit de projectroot (`bakitools/`):

```bash
npm run setup    # eenmalig: dependencies + build
npm start        # database bijwerken en BAKESYS starten
```

`npm start` maakt/werkt de database bij, migreert een eventuele oude
`labelgen/data/catalog.json`, maakt een dagelijkse back-up en start BAKESYS op
<http://localhost:6600>.

Labelgen start je vanaf het overzicht in BAKESYS, of los met
`npm run start:labelgen`.

Alles loopt via npm-scripts, zonder platformafhankelijke shellscripts.

## Wat het doet

| Pagina | Waarvoor |
| --- | --- |
| **Overzicht** | Kerncijfers, tools starten, partijen die aandacht vragen |
| **Producten** | Alle producten met inkoop, verkoop, marge en voorraad; link naar het etiket |
| **Voorraad** | Partijen inboeken, afschrijven, dervingsrapport |
| **Inkoop** | Inkoopprijs per product vastleggen, met historie en prijsverloop |
| **Winst** | Marge per product, sorteerbaar — dunne marges vallen meteen op |

## Architectuur

```
bakitools/
├── data/
│   ├── bakesys.db          <- SQLite: enige bron van waarheid
│   └── backups/            <- dagelijkse kopie (14 bewaard)
├── BAKESYS/                <- deze app (Next.js, poort 6600)
└── labelgen/               <- etikettentool (Next.js, poort 6601)
```

Beide apps openen dezelfde `bakesys.db`. Een etiket dat je in Labelgen opslaat, is in
BAKESYS meteen een product — en andersom. WAL staat aan zodat twee processen tegelijk
kunnen lezen en schrijven.

### Datamodel

| Tabel | Inhoud |
| --- | --- |
| `products` | De ruggengraat. `id` is gedeeld met Labelgen. |
| `label_specs` | Labelgens `ProductDoc` als JSON, plus sjabloon/model/font. |
| `purchase_prices` | Inkoopprijzen. **Append-only**: een wijziging is een nieuwe regel. |
| `stock_batches` | Voorraad per partij, met eigen THT/TGT-datum. |
| `stock_movements` | Grootboek van alle mutaties (`intake`/`sale`/`waste`/`adjustment`). |
| `suppliers` | Leveranciers (nog niet in de UI). |

Bedragen staan overal in hele centen (`INTEGER`), nooit in floats. Datums zijn ISO-strings.

Voorraadmutaties lopen altijd via `applyMovement()` in [lib/inventory.ts](lib/inventory.ts):
die schrijft de grootboekregel en werkt `qty_remaining` bij in één transactie, zodat de twee
niet uit elkaar kunnen lopen.

### Omgevingsvariabelen

| Variabele | Betekenis | Standaard |
| --- | --- | --- |
| `BAKESYS_DB` | Pad naar de database | `<bakitools>/data/bakesys.db` |
| `BAKESYS_ROOT` | Map met `BAKESYS/` en `labelgen/` | automatisch gevonden |
| `BAKESYS_PORT` | Poort van BAKESYS | `6600` |
| `BAKELABEL_PORT` | Poort van Labelgen | `6601` |

### Poorten

Alle tools draaien in het bereik **6600–6700**:

| Poort | Tool |
| --- | --- |
| 6600 | BAKESYS |
| 6601 | Labelgen |
| 6602+ | vrij voor volgende tools |

Elke tool heeft een vaste poort, zodat bladwijzers blijven werken. Nieuwe tools
krijgen de eerstvolgende vrije poort in `lib/tools.ts` (`PORT_RANGE`).

Het startscript geeft `BAKESYS_DB` door aan Labelgen, zodat beide dezelfde database gebruiken.

## Koppeling met Labelgen

- Labelgens `web/lib/catalog.ts` leest en schrijft nu `products` + `label_specs` in plaats van
  `catalog.json`. De functiesignaturen zijn ongewijzigd, dus de API-routes bleven intact.
- Draait Labelgen los, zonder BAKESYS ernaast, dan valt het terug op het oude JSON-bestand.
- "Etiket" op de productenpagina opent `http://localhost:6601/?load=<id>`, waarmee Labelgen
  dat etiket direct laadt.

## Migratie

De eerste start importeert `labelgen/data/catalog.json` en hernoemt het bestand daarna naar
`catalog.json.imported`, zodat het niet opnieuw geïmporteerd kan worden of uit de pas gaat
lopen met de database. Opnieuw draaien is veilig: bestaande `id`'s worden overgeslagen.

## Back-ups

Bij elke start wordt `data/bakesys.db` één keer per dag gekopieerd naar `data/backups/`
via `VACUUM INTO` (consistent, ook met WAL actief). De laatste 14 blijven staan.
Dit is de enige kopie van de bedrijfsgegevens — zet er ook een externe back-up op.

## Bekende beperkingen

- **Kostprijs is per product**, niet per recept. Ingrediënten in Labelgen hebben geen
  hoeveelheid, dus een receptuurcalculatie (en daarmee QUID-percentages, art. 22) kan nog niet.
- **Verkoop wordt nog niet geboekt.** `stock_movements` kent `sale`, maar er is geen kassa-koppeling;
  voorraad neemt af door afschrijven of handmatige correctie.
- **Geen authenticatie.** Beide apps zijn bedoeld voor localhost.
- **Labelgen rendert geen tekst op de PNG.** Bestaand probleem in de C-kern (glyphs komen niet
  door; streepjescode en lijnen wel), niet veroorzaakt door BAKESYS.
