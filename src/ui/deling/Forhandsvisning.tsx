import { type Ref, useEffect, useMemo, useRef } from 'react';
import { lagMarkdown } from '../../deling/markdown';
import { bildefilnavn, bildeoppsett } from '../../deling/png';
import { Forhandsbilde } from './Forhandsbilde';
import type { Delingsvalg, Format } from './formater';

interface Visningsegenskaper extends Delingsvalg {
  velgBilde: (id: string) => void;
  /** Teksten som kan kopieres for hånd hvis nettleseren avviser kopieringen. */
  tekstfelt: Ref<HTMLTextAreaElement>;
  visFeil: (feil: unknown) => void;
}

/** Viser det som blir delt, laget av de samme funksjonene som lager filene. */
export function Forhandsvisning({ format, ...valg }: Visningsegenskaper & { format: Format }) {
  switch (format.id) {
    case 'pdf':
      return <Ark {...valg} />;
    case 'prompt':
      return <Tekstvisning ref={valg.tekstfelt} navn="Prompt" tekst={valg.prompt} />;
    case 'markdown':
      return <Markdown {...valg} />;
    case 'png':
      return <Bildevalg {...valg} />;
  }
}

function Ark({ grunnlag, maaler, visFeil }: Visningsegenskaper) {
  const { ark } = grunnlag.ombryting;
  return ark.map((a, i) => (
    <Forhandsbilde
      key={`${a.start.blokk}-${a.start.kommentarId}-${a.start.tegn}`}
      innhold={a}
      navn={`Side ${i + 1} av ${ark.length}`}
      {...{ grunnlag, maaler, visFeil }}
    />
  ));
}

function Tekstvisning({
  navn,
  tekst,
  ref,
}: {
  navn: string;
  tekst: string;
  ref?: Ref<HTMLTextAreaElement>;
}) {
  return (
    <textarea
      ref={ref}
      className="eksport-tekst"
      aria-label={navn}
      readOnly
      spellCheck={false}
      value={tekst}
    />
  );
}

const useBilder = (
  { grunnlag, maaler }: Visningsegenskaper,
  form: Parameters<typeof bildeoppsett>[3],
) =>
  useMemo(
    () =>
      [...grunnlag.numre.bilder].map(([id, nummer]) => ({
        id,
        navn: `Bilde ${nummer}`,
        innhold: bildeoppsett(grunnlag, id, maaler, form),
      })),
    [grunnlag, maaler, form],
  );

function Markdown(egenskaper: Visningsegenskaper) {
  const { grunnlag, maaler, visFeil } = egenskaper;
  const tekst = useMemo(() => lagMarkdown(grunnlag), [grunnlag]);
  const bilder = useBilder(egenskaper, 'uten forklaring');
  return (
    <>
      <Tekstvisning navn="Markdown" tekst={tekst} />
      {bilder.map(({ id, navn, innhold }) => (
        <figure key={id} className="eksport-bilde">
          <figcaption>{bildefilnavn(id, grunnlag.numre)}</figcaption>
          <Forhandsbilde {...{ innhold, navn, grunnlag, maaler, visFeil }} />
        </figure>
      ))}
    </>
  );
}

/** Hvert bilde er et valg, og viser nøyaktig den filen mottakeren får. */
function Bildevalg(egenskaper: Visningsegenskaper) {
  const { grunnlag, maaler, bildeId, velgBilde, visFeil } = egenskaper;
  const bilder = useBilder(egenskaper, 'med forklaring');
  const valgt = useRef<HTMLLabelElement>(null);
  useEffect(() => {
    valgt.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  return bilder.map(({ id, navn, innhold }) => (
    <label key={id} ref={id === bildeId ? valgt : undefined} className="eksport-bilde">
      <span>
        <input type="radio" name="bilde" checked={id === bildeId} onChange={() => velgBilde(id)} />
        {navn}
      </span>
      <Forhandsbilde {...{ innhold, navn, grunnlag, maaler, visFeil }} />
    </label>
  ));
}
