# Bakelabel — etikettenmaker voor de ambachtelijke bakkerij

Een tool die bakkerij-etiketten maakt die voldoen aan de Nederlandse/Europese
wetgeving (Verordening (EU) 1169/2011), en ze rechtstreeks print op een
**Brother-labelprinter** via de universele driver.

- **Next.js frontend** — eenvoudige editor voor niet-technisch personeel
  (productformulier, allergenen, sjablonen, Google Fonts).
- **C-kern** — wettelijke validatie, layout, rendering (TrueType), barcodes
  (EAN-13/Code128/QR), Brother raster/PCL en print-backends. Compileert naar
  een **native CLI** én naar **WebAssembly**.

## Snel starten

Alles loopt via npm-scripts vanuit de projectroot (`bakitools/`):

```bash
npm run setup             # eenmalig: dependencies + build (beide apps)
npm run start:labelgen    # C-kern bouwen indien nodig, daarna de webapp
# open http://localhost:6601
```

Alleen de C-kern bouwen kan met `npm run build:native`; dat werkt op Windows,
Linux en macOS en slaat het bouwen over als de binary al actueel is.

## Linux-desktopapp (Electron)

Bouw op een Linux-machine met Node.js 18+, `python3`, `build-essential` en
`cups-client`:

```bash
npm install
npm run build:labelgen:linux
```

De desktopbuild gebruikt bewust geen ASAR-archief: de Next-server en de
native printerdriver moeten als gewone bestanden beschikbaar blijven. Dit
vermijdt ook archive-read-fouten tijdens het maken van een `.deb` of AppImage.

De build controleert dat Electron Builder 24.13.3 actief is. Krijg je alsnog
een fout met `require(@noble/hashes...)`, dan gebruikt de machine nog een oude
`node_modules`-map of een globale Electron Builder. Voer vanuit de root uit:

```bash
rm -rf node_modules labelgen/web/node_modules
npm ci
npm run build:labelgen:linux
```

De pakketten komen in `labelgen/web/dist/`: een Debian 12-pakket (`.deb`) en
een portable AppImage. De app start de Labelgen-server zelf; er is geen losse
Node-server nodig. Bewerkbare gegevens (catalogus, logo's en toegevoegde
lettertypen) staan in de gebruikersdata-map, niet in de installatie.

Meestal start je Bakelabel niet los, maar vanaf het overzicht van BAKESYS.

De poort staat standaard op **6601** (het bereik 6600–6700 is voor de
bakitools-tools) en is te overschrijven met `BAKELABEL_PORT`.

## CLI

```
bakelabel validate <product.json>                # wettelijke check (stdin: -)
bakelabel render   <product.json> --template 29x90-single --out label.png
bakelabel print    <product.json> --template 29x90-single --printer "Brother QL-700"
bakelabel printers                               # lijst printqueues
bakelabel templates [--templatedir D]
bakelabel fonts list [--fontdir D]
```

Opties: `--model QL-700|QL-800|QL-810W|...`, `--length-mm N` (rol-lengte),
`--count N` (1 t/m 100 etiketten),
`--font <familienaam>` (overschrijf lettertype), `--fontdir D`,
`--templatedir D`, `--force`, `--dry-run`, `--no-cut`, `--raw f.bin`.

```bash
# voorbeeld (vanuit labelgen/)
./build/bakelabel render examples/meergranenbol.json --template 29x90-single --out label.png
```

`--templatedir` en `--fontdir` zijn optioneel: de CLI zoekt `templates/` en
`fonts/` naast zijn eigen executable, dus hij werkt vanuit elke werkmap.

## Printen

De CLI stuurt **raw rasterbytes** naar een printqueue — de Brother
universal driver / P-touch driver is gewoon een queue:

- **Windows**: spooler (`OpenPrinter`/`WritePrinter`, datatype RAW).
- **Linux**: `lp -d <printer> -o raw`.

Op Debian/Ubuntu zijn naast de printerdriver ook de CUPS-clientprogramma's
nodig (`lp` en `lpstat`, pakket `cups-client`). Controleer de zichtbare queues
met `lpstat -p`; de naam in die uitvoer is de printernaam die Bakelabel gebruikt.

Ondersteunde QL-modellen (via de raster-commandoset): QL-500 … QL-820NWB,
QL-1050 … QL-1115NWB, PT-P750W/P900W. TJ-serie via een PCL-backend (basis).
Zie `core/src/device.c` voor de model/labeltabellen (geport uit brother_ql).

Als de universele driver geen raw raster doorlaat: installeer een *raw*
printqueue of gebruik direct USB (libusb) als fallback — zie roadmap.

## Wettelijke basis (in het kort)

`core/src/label.c` bevat de volledige regelset. Fouten blokkeren printen
(zonder `--force`); waarschuwingen zijn optioneel/tips. Zie
[`docs/dutch-label-law.md`](docs/dutch-label-law.md) voor de gedetailleerde
checklist.

- Verplicht: productnaam, ingrediëntenlijst (afnemend gewicht), allergenen
  vetgedrukt+onderstreept, nettohoeveelheid, THT/TGT-datum, bewaarvoorschrift,
  naam + adres van de producent/verkoper.
