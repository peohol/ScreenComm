import type { Skjultdel, Utelatelse } from '../../deling/utelatelser';
import { Ikon } from '../Ikon';

const NAVN: Record<Skjultdel['type'], string> = {
  kommentar: 'Kommentar',
  tekstboks: 'Tekstboks',
  peker: 'Peker fra tekstboks',
  linje: 'Linje eller pil',
  rektangel: 'Rektangel',
  ellipse: 'Ellipse',
  frihand: 'Frihåndsstrek',
  utsnitt: 'Forstørret utsnitt',
};

const kort = (tekst: string) => {
  const linje = tekst.replace(/\s+/g, ' ').trim();
  return linje.length > 40 ? `${linje.slice(0, 39).trimEnd()}…` : linje;
};

function beskriv({ type, tekst, arsak, delvis }: Skjultdel): string {
  const sitat = tekst?.trim() ? ` «${kort(tekst)}»` : '';
  const hvorfor = arsak === 'sladdet' ? 'truffet av sladd' : 'utenfor utsnittet';
  return `${NAVN[type]}${sitat}, ${delvis ? 'delvis ' : ''}${hvorfor}`;
}

/** Hva som ikke blir med når dokumentet deles, bilde for bilde. */
export function Utelatt({ utelatelser }: { utelatelser: readonly Utelatelse[] }) {
  if (utelatelser.length === 0) return <p>Ingenting er sladdet eller beskåret.</p>;
  return (
    <>
      <h3>
        <Ikon navn="skjult" liten /> Fjernes før deling
      </h3>
      <ul className="utelatt">
        {utelatelser.map((u) => (
          <li key={u.illustrasjonId}>
            <strong>Bilde {u.bildenummer}</strong>
            <ul>
              {u.sladder > 0 && (
                <li>{u.sladder === 1 ? '1 sladdet område' : `${u.sladder} sladdede områder`}</li>
              )}
              {u.beskaaret && <li>Det som er beskåret bort</li>}
              {u.skjult.map((del) => (
                <li key={del.id}>{beskriv(del)}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
