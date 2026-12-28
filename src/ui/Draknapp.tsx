import { type ComponentProps, useState } from 'react';
import { createPortal } from 'react-dom';
import { Meny, type Menygruppe } from './Meny';

/**
 * Et håndtak i dokumentet: dra for å flytte, eller trykk for de samme valgene i en meny. Dermed
 * trenger ingen å kunne dra for å få noe flyttet.
 */
export function Draknapp({
  navn,
  begynnDrag,
  velg,
  grupper,
  ...resten
}: {
  navn: string;
  begynnDrag: (start: PointerEvent) => void;
  /** Velger det håndtaket hører til. Kalles før menyen åpnes. */
  velg: () => void;
  grupper: () => readonly Menygruppe[];
} & Pick<ComponentProps<'button'>, 'className' | 'children'>) {
  const [apen, settApen] = useState<{ anker: HTMLElement; tastatur: boolean } | null>(null);
  return (
    <>
      <button
        {...resten}
        type="button"
        data-egne-hendelser=""
        aria-label={navn}
        aria-haspopup="menu"
        aria-expanded={!!apen}
        data-tips="Dra for å flytte, eller trykk for valg"
        // Uten dette mister dokumentet fokus før draget har begynt.
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button === 0) begynnDrag(e.nativeEvent);
        }}
        onClick={({ currentTarget: anker, detail }) => {
          velg();
          settApen(apen ? null : { anker, tastatur: detail === 0 });
        }}
      />
      {apen &&
        createPortal(
          <Meny
            anker={apen.anker}
            navn={navn}
            fokuser={apen.tastatur}
            grupper={grupper()}
            vedLukk={() => settApen(null)}
          />,
          document.body,
        )}
    </>
  );
}