- Waarschuwing: prijs per stuk + per kg (Besluit prijsaanduiding), lotnummer
  (Verordening 178/2002), herkomstland, voedingswaarden (vrijgesteld voor
  ambachtelijke bakkers, bijlage V).

## Vast labeltype en sjablonen

De webapp gebruikt uitsluitend het voorgestanste **Brother DK-11201-label van
29 × 90 mm**. Meerdere JSON-sjablonen zijn mogelijk, maar alleen sjablonen met
`"media": { "size": "29x90" }` worden in de app getoond of geprint.

## Sjabloonformaat

JSON in `templates/`. Coördinaten in **mm**, lettertypegroottes in **pt**
(gerenderd op 300 dpi):

```json
{
  "id": "29x90-single",
  "media": { "size": "29x90" },
  "model": "QL-700",
  "elements": [
    { "type": "text", "field": "product.name", "x": 0.5, "y": 1, "w": 24.9, "h": 10,
      "font": "Lato", "size": 12, "bold": true, "align": "center", "shrink": true },
    { "type": "text", "field": "ingredients.formatted", "x": 0.5, "y": 15.8, "w": 24.9, "h": 22,
      "font": "Lato", "size": 5.2, "shrink": true },
    { "type": "price", "field": "price.eur", "x": 0.5, "y": 48.8, "w": 24.9, "h": 8,
      "font": "Lato", "size": 15, "bold": true, "align": "center" },
    { "type": "barcode", "format": "ean13", "field": "barcode.raw", "x": 0.5, "y": 64, "w": 24.9, "h": 8 }
  ]
}
```

Types: `text`, `price`, `barcode` (ean13/code128/qr), `qr`, `hline`, `nutrition`.
Velden: `product.name`, `ingredients.formatted` (rijke tekst met
allergeenaccenten), `allergens.present`, `allergens.may_contain`,
`price.eur/per_kg/stuk`, `weight.net`, `dates.best_before(_short)`,
`operator.full/line`, `origin`, `lot`, `storage.label`, `barcode.raw`.

## Projectstructuur

```
core/                 C-kern (WASM + native CLI)
  include/ src/ third_party/   (stb_truetype, stb_image_write, qrcodegen)
templates/            layout-sjablonen (JSON)
fonts/                lettertypen (bundled: Lato, OFL)
examples/             voorbeeld-producten
web/                  Next.js-app (editor + API-routes)
scripts/              build-wasm.sh (de C-kern bouwt ../scripts/build-native.mjs)
build/                uitvoer (bakelabel.exe)
```

## Opslag — gedeeld met BAKESYS

Opgeslagen etiketten staan in de gedeelde SQLite-database `../data/bakesys.db`
(tabellen `products` + `label_specs`), niet meer in `data/catalog.json`. BAKESYS
en Bakelabel gebruiken hetzelfde bestand: een etiket dat je hier opslaat, is daar
meteen een product en andersom. WAL staat aan, zodat beide apps tegelijk kunnen
lezen en schrijven.

Een bestaande `data/catalog.json` wordt bij de eerste start van BAKESYS
geïmporteerd en daarna hernoemd naar `catalog.json.imported`.

Draait Bakelabel los, zonder BAKESYS ernaast, dan valt het terug op het oude
JSON-bestand — de tool blijft dus zelfstandig bruikbaar.

| Variabele | Betekenis | Standaard |
| --- | --- | --- |
| `BAKESYS_DB` | Pad naar de gedeelde database | `../data/bakesys.db` |
| `BAKELABEL_DATA` | Map voor de JSON-fallback | `../data` |

`/?load=<id>` opent een etiket direct — zo linkt BAKESYS vanaf de
productenpagina hierheen.

## WASM-bouw

Dezelfde C-kern compileert naar WebAssembly (in-browser preview):

```bash
./scripts/build-wasm.sh        # vereist emscripten (emcc)
# → web/public/bakelabel.js + .wasm
```

`core/src/wasm.c` exporteert `label_validate`, `label_render`,
`label_font_load`, `label_font_clear`. De webapp gebruikt momenteel de
server-route (`/api/render`) met de native CLI — de WASM-build is de fallback
voor offline/in-browser renderen.

## Roadmap / bekende beperkingen

- **Geen van de meegeleverde sjablonen toont voedingswaarden.** Ambachtelijke
  bakkers zijn vrijgesteld (bijlage V), dus dat is een verdedigbare standaard —
  maar wie de waarden wél moet vermelden, heeft een sjabloon met een
  `nutrition`-element nodig. De renderer ondersteunt dat (kJ én kcal, art. 32);
  er is alleen nog geen sjabloon dat het gebruikt.
- Real-printertest nodig (QL-700/820 en een PCL/TJ-model).
- Directe USB-transport (libusb) als fallback wanneer de universele driver
  geen raw raster doorlaat.
- Twee-kleuren (rood/zwart, QL-8xx op DK-22251) nog niet aangesloten.
- 600 dpi-modus nog niet.
- PCL/TJ-backend is basaal (ongetest op hardware).

## Licenties

- Kern: eigen code (zie repo-licentie), stb (public domain / MIT),
  qrcodegen (MIT), Lato + Google Fonts (SIL Open Font License).
- Raster-protocol tabellen overgenomen van het MIT-gelicentieerde
  [`pklaus/brother_ql`](https://github.com/pklaus/brother_ql).
