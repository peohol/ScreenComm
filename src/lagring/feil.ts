export type Lagringsarsak =
  /** Kvoten er brukt opp. */
  | 'full'
  /** Nettleseren tillater ikke lagring, eller lageret svarer ikke. */
  | 'utilgjengelig'
  /** En nyere utgave av appen har tatt over lageret. */
  | 'nyere-app'
  /** En annen fane har lagret en nyere versjon. */
  | 'konflikt'
  /** Dokumentet er slettet for godt et annet sted, og finnes bare i denne fanen. */
  | 'slettet'
  /** Dokumentet bryter med skjemaet. Den forrige, gyldige versjonen er urørt. */
  | 'ugyldig';

/** Det brukeren får vite: hva som skjedde, og hva som kan gjøres. */
const MELDINGER: Record<Lagringsarsak, string> = {
  full: 'Nettleseren har ikke mer lagringsplass. Last ned en arbeidsfil, eller slett andre dokumenter for godt. Papirkurven tar også plass.',
  utilgjengelig:
    'Nettleseren lar ikke appen lagre. Arbeidet finnes bare i denne fanen. Last ned en arbeidsfil før du lukker den.',
  'nyere-app':
    'ScreenComm er oppdatert i en annen fane. Last ned en arbeidsfil, og last siden på nytt.',
  konflikt: 'Dokumentet er endret i en annen fane.',
  slettet: 'Dokumentet er slettet og finnes bare i denne fanen.',
  ugyldig:
    'Den siste endringen kan ikke lagres. Angre den, så lagres dokumentet igjen. Den forrige versjonen er trygg.',
};

export class Lagringsfeil extends Error {
  override name = 'Lagringsfeil';
  constructor(
    readonly arsak: Lagringsarsak,
    opphav?: unknown,
  ) {
    super(MELDINGER[arsak], { cause: opphav });
  }
}

export function somLagringsfeil(feil: unknown): Lagringsfeil {
  if (feil instanceof Lagringsfeil) return feil;
  const navn = (feil as { name?: string } | null)?.name;
  if (navn === 'QuotaExceededError') return new Lagringsfeil('full', feil);
  if (navn === 'VersionError') return new Lagringsfeil('nyere-app', feil);
  return new Lagringsfeil('utilgjengelig', feil);
}
