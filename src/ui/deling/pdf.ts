import { etterlast } from '../etterlast';

/** PDF-koden er stor, og hentes i bakgrunnen etter oppstart. */
export const pdf = etterlast(() => import('../../deling/pdf'));
