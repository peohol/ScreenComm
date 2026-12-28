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
| `src/kommandoer`   | Ett register over handlinger: navn, ikon, snarvei, når de er tilgjengelige             | illustrasjon            |
| `src/lagring`      | IndexedDB, autolagring, flere faner, arbeidsfil                                        | dokument                |
| `src/deling`       | Klargjøring av tillatt innhold, PDF, PNG, Markdown og prompt                           | gjengivelse             |
| `src/ui`           | Skall, verktøylinje, menyer og dialoger                                                | alle                    |
| `src/design`       | Designvariabler, dokumentstil, fonter og ikoner. Se [design.md](design.md)             | –                       |

En del bruker bare delene som er nevnt, og `src/design`. Trenger to deler det samme, flyttes det nedover i tabellen.

## Grensesnitt

Bygg videre på disse. Endres et av dem, må de som bruker det, få vite det.

| Skal du … | Bruk |
| --- | --- |
| endre bilde, markeringer eller kommentarer | `Redaktor.endreIllustrasjon(id, endre, trinn)`. `'nytt'` er ett angretrinn, `{ samle }` slår sammen tastetrykk i samme felt. Et drag vises som visningstilstand og meldes inn én gang når det er ferdig |
| endre tekst eller sette inn blokker | en ProseMirror-kommando gjennom `Redaktor.utfor` |
| sette inn bilder | `Redaktor.settInnBilder(filer)`. Plassen holdes av mens bildet klargjøres, også når brukeren skriver videre. `taImotFiler` tar imot det som limes inn eller slippes hvor som helst på siden, uansett hvor markøren står |
| flytte en illustrasjon | `Redaktor.flyttIllustrasjon(id, pos)`, eller kommandoene i `kommandoer/bilde.ts` |
| kopiere noe i en illustrasjon | `medNyeIder`. Kopieres hele illustrasjonen, skjer det av seg selv |
| lese dokumentet, numre eller arkene mens det redigeres | `Redaktor.avledet`, som alltid er oppdatert, og `Redaktor.lytt` |
| legge til en handling | en fil i `src/kommandoer`, tatt med i `register.ts` |
| vise en meny, et felt eller et verktøytips over siden | `Menyknapp`, `Meny` eller `Sprettflate` i `src/ui`, og `data-tips`. De tar seg av plassering, tastatur, fokus og smal skjerm |
| gi noe egne valg ved høyreklikk | en `Kontekstkilde` (`src/kommandoer/kontekst.ts`) i `kilder` på `Kontekstmeny`. Den mest bestemte står først |
| vise verktøy for det som er valgt | en `Verktoyrad` på plassen til `Tekstverktoy` i `App.tsx`. Det som ikke får plass, havner i «Mer» etter `viktighet` |
| si noe kort til brukeren | `beskjed.vis` (`src/kommandoer/beskjed.ts`) |
| legge til en objekttype eller endre hvordan den ser ut | `tegnillustrasjon.ts` for tegningen, `former.ts` for omfanget og `synlighet.ts` for reglene. Skjerm og eksport følger etter |
| legge til et tegneverktøy | en fil i `src/illustrasjon/objekter`, tatt med i `register.ts` der. `Verktoy` sier hva et drag lager, `Objektregler` hvordan objektet treffes, flyttes og får håndtak. En nummermarkør er en `Markering` på linje med objektene, selv om den lagres blant kommentarene. `sikt` på begge sier hvilket punkt som registreres, så lupen viser det. Verktøylinje, tastatur, menyer og huskede valg følger etter. `engangs` er for verktøy som ikke skal være valgt når neste bilde limes inn |
| endre den valgte markeringen, eller lese verktøy og valgt objekt | `src/illustrasjon/handlinger.ts` og `tilstand.ts`. `medAlleSladder` tar med sladdene fra andre visninger av bildet. Tilstanden ligger i et ProseMirror-tillegg, så alt er vanlige kommandoer |
| beskjære | `medBeskjaering` og `flyttBeskjaering` i `src/geometri`, eller kommandoene i `src/illustrasjon/beskjaering` |
| finne størrelsen en illustrasjon har på arket | `Ombryting.plass`. `tilArk` regner fra kildepiksler, og `punkt` er ett punkt på arket i kildepiksler, for nye streker og skrift |
| dele noe | `klargjorForDeling`. Tegn elementene i `Ombryting.ark` eller fra `tegnIllustrasjon`, på et lerret med `tegnPaaLerret`. Bilder hentes bare fra `Delingsgrunnlag.bilde`, og en `Delingsfeil` stopper delingen. Et bilde med forklaring lages med `bildeoppsett`, og teksten med `skrivTekst`. Et nytt format legges til i `src/ui/deling/formater.ts` og får sin visning i `Forhandsvisning.tsx` |
| hente en stor del av appen i bakgrunnen | `etterlast` i `src/ui`. Den tåler at en ny versjon er publisert mens fanen er åpen |
| vise eller endre kommentarer | `Kommentarliste` (`src/ui/kommentarer`), som både leses og skrives i. Uten `blokk` vises den uten arkskiller. Endringer ligger i `src/illustrasjon/kommentarer.ts` |
| dra noe til en ny plass | `begynnDrag` (`src/ui/dra.ts`), og `Draknapp` for et håndtak som også har en meny |
| åpne, lukke eller flytte utsnittet i den store redigeringsflaten | kommandoene i `src/kommandoer/storflate.ts`. `erStor` sier om et bilde er åpent, og `utsyn` (`src/illustrasjon/utsyn.ts`) har zoom og sted |
| vise noe ved siden av bildet i begge visninger | `Bilde` (`src/ui/bilder`), som gir `Storflate` listen og knappene |
| la en flate være grensen for lupen og den store flaten | `data-synsfelt` |
| angre eller gjøre om | `angre` og `gjorOm` i `redigering/historikk.ts`, ikke dem fra ProseMirror. De holder bildet valgt |
| vise dokumenttekst | `skriftstabel(familie)` som `font-family`, og `TABULATOR` som `tab-size` i em |

