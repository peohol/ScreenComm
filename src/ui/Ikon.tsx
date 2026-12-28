const filer = import.meta.glob<string>('../design/ikoner/svg/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/**
 * Ikonene er appens egne filer og settes inn direkte, slik at fargene følger tilstanden. Knappen
 * rundt har den tilgjengelige teksten.
 */
export function Ikon({ navn, liten = false }: { navn: string; liten?: boolean }) {
  const svg = filer[`../design/ikoner/svg/${navn}.svg`];
  if (!svg) throw new Error(`Fant ikke ikonet ${navn}`);
  return (
    <span
      className={liten ? 'ikon ikon-liten' : 'ikon'}
      aria-hidden="true"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: egne filer fra bygget, aldri brukerdata
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
