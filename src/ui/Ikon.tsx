const filer = import.meta.glob<string>('../design/ikoner/svg/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Ikonene er appens egne filer og settes inn direkte, slik at fargene følger tilstanden. */
export function Ikon({ navn }: { navn: string }) {
  const svg = filer[`../design/ikoner/svg/${navn}.svg`];
  if (!svg) throw new Error(`Fant ikke ikonet ${navn}`);
  // biome-ignore lint/security/noDangerouslySetInnerHtml: egne filer fra bygget, aldri brukerdata
  return <span className="ikon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}