## Prøving

| Fil | Kjøres | Til |
| --- | --- | --- |
| `src/**/*.test.ts` | `npm test`, uten nettleser | Regler, geometri, ombryting og redigering. Ombrytingen måler med de ekte fontene |
| `src/**/*.nettleser.ts` | `npm run e2e` | Moduler som trenger en ekte nettleser. `src/test/benk.tsx` viser eller eksporterer et dokument, og `menybenk.tsx` viser menyene uten appen |
| `e2e/*.spec.ts` | `npm run e2e` | Brukerreiser i det ferdige bygget |

`src/test/testdokument.ts` er felles testdokument, og `src/test/tegning.ts` tegner på et bilde med mus og zoom, og regner mellom kilde og skjerm uten appens egen omregning. `lesPdf` i `src/test/nettleser.ts` åpner ferdige filer i en uavhengig leser og gir tekst, plassering og rå piksler.

## Beslutninger

**Ett dokument, ett skjema.** `src/dokument/skjema.ts` gir både typene og valideringen. Alt som leses inn, går gjennom `lesDokument`. Endres formatet, økes `FORMATVERSJON`, og `lesDokument` oppgraderer det gamle.

**Flate blokker.** Dokumentet er en liste av tekst, illustrasjoner og sideskift. Listepunkter er tekstblokker med nivå, så et skjermbilde kan stå mellom to punkter uten at nummereringen brytes.

**Kildepiksler.** Alt i en illustrasjon, også skriftstørrelse og strekbredde, er i originalbildets piksler. Derfor flytter ingenting seg ved zoom, ny sidebredde eller eksport. Nye objekter får størrelse ut fra hvordan bildet vises på arket akkurat da.

**Numre lagres ikke.** `nummerer` regner dem ut fra rekkefølgen. Kommentarnumre løper gjennom hele dokumentet, så «kommentar 7» er entydig i en prompt.

