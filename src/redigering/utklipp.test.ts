import { Fragment, Slice } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { type Sladd, sladderPerBilde } from '../geometri/synlighet';
import { testdokument } from '../test/testdokument';
import { tilNode } from './omforming';
import { filerIUtklipp, illustrasjonerI, Utklipp } from './utklipp';

/** Det `filerIUtklipp` bruker av en DataTransfer, som ikke finnes uten nettleser. */
const utklipp = (filer: File[], tekst = '') =>
  ({ files: filer, getData: () => tekst }) as unknown as DataTransfer;
const fil = (navn: string, type = 'image/png') => new File(['x'], navn, { type });
const navn = (filer: File[]) => filer.map((f) => f.name);

describe('filer i et utklipp', () => {
  it('velger det beste av flere formater, men beholder ekte filer', () => {
    const tiff = fil('image.tiff', 'image/tiff');
    expect(navn(filerIUtklipp(utklipp([tiff, fil('image.png')])))).toEqual(['image.png']);
    expect(navn(filerIUtklipp(utklipp([fil('a.png'), fil('a.jpg', 'image/jpeg')])))).toEqual([
      'a.png',
      'a.jpg',
    ]);
  });

  it('bruker filen når teksten bare er navnet, stien eller adressen', () => {
    for (const tekst of ['a b.png', '/Users/x/a b.png', 'C:\\bilder\\a b.png', 'https://x.no/a']) {
      expect(filerIUtklipp(utklipp([fil('a b.png')], tekst))).toHaveLength(1);
    }
  });

  it('bruker teksten når den er innholdet', () => {
    expect(filerIUtklipp(utklipp([fil('image.png')], 'Navn\tAntall\nKari\t3'))).toEqual([]);
  });
});

describe('illustrasjoner som settes inn på nytt', () => {
  // Begge illustrasjonene viser samme bilde, og bare den første har sladden.
  const doc = tilNode(testdokument);
  const kilde = new Utklipp({
    hentOriginal: async () => new Blob(['original']),
    sladder: (id) => sladderPerBilde(testdokument.blokker).get(id) ?? [],
  });
  const [medSladd, uten] = doc.children.filter((n) => n.type.name === 'illustrasjon');
  if (!medSladd || !uten) throw new Error('Testdokumentet mangler bildene');
  const kopier = (...noder: (typeof medSladd)[]) => {
    kilde.begynn();
    const lagNode = kilde.serializer.nodes.illustrasjon;
    const html = noder.map((n) => JSON.stringify(lagNode?.(n))).join();
    return { html, utsnitt: new Slice(Fragment.from(noder), 0, 0) };
  };

  it('tar med sladder som sto på en annen visning av bildet', async () => {
    const { originaler, medSladder } = kilde.hent(kopier(uten).utsnitt);
    // Noe annet kan kopieres mens originalen hentes.
    kilde.begynn();
    expect(await originaler()).toHaveLength(1);
    const [kopi] = illustrasjonerI(medSladder(() => []));
    expect(kopi?.objekter).toMatchObject([
      { type: 'sladd', rekt: { x: 100, y: 100, bredde: 300, hoyde: 80 } },
    ]);
  });

  it('tar med hver sladd én gang, og ikke dem dokumentet har fra før', () => {
    const { medSladder } = kilde.hent(kopier(medSladd, uten).utsnitt);
    const sladder = (finnes: Sladd[]) =>
      [...sladderPerBilde(illustrasjonerI(medSladder(() => finnes))).values()].flat();
    const [sladd, ...flere] = sladder([]);
    if (!sladd) throw new Error('Mangler sladden');
    expect(flere).toEqual([]);
    expect(sladder([sladd])).toEqual([]);
    expect(sladder([{ ...sladd, id: 'lik' }])).toEqual([]);
    // Er den flyttet etter at det ble kopiert, er det fortsatt den samme.
    expect(sladder([{ ...sladd, rekt: { ...sladd.rekt, x: 0 } }])).toEqual([]);
  });

  it('legger bare en referanse på utklippstavlen', () => {
    const { html } = kopier(medSladd);
    expect(html).toMatch(/^\["figure",\{"data-illustrasjon":"[0-9a-f-]{36}"\}\]$/);
  });
});
