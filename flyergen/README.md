# Bakeflyer — flyers en allergenenlijsten voor de ambachtelijke bakkerij

Maakt **PDF's** van sandwichmenu's, prijslijsten en allergenenlijsten, met de
gegevens die al in BAKESYS staan.

- **Next.js frontend** — editor met secties, regels, prijzen en allergenen, en
  een live PDF-voorvertoning.
- **pdf-lib** — de PDF wordt in Node zelf gezet. Geen headless browser en geen
  native binary, dus flyergen bouwt en draait overal waar Node draait.

## Snel starten

Alles loopt via npm-scripts vanuit de projectroot (`bakitools/`):

```bash
npm run setup            # eenmalig: dependencies + build (alle apps)
npm run start:flyergen   # bouwen indien nodig, daarna de webapp
# open http://localhost:6602
```

Tijdens ontwikkelen: `npm run dev:flyergen`.

De eerste start doet een `next build` en duurt daardoor een paar minuten;
daarna is het een kwestie van seconden.

Vanuit BAKESYS loopt het starten niet via npm maar via
`scripts/start-tool.mjs`. Twee dingen die daarbij misgaan als je het wél via
npm doet:

- **Een zichtbaar cmd-venster.** npm draait elk lifecycle-script met
  `cmd.exe /d /s /c` zonder `windowsHide`; in combinatie met `detached` (nodig
  om de tool te laten doorleven als BAKESYS stopt) krijgt die cmd een eigen
  console. Het launcher-script draait als gewoon node-proces, dus zonder shell
  in de boom.
- **Een klappende build.** `next build` moet met een schone `NODE_ENV` draaien.
  Staat die op `development` (een parent die zelf via `npm run dev` startte),
  dan laadt Next de dev- én de prod-runtime van React en valt het prerenderen om
  op `Cannot read properties of null (reading 'useContext')`.

Diezelfde fout krijg je als het pad in twee schrijfwijzen voorkomt (`f:\` naast
`F:\`): dan laadt Node twee kopieën van React. `start-tool.mjs` maakt de
driveletter daarom expliciet een hoofdletter.

Meestal start je Bakeflyer niet los, maar vanaf het overzicht van BAKESYS.

De poort staat op **6602** (het bereik 6600–6700 is voor de bakitools-tools).

## Gegevens

Flyers worden opgeslagen in de gedeelde database (`data/bakesys.db`, tabel
`flyers`), net als de etiketten van labelgen. Draait flyergen los — zonder
BAKESYS ernaast — dan valt de opslag terug op `data/flyers.json`, zodat de tool
ook op een kale checkout bruikbaar blijft.

De knop **Uit BAKESYS…** neemt regels over uit twee bronnen:

- **recepten** (`recipes`) — de belegde broodjes, met omschrijving en verkoopprijs;
- **producten** (`products` + `label_specs`) — met de allergenen uit het
  labelgen-document.

Flyergen schrijft nooit terug naar die tabellen: een flyer is een weergave, geen
eigenaar. Allergenen worden niet uit ingrediënten afgeleid — `recipe_items` kent
die niet, en bij een wettelijke vermelding is raden erger dan leeg laten. Vul ze
per regel aan in de editor.

## API

| Route | Doel |
| --- | --- |
| `POST /api/render` | flyerdocument → PDF (`?download=1` voor een bijlage) |
| `GET/POST /api/flyers` | opgeslagen flyers lezen / opslaan |
| `GET/PUT/DELETE /api/flyers/[id]` | één flyer |
| `GET /api/sources` | recepten en producten om over te nemen |

## Layout

De PDF is een eenvoudige kolomvloei: er wordt van boven naar beneden gezet en
bij een volle kolom naar de volgende kolom of pagina gesprongen (zie `Cursor` in
`web/lib/pdf.ts`). Formaten A4/A5/A6, staand of liggend, één of twee kolommen.

Er wordt gezet met de standaard PDF-fonts (Helvetica). Die zijn WinAnsi, dus
tekens daarbuiten worden vervangen in plaats van dat de render klapt — een
flyer mag nooit stuk op een geplakt aanhalingsteken. Wil je later eigen
lettertypen, dan kan `embedFont` met een TTF uit `labelgen/fonts/`.

## Wat er nog niet in zit

Dit is een scaffold; het werkt end-to-end, maar bewust minimaal:

- geen laden/overschrijven van een opgeslagen flyer in de editor (opslaan maakt
  nu altijd een nieuwe);
- geen logo of afbeeldingen op de flyer;
- geen allergenenmatrix (kruistabel product × allergeen) voor de
  `allergenenlijst`-soort — die zet nu dezelfde lijst als het menu;
- geen eigen lettertypen.