**Utklippstavlen får bare en referanse.** En kopiert illustrasjon ligger i minnet i fanen, og utklippstavlen får en tilfeldig nøkkel til den. Da røper den ikke det som er beskåret eller sladdet, og fremmed HTML kan ikke lage illustrasjoner. Prisen er at en illustrasjon ikke kan limes inn i en annen fane. Appen sier fra når noen prøver.

**Én regel for synlighet.** `synlighet` avgjør hva beskjæring og sladding fjerner. Originalen endres aldri. En sladd gjelder alle visninger av samme bildekilde i dokumentet. Hent derfor synligheten fra `redaktor.avledet.synlighet` eller `synligeIllustrasjoner`, som samler sladdene. Sladden ligger rett over bildet og under markeringene. Tekstbokser og detaljutsnitt den treffer, utelates. Er detaljen et utsnitt henter fra bildet, sladdet, er feltet svart også i utsnittet. Frihåndsstreker kuttes også i koordinatene, fordi de kan være håndskrift. Hvert objekt husker beskjæringen det ble plassert i (`plassertI`), slik at en boks brukeren la utenfor bildet, ikke forveksles med en markering som er skåret bort.

**Bare brukeren fjerner en sladd.** Sladden er lagret på én visning av bildet, men gjelder alle. Forsvinner den visningen, flytter `sladdevern.ts` sladden til en som står igjen, i samme angretrinn. Limes et bilde inn, får det med sladdene som gjaldt da det ble kopiert, unntatt dem dokumentet har fra før. Sladden kan velges og endres på alle visningene, og `tegneendring` flytter den da dit den ble endret.

**Beskjæringen lagres underveis.** Hvert drag er ett angretrinn, så «Ferdig» bare lukker visningen og ingenting går tapt om den ikke trykkes. Mens det dras, vises hele originalen med det som faller utenfor. Bare visningen på arket bytter plass, så teksten under står i ro. Markeringer utenfor utsnittet blir liggende i dokumentet og kommer tilbake når bildet utvides.

**Størrelsen på arket er ikke zoom.** `visningsbredde` er bredden bildet har på arket, i punkt, og følger med i eksporten. Den endres bare med håndtaket på hjørnet av bildet og valgene i linjen. Beskjæres bildet, endres bredden tilsvarende, så innholdet ikke blir forstørret.

**Én angrehistorikk.** En illustrasjon er én node i ProseMirror med hele innholdet som en uforanderlig verdi. En endring bytter ut verdien, så tekst og grafikk deler historikk. Bildefilen ligger utenfor og kopieres aldri inn i historikken. Zoom, valgt verktøy og valgt objekt er visningstilstand og hører hverken hjemme i dokumentet eller historikken.

**Tre nettlesermotorer.** Prøvene kjører i Chromium. Disse forskjellene har gitt feil i de andre, og må tas hensyn til:

- Safari sender ikke `click` ved berøring når `pointerdown` er avverget. Avverg bare `mousedown` for å holde på utvalget.
- Safari flytter markøren når innholdet i en valgt illustrasjon byttes ut. `Bilde` setter den tilbake.
- Firefox lager en `ClipboardEvent` uten innhold når den lages i kode. Sett `clipboardData` etterpå.

**Halvferdig lagres ikke.** Et drag er en ren funksjon fra punktene til en ny illustrasjon og meldes inn når det slippes. En ny tekstboks ligger i visningstilstanden til den har fått tekst. Dermed etterlater avbrutte forsøk ingenting i dokumentet eller historikken. Ferdig tekst går inn ved hvert tastetrykk.

**Den store flaten er samme tegneflate.** `Tegneflate` tegner det `plass.ramme` sier. I dokumentet er det hele illustrasjonen, i stor flate et vindu mot kilden (`plassIUtsyn`). Zoom er derfor bare et annet vindu, og verktøy, håndtak og lupe vet ikke om det. Mens bildet beskjæres, er `ramme` hele originalen begge steder (`redigeringsplass`). Flaten ligger i nettleserens topplag, men er fortsatt inne i illustrasjonen i dokumentet. Tastatur, menyer, innliming og angring er dermed de samme, og flaten lukkes av seg selv når utvalget forlater bildet.

