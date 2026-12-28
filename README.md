# ScreenComm

Lim inn et skjermbilde, pek på detaljen, skriv hva du mener, og del resultatet med et menneske eller en KI-agent.

**[Åpne ScreenComm](https://screencomm.vercel.app)**

## Slik bruker du appen

1. Ta et skjermbilde og lim det inn med Ctrl+V (⌘V på Mac). På mobil: hold fingeren på arket og velg «Lim inn», eller bruk «Sett inn bilde».
2. Dra i bildet fra detaljen du vil peke på, og dit teksten skal stå. Skriv med en gang.
3. Lim inn det neste skjermbildet, rett fra tekstboksen. Det legger seg under.

Vanlig tekst skriver du før, mellom og etter bildene. I linjen for bildet finner du også ramme, pil, frihånd, nummererte kommentarer, beskjæring, forstørret detalj og sladd. Dobbeltklikk på et bilde, eller velg «Rediger bilde», for å arbeide tett på. Alt du har satt på bildet, kan flyttes, endres, slettes og angres.

## Del eller ta vare på

| | Eksporter | Lagre arbeidsfil |
| --- | --- | --- |
| Brukes til | Å sende til andre | Sikkerhetskopi, eller å fortsette på en annen maskin |
| Gir | PDF, PNG, Markdown eller en prompt | Én `.screencomm`-fil som bare ScreenComm åpner |
| Beskåret og sladdet innhold | **Er fjernet** | **Er med**, fordi originalbildene ligger i filen |
| Kan redigeres videre | Nei | Ja |

Send derfor ikke arbeidsfilen til noen som ikke skal se det du har skjult.

## Lagring og sikkerhetskopi

Alt skjer i nettleseren. Dokumenter og bilder sendes ikke noe sted, og ingen andre kan hente dem frem for deg.

- Arbeidet lagres av seg selv i nettleseren du bruker, på den maskinen du bruker. Statusen står øverst.
- Det følger ikke med til en annen nettleser eller enhet. Det blir borte hvis du sletter nettleserdata, og kan bli borte i et privat vindu.
- Ta derfor vare på det viktige med **Dokumenter → Lagre arbeidsfil**. Hent det tilbake med **Åpne arbeidsfil**.

## Kjøre lokalt

Krever Node 22 eller nyere.

```
npm install
npm run dev
```

`npm run build` lager en ferdig, statisk utgave i `dist/`. `npm run kontroll` og `npm run e2e` kjører alle kontrollene.

## For dem som bygger

[AGENTS.md](AGENTS.md) · [Arkitektur](docs/arkitektur.md) · [Design](docs/design.md) · [Kontroll](docs/kontroll.md)
