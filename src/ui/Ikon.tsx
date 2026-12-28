const filer = import.meta.glob<string>('../design/ikoner/svg/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const svg = new Map(
  Object.entries(filer).map(([sti, innhold]) => [sti.replace(/^.*\/|\.svg$/g, ''), innhold]),
);

/** Navnet er filnavnet i src/design/ikoner/svg/. Knappen rundt har den tilgjengelige teksten. */
export function Ikon({ navn, liten = false }: { navn: string; liten?: boolean }) {
  return (
    <span
      className={liten ? 'ikon ikon-liten' : 'ikon'}
      aria-hidden="true"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: egne SVG-filer fra bygget
      dangerouslySetInnerHTML={{ __html: svg.get(navn) ?? '' }}
    />
  );
}