**Lupen viser det som blir registrert.** Den spør draget om punktet (`Gest.sikt`), ikke pekeren, så låst retning og avstanden fra midten av et håndtak er regnet med. Den tegner de samme elementene som bildet, uten markøren som ellers ville dekket punktet. Ved berøring kommer den av seg selv, fordi fingeren dekker målet.

**En kommentar kan stå uten tekst.** Den er i dokumentet fra klikket, så brukeren kan sette flere markører først og forklare dem etterpå. Escape fjerner den derfor ikke, men Ctrl+Z i et tomt felt gjør det. Markøren og teksten er ett objekt og slettes og angres samlet.

**Hver kommentar er en liten egen redigeringsflate.** Et skjemafelt kan ikke deles mellom to ark. I `Kommentarfelt` flyter teksten forbi arkskillet med CSS (`float`), etter så mange linjer som ombrytingen sier (`Arkstart.linje`), og teksten selv er aldri delt. Feltet har ingen egen historikk. Hvert tastetrykk går rett i dokumentet.

**Samme tast kan ha flere handlinger.** Den som er registrert sist i `register.ts`, prøves først. Alt+pil flytter kommentaren når den er valgt, ellers bildet.

**Skallet følger den synlige flaten.** `.skall` er like stort som det skjermtastaturet lar stå igjen, og bare `.skrivebord` ruller. Arket skaleres med `transform`, så dokumentets egne mål er de samme ved alle zoomnivåer. `--visningszoom` brukes av det som skal være like stort på skjermen uansett.

**To visninger av samme redigeringsflate.** Skrivevisning er bare andre stilregler (`data-modus`), uten ark og sideskiller. Den er standard på smal skjerm, der et helt ark blir for lite til å skrive på.

**Avsnittsstiler har ikke snarveier.** Overskrifter og kode skrives i stedet med tegn først i avsnittet (`tekstregler.ts`), fordi Ctrl+Alt og tall gir @ og £ på norsk tastatur.

**Lister kopieres som ekte lister.** I dokumentet er punktene flate, men `tekstutklipp.ts` nøster dem på vei ut, så andre programmer forstår dem.

**Samme tegning overalt.** Objekter omformes til enkle tegneelementer (bane, tekst, bilde). SVG på skjermen, PDF og PNG tegner de samme elementene.

**Egen sideinndeling.** Ombrytingen måler tekst med de samme fontfilene som PDF-en bygger inn (fontkit), så resultatet er likt i alle nettlesere. Forhåndsvisning og PDF tegner nøyaktig det samme, og redigeringsflaten legger sideskiftene der ombrytingen sier. Stilarket i `dokumentcss.ts` lages derfor av de samme verdiene, og ligaturer er av overalt. Regelen for hvor en linje kan brytes, er målt i Chromium. Andre nettlesere kan bryte enkelte linjer et annet sted, for eksempel Firefox etter en skråstrek. `rettArkskiller` i `Skriveflate.tsx` måler derfor skillene på skjermen og retter dem, så avviket blir på sitt eget ark. PDF-en påvirkes ikke. Nettleserens utskrift brukes ikke, fordi den ikke gir kontroll over sidebrudd, metadata eller hva som blir med.

**Bildet kan krympe litt.** Det gjør at overskriften over og kommentarene under kan stå på samme ark, men aldri til under 60 % av størrelsen det ellers ville hatt.

**PDF med pdf-lib og fontkit.** `@cantoo/pdf-lib` er den vedlikeholdte utgaven av pdf-lib og trenger det vedlikeholdte `fontkit` for å bygge inn deler av en font. Vi skriver tekst, baner og bilder selv, fordi knipning, sperring og rå piksler da blir nøyaktig som i ombrytingen. Koden hentes i bakgrunnen etter oppstart.

