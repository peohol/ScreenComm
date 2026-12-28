# Arkitektur

ScreenComm er en statisk nettapp (Vite, TypeScript, React, ProseMirror). Dokumentet er data, og alle visninger og eksporter regnes ut fra det. Typene i koden er fasit for detaljene. Her står ansvar, grensesnitt og beslutninger som er vanskelige å lese ut av koden.

## Fra innliming til deling

```
utklipp ─► redigering ─► Dokument ─► synlighet ─► tegning ─► ombryting ─► ark (skjerm, PDF)
               │             │                       └──────► PNG, Markdown
               │             └─► lagring (IndexedDB, .screencomm)
            kommandoer ◄── verktøylinje, menyer, snarveier
```

## Deler og ansvar

| Mappe              | Ansvar                                                                                 | Bruker                  |
| ------------------ | -------------------------------------------------------------------------------------- | ----------------------- |
| `src/dokument`     | Skjema, typer, validering, nummerering. Ren data uten DOM                              | –                       |
| `src/geometri`     | Omregning, former, beskjæring og sladding av objekter, plass på arket. Rene funksjoner | dokument                |
| `src/gjengivelse`  | Tekstmål, tegneelementer og ombryting til ark. Kan kjøres uten skjerm                  | geometri                |
| `src/redigering`   | ProseMirror-oppsett, omforming til og fra `Dokument`, felles angrehistorikk            | dokument                |
| `src/illustrasjon` | Tegneverktøy, håndtak, lupe og stor redigeringsflate                                   | redigering, gjengivelse |
| `src/kommandoer`   | Ett register over handlinger: navn, ikon, snarvei, når de er tilgjengelige             | redigering              |
| `src/lagring`      | IndexedDB, autolagring, flere faner, arbeidsfil                                        | dokument                |
| `src/deling`       | Klargjøring av tillatt innhold, PDF, PNG, Markdown og prompt                           | gjengivelse             |
| `src/ui`           | Skall, verktøylinje, menyer og dialoger                                                | alle                    |
| `src/design`       | Designvariabler, dokumentstil, fonter og ikoner. Se [design.md](design.md)             | –                       |

En del bruker bare delene som er nevnt, og `src/design`. Trenger to deler det samme, flyttes det nedover i tabellen.

## Beslutninger

**Ett dokument, ett skjema.** `src/dokument/skjema.ts` gir både typene og valideringen. Alt som leses inn, går gjennom `lesDokument`. Endres formatet, økes `FORMATVERSJON`, og `lesDokument` oppgraderer det gamle.

**Flate blokker.** Dokumentet er en liste av tekst, illustrasjoner og sideskift. Listepunkter er tekstblokker med nivå, så et skjermbilde kan stå mellom to punkter uten at nummereringen brytes.

**Kildepiksler.** Alt i en illustrasjon, også skriftstørrelse og strekbredde, er i originalbildets piksler. Derfor flytter ingenting seg ved zoom, ny sidebredde eller eksport. Nye objekter får størrelse ut fra hvordan bildet vises på arket akkurat da.

**Numre lagres ikke.** `nummerer` regner dem ut fra rekkefølgen. Kommentarnumre løper gjennom hele dokumentet, så «kommentar 7» er entydig i en prompt.

**Én regel for synlighet.** `synlighet` avgjør hva beskjæring og sladding fjerner. Originalen endres aldri. Sladden ligger rett over bildet og under markeringene. Tekstbokser og detaljutsnitt den treffer, utelates. Frihåndsstreker kuttes også i koordinatene, fordi de kan være håndskrift. Hvert objekt husker beskjæringen det ble plassert i (`plassertI`), slik at en boks brukeren la utenfor bildet, ikke forveksles med en markering som er skåret bort.

**Én angrehistorikk.** En illustrasjon er én node i ProseMirror med hele innholdet som en uforanderlig verdi. En endring bytter ut verdien, så tekst og grafikk deler historikk. Bildefilen ligger utenfor og kopieres aldri inn i historikken. Zoom, valgt verktøy og valgt objekt er visningstilstand og hører hverken hjemme i dokumentet eller historikken.

**Samme tegning overalt.** Objekter omformes til enkle tegneelementer (bane, tekst, bilde). SVG på skjermen, PDF og PNG tegner de samme elementene.

**Egen sideinndeling.** Ombrytingen måler tekst med de samme fontfilene som PDF-en bygger inn. Forhåndsvisning og PDF tegner nøyaktig det samme resultatet, og redigeringsflaten legger sideskiftene der ombrytingen sier. Nettleserens utskrift brukes ikke, fordi den ikke gir kontroll over sidebrudd, metadata eller hva som blir med.

**Bilder etter innhold.** En bildekilde har SHA-256 av filen som id. Samme skjermbilde lagres én gang, og en kilde kan aldri endres.

**Deling får nye bilder.** `deling` lager nye pikselbilder av bare det tillatte området. Eksportene får aldri tilgang til originalen. Feiler klargjøringen, stopper delingen.

**Revisjon ved lagring.** Et dokument lagres bare når revisjonen i lageret er den samme som da det ble åpnet. Ellers har en annen fane lagret, og brukeren velger hva som skal skje. Har fanen ingen egne endringer, viser den det nyeste av seg selv.

**Økten eier det åpne dokumentet.** `Okt` har id, tittel, revisjon og bildene. Redigeringen kobles på med `koble`, melder `endret`, og blir spurt om innholdet først når det skal lagres. Dokumentet byttes aldri ut før det som står på arket er bekreftet lagret, eller brukeren har valgt å forkaste det.

**Bilder ryddes uten å spørre fanene.** Lageret fjerner bilder ingen dokumenter viser til. Økten holder alle bilder i minnet til dokumentet lukkes, så angring virker, og neste lagring legger bildet tilbake.

**Arbeidsfilen har kontrollsummer.** `.screencomm` er en ZIP med dokumentet og originalene, beskrevet i `src/lagring/arbeidsfil.ts`. En skadet fil avvises i stedet for å åpnes med feil innhold. Import gir alltid et nytt dokument.

## Utrulling

`npm run build` lager en ferdig, statisk app i `dist/` som kan ligge på en hvilken som helst sti. Sikkerhetsreglene (CSP) bygges inn i siden. `vercel.json` sørger for at bare endringer på `main` som påvirker appen, rulles ut hvis repoet kobles til Vercel. Slik kobling er ikke opprettet.
