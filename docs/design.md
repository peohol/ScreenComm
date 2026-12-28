# Design

Retningslinjer for utseendet i ScreenComm. Verdiene ligger i koden, ikke her:

| Fil | Innhold |
| --- | --- |
| `src/design/tokens.css` | Farger, typografi, avstander, mål, skygger og bevegelse i grensesnittet |
| `src/design/dokumentstil.ts` | Tekststiler, ark, tegnefarger og uthevinger i selve dokumentet. Samme verdier for skjerm, sideinndeling og PDF |
| `src/design/fonter/` | Lokale fonter med lisenser, og `fonter.css` |
| `src/design/ikoner/` | Én SVG per ikon i `svg/`, og `ikoner.css` |
| `src/design/logo/` | Symbol og logo |
| `public/` | Favicon, appikoner og webmanifest |

## Idé

ScreenComm er et tegnebord: et hvitt ark på et dempet underlag, en penn og en tusj. Arket og skjermbildene er det eneste som er stort og lyst. Alt annet er lavt, tett og stille.

- **Blekk** (mørk gran) er verktøy, tekst og struktur.
- **Pek** (magenta) er det brukeren setter på bildet. Fargen er sjelden i vanlige grensesnitt, så en markering forveksles ikke med innholdet i skjermbildet.
- **Tusj** (gul) er utheving, og viser hva som er valgt.
- **Bilde** (sjøblå) er selve bildet: beskjæring, skalering og utsnitt.

Bruk ikke pek som pynt i grensesnittet. Hovedknappen er blekk.

## Typografi

- **Literata** er brukerens egen tekst: brødtekst og kommentarer. Skjermbilder inneholder nesten alltid grotesk skrift, så antikva skiller brukerens ord fra det de handler om.
- **Schibsted Grotesk** er grensesnittet, overskrifter, tekstbokser og nummermarkører.
- **JetBrains Mono** er kode.

Bruk bare snittene som finnes i `fonter/`. Nettleseren skal ikke lage kunstig fet eller kursiv, for da avviker PDF-en. Emoji og enkelte symboler, for eksempel ✓, mangler og hentes fra maskinens egne skrifter, også i PDF-en.

## Ikoner

Tynn strek i blekk viser verktøyet. Tykkere strek eller fylt flate i farge viser **sporet det setter**. En handling som ikke setter spor, for eksempel Velg, Kopier eller Slett, har ingen farge.

- Sett SVG-en inn direkte i siden, inne i et element med klassen `ikon`. Som `<img>` virker ikke fargene.
- Sett `--ikon-pek` på en verktøyknapp til fargen verktøyet er stilt inn på. Pilen er da blå når neste pil blir blå. Er fargen merket `lys` i `dokumentstil.ts`, legg også til klassen `ikon-lys-farge`.
- Samme handling har samme ikon og navn overalt. Filnavnet er den stabile id-en.
- Standard er 20 px, i trange lister 16 px (`ikon-liten`). Knappen har tilgjengelig navn og verktøytips med snarvei.
- `lagrer` roteres av komponenten. Stans rotasjonen ved redusert bevegelse.

Nye ikoner tegnes på et rutenett på 20 × 20, innenfor 1,5–18,5. Blekkstrek 1,5, sporstrek 2–2,4, runde ender og hjørner. Prøv dem i 16 px og i gråtoner før de tas i bruk.

Lett å forveksle:

| Ikon | Betyr | Ikke bruk til |
| --- | --- | --- |
| `pil` | Frittstående pil | Tekstboks med peker: `tekstboks-peker` |
| `zoom-inn`, `zoom-ut` | Visningen | Forstørret detalj i dokumentet: `utsnitt` |
| `lupe` | Presisjonslupe med siktekors | Zoom eller søk |
| `sladd` | Fjerner innhold i delingsformatene | Vanlig fyll eller `utheving` |
| `lagre-arbeidsfil` | Redigerbar arbeidsfil | Deling: `eksporter` |
| `arkvisning`, `skrivevisning` | Ark med sideskift eller sammenhengende | Papirretning: `staende`, `liggende` |

## Tilstander

| Tilstand | Uttrykk |
| --- | --- |
| Peker over | `--peker-over` |
| Trykket | `--trykket` |
| Valgt | `--valgt` og en 2 px strek i `--valgt-merke` nederst i knappen, så det synes uten farge |
| Tastaturfokus | 2 px ring i `--fokus` utenfor 2 px luft i `--fokus-luft`, bare ved `:focus-visible` |
| Deaktivert | 38 % dekkevne på hele knappen |

Feil vises der de oppstår, med hva som skjedde og hva brukeren kan gjøre.

## Flater

- Verktøylinjen er én rad. Grupper skilles med luft eller en tynn strek, ikke bokser. Verktøyene står fast; det som ikke gjelder, er grått.
- På smal skjerm ligger verktøyene nederst, innenfor rekkevidde av tommelen og rett over skjermtastaturet.
- Arket har skarpe hjørner. Bare ting man trykker på, og flater som svever, er avrundet.
- Stor bilderedigering får `data-flate="bilde"`, som gir mørkt underlag. Verktøylinjer oppå den får `data-flate="lys"`.
- Trykkflater vokser automatisk til 44 px ved berøring.

## Bevegelse

Bevegelse svarer på noe brukeren gjør, og viser hva som endret seg. Bruk `--tid-rask` på knapper og `--tid-rolig` på menyer. Tegning, flytting, zoom og skriving animeres aldri. Redusert bevegelse er håndtert i variablene.

## Tekst i grensesnittet

Norsk bokmål, vanlig setningsform, korte verb: «Lim inn», «Eksporter», «Slett». Handlingen heter det samme i knapp, meny, verktøytips og kvittering.

## Logo

Et skjermbilde, en kommentar som stikker utenfor, og en spiss som treffer ett bestemt punkt.

- `symbol.svg` på lys bunn, `symbol-enfarget.svg` når bare én farge er mulig (følger tekstfargen).
- `logo.svg` på lys bunn, `logo-negativ.svg` på mørk.
- Hold klart rom som er minst like bredt som den gule prikken. Minste størrelse er 20 px for symbolet og 20 px høyde for logoen. Favicon har en egen, forenklet tegning for 16 px.
- Ikke endre farger, vri, legg på skygge eller skriv navnet på nytt i en annen skrift.

Linjer til `<head>` i `index.html`:

```html
<link rel="icon" href="/favicon.ico" sizes="32x32" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/manifest.webmanifest" />
<meta name="theme-color" content="#f7f9f8" />
```
