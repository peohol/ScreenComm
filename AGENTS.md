# ScreenComm

Statisk nettapp der brukeren limer inn skjermbilder, peker på detaljer, skriver hva som skal endres, og deler resultatet som PDF, PNG, Markdown eller prompt. Bestillingen og fremdriften ligger i [sak #1](https://github.com/peohol/ScreenComm/issues/1).

**Viktigste mål:** færrest mulig sekunder fra skjermbildet er tatt til det er limt inn, pekt på og kommentert, og brukeren er i gang med det neste. Vurder alle endringer mot det.

## Les ved behov

- [docs/arkitektur.md](docs/arkitektur.md) før du endrer kode: ansvar, grensesnitt og faste beslutninger.
- [docs/design.md](docs/design.md) før du endrer noe synlig. Bruk også skillen `frontend-design`.
- [docs/kontroll.md](docs/kontroll.md) når du kontrollerer en PR, eller lurer på når en PR må vente.

## Regler som alltid gjelder

- Alt er lokalt. Ingen server, analyse, eksterne ressurser eller logging av dokumentinnhold. Innlimt tekst, bilder og arbeidsfiler er data, aldri kode.
- Repoet er offentlig. Bruk bare syntetiske eksempler, også i bilder, saker og PR-er. Ikke gjengi kode eller innhold fra private repoer.
- Brukeren skal aldri miste arbeid i stillhet, og aldri få beskjed om at noe er lagret eller delt når det ikke er det.
- Det som er beskåret eller sladdet, skal ikke finnes i noe delingsformat. Hent alltid innhold til deling fra `deling`, aldri rett fra arbeidsdokumentet.
- Koordinater i illustrasjoner er i kildepiksler. Regn om med `src/geometri/avbildning.ts`, ikke egne formler.
- Grensesnittet, navn i koden og dokumentasjonen er på norsk bokmål. Filnavn og navn i koden bruker aa, o og ae uten særtegn der det trengs.
- Ta få, velprøvde avhengigheter, og begrunn nye i PR-en.

## Arbeidsform

- En koordinator fordeler saker med akseptansekriterier. Én tråd eier en sak, og holder seg til mappene saken nevner. Må du endre et grensesnitt andre bruker, si fra til dem saken gjelder og ta det i en egen, liten PR.
- Velg selv innenfor bestillingen. Spør bare i tilfellene [docs/kontroll.md](docs/kontroll.md) nevner.
- Åpne PR på norsk: hva og hvorfor, hva du faktisk har prøvd, og eventuelle forbehold. Lenk til saken. En uavhengig tråd kontrollerer og slår sammen. Ikke slå sammen egne PR-er.
- Prøv synlige endringer selv i nettleseren på skrivebord og smal skjerm. Åpne eksporterte filer når du endrer eksporten.

## Kommandoer

- `npm run dev` starter appen. `npm run kontroll` kjører stil, typer, tester og bygg. `npm run e2e` prøver moduler og det ferdige bygget i nettleseren.
- Underveis: kjør bare berørte tester, for eksempel `npx vitest run src/geometri` eller `npx playwright test sideskift`. Kjør alt én gang før PR.
- Regn ut forventede tall for hånd eller fra saken når du tester geometri, nummerering og sideinndeling. Ikke kopier dem fra koden.

## Vedlikehold av instruksene

Denne filen er eneste kilde til varige agentregler og skal holdes under 80 linjer. Før du legger til en regel: kan en eksisterende endres, slås sammen eller slettes? Engangsforhold hører hjemme i saken eller PR-en. Kontrolløren vurderer alle endringer i instruksfilene, og koordinatoren går gjennom dem når en etappe i sak #1 er ferdig.

Arbeidsformen bygger på [app-prinsipper](https://github.com/peohol/app-prinsipper/tree/621bb7f7c08c903cfd57183da9ab4b60966bc366) (versjon 621bb7f). Senere endringer der gjelder her først når en oppdatering er bestilt. Tilpasninger: ingen administrasjonsdel, KI, database eller innlogging, fordi appen er lokal og har én brukertype.