**Ingen tegn forsvinner.** Mangler skriften et tegn, letes det i Literata og JetBrains Mono, og deretter i maskinens egne skrifter, i samme rekkefølge på skjermen og i `Fontsett.lop`. Tegn fra maskinens skrifter, for eksempel emoji, måles på et lerret og blir små bilder i en egen PDF-skrift (Type 3). De ser derfor ut som på skjermen og kan fortsatt markeres og søkes i.

**Bilder etter innhold.** En bildekilde har SHA-256 av filen som id. Samme skjermbilde lagres én gang, og en kilde kan aldri endres.

**Deling får nye bilder.** `deling` lager nye pikselbilder av bare det tillatte området, ett om gangen når de trengs. Eksportene får aldri tilgang til originalen. Har originalen andre mål enn dokumentet venter, eller feiler klargjøringen på annen måte, stopper delingen. Forhåndsvisningen og filen lages av samme `Delingsgrunnlag`, og `utelatelser` viser hva som fjernes, regnet ut med de samme synlighetsreglene.

**Teksten skrives av én funksjon.** `skrivTekst` går gjennom dokumentet for både Markdown og prompt. Markdown får spesialtegnene omskrevet, så de vises slik de ble skrevet. Prompten har ordene nøyaktig som de er, fordi den leses som ren tekst. Kommentarer skrives «Kommentar 3», ikke som en nummerert liste, så de ikke blandes med brukerens egne lister.

**Hvert bilde kan stå alene, men gjentar ikke teksten ved siden av.** En PNG har «Bilde 2» og kommentarene tegnet under. I Markdown-pakken står de som tekst, og bildefilen har bare markeringene. PNG-er har én piksel per kildepiksel, så skjermbildet er like skarpt som originalen.

**Arbeidsfilen deles ikke fra eksportvinduet.** Den har originalene og ligger derfor bare i dokumentmenyen, med forklaring.

**Revisjon ved lagring.** Et dokument lagres bare når revisjonen i lageret er den samme som da det ble åpnet. Ellers har en annen fane lagret, og brukeren velger hva som skal skje. Har fanen ingen egne endringer, viser den det nyeste av seg selv.

**Økten eier det åpne dokumentet.** `Okt` har id, tittel, revisjon og bildene. Redigeringen kobles på med `koble`, melder `endret`, og blir spurt om innholdet først når det skal lagres. Dokumentet byttes aldri ut før det som står på arket er bekreftet lagret, eller brukeren har valgt å forkaste det.

**En feil i grensesnittet tar ikke med seg arbeidet.** Økten lever utenfor React. Stopper en komponent, lagrer `Feilgrense` det som står på arket, sier om det lyktes, og tilbyr ny lasting og arbeidsfil.

**Bilder ryddes uten å spørre fanene.** Lageret fjerner bilder ingen dokumenter viser til. Økten holder alle bilder i minnet til dokumentet lukkes, så angring virker, og neste lagring legger bildet tilbake.

**Arbeidsfilen har kontrollsummer.** `.screencomm` er en ZIP med dokumentet og originalene, beskrevet i `src/lagring/arbeidsfil.ts`. En skadet fil avvises i stedet for å åpnes med feil innhold. Import gir alltid et nytt dokument.

## Utrulling

`npm run build` lager en ferdig, statisk app i `dist/` som kan ligge på en hvilken som helst sti. Sikkerhetsreglene (CSP) bygges inn i siden.

Appen ligger på <https://screencomm.vercel.app>. Vercel-prosjektet `screencomm` er koblet til repoet og publiserer det som slås sammen til `main`. `vercel.json` styrer omfanget:

- Andre grener publiseres ikke, så PR-er får ingen automatisk forhåndsvisning. Lag en for hånd bare når et menneske må vurdere utseendet før sammenslåing.
- Bygget hoppes over når ingen filer appen bygges av, er endret siden forrige publisering. Får bygget en ny kilde utenfor listen i `ignoreCommand`, må listen utvides.

Kontroller at publiseringen lyktes etter sammenslåing av en endring i appen. En feil som er publisert, rettes ved å tilbakeføre endringen på `main`.
