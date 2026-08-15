# Wettelijke checklist — etiketten voor ambachtelijke bakkerijproducten

Deze checklist is de basis van de validatie in `core/src/label.c`. De tool
blokkeert printen bij **fouten** en toont **waarschuwingen** voor optionele
gegevens.

## Bronnen

- **Verordening (EU) 1169/2011** — levensmiddeleninformatie voor consumenten
  (hieronder: “V. 1169/2011”).
- **Verordening (EG) 178/2002** — traceerbaarheid.
- **Warenwet / Besluit prijsaanduiding** (NL) — prijsweergave.
- Handhaving in Nederland: **NVWA** (levensmiddelen) en **Autoriteit
  Consument & Markt** (prijsaanduiding).

## Verplicht (fouten — printen wordt geblokkeerd)

| Gegeven | Basis | Op etiket |
|---|---|---|
| Productnaam | V. 1169/2011 art. 17 | “Meergranenbol” |
| Ingrediëntenlijst, afnemend naar gewicht | V. 1169/2011 art. 18 | “Ingrediënten: tarwemeel, water, …” |
| Allergenen (14 van bijlage II) benadrukt | V. 1169/2011 art. 21 | vet + onderstreept in de lijst |
| Nettohoeveelheid | V. 1169/2011 art. 23 | “85 g” |
| THT of TGT-datum | V. 1169/2011 art. 24 | “Ten minste houdbaar tot: 10-08-2026” |
| Bewaarvoorschriften | V. 1169/2011 art. 25 | “Bewaren op kamertemperatuur” |
| Naam + adres producent/verkoper | V. 1169/2011 art. 26 | “Bakkerij X, Straat 12, 1234 AB Amsterdam” |

## De 14 wettelijke allergenen (bijlage II, V. 1169/2011)

gluten, schaaldieren, eieren, vis, pinda’s, soja, melk, noten, selderij,
mosterd, sesam, sulfiet (SO₂), lupine, weekdieren.

Elk ingrediënt dat een van deze stoffen is of bevat, moet in de
ingrediëntenlijst worden **benadrukt** (vet, onderstreept, andere kleur of
achtergrond). De tool zet dit automatisch op basis van de allergeentag per
ingrediënt.

## Waarschuwingen (optioneel of situatieafhankelijk)

| Gegeven | Basis | Opmerking |
|---|---|---|
| Prijs per stuk + per kg | Besluit prijsaanduiding | bij verkoop aan consument; per stuk én per kg bij verkoop per stuk |
| Partij/lotnummer | Verordening 178/2002 | herleidbaarheid |
| Herkomstland | V. 1169/2011 art. 26 lid 2 | alleen verplicht als weglating misleidt |
| Voedingswaarden per 100 g | V. 1169/2011 (hoofdstuk IV) | **vrijgesteld** voor kleine/ambachtelijke producenten die rechtstreeks verkopen (bijlage V) — door veel bakkerijen toch vermeld als extra service |

## Bakkerij-specifieke nuance

- **Voorverpakt** (etiket op het product): alle verplichte velden zijn nodig.
- **Los / onverpakt** (over de toonbank): de “vraag ons personeel”-route voor
  allergenen (art. 44 V. 1169/2011) kan volstaan; zodra het product wordt
  verpakt en van een etiket voorzien, geldt de volledige etiketteringsplicht.
  De tool biedt hiertoe het veld `allergens.staff`.
- **THT vs TGT**: bakkerijproducten meestal THT (ten minste houdbaar tot);
  TGT (te gebruiken tot) voor zeer bederfelijke producten met room/vlees.

## Datum

Datum wordt uitgedrukt als “Ten minste houdbaar tot: DD-MM-JJJJ” (of
“Te gebruiken tot: DD-MM-JJJJ”). De tool berekent de datum uit
productiedatum + houdbaarheid (dagen) of gebruikt een handmatige datum.

> Deze checklist is bedoeld als hulpmiddel, niet als juridisch advies. Laat
> etiketten bij twijfel controleren door een levensmiddelenadviseur of de NVWA.
