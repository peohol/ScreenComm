import { expect, it } from 'vitest';
import { nyttDokument, tomtAvsnitt } from './lag';
import { filnavn, visningstittel } from './tittel';

it('bruker tittelen, ellers første tekst, ellers «Uten tittel»', () => {
  const avsnitt = {
    ...tomtAvsnitt(),
    innhold: [{ tekst: 'Knappen\n' }, { tekst: 'er for liten' }],
  };
  const blokker = [tomtAvsnitt(), avsnitt];
  expect(visningstittel({ tittel: ' Innlogging ', blokker })).toBe('Innlogging');
  expect(visningstittel({ tittel: ' ', blokker })).toBe('Knappen er for liten');
  expect(visningstittel(nyttDokument())).toBe('Uten tittel');
});

it.each([
  ['Blåbær: øvelse/mål?', 'Blåbær øvelse mål.pdf'],
  ['../../etc', 'etc.pdf'],
  ['CON', 'Uten tittel.pdf'],
  [' ... ', 'Uten tittel.pdf'],
])('lager gyldig filnavn av %s', (tittel, ventet) => {
  expect(filnavn(tittel, 'pdf')).toBe(ventet);
});
