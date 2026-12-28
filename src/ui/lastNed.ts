export function lastNed(fil: Blob, navn: string): void {
  const adresse = URL.createObjectURL(fil);
  const lenke = document.createElement('a');
  lenke.href = adresse;
  lenke.download = navn;
  lenke.click();
  // Nettleseren trenger adressen til den har begynt å lese filen.
  setTimeout(() => URL.revokeObjectURL(adresse), 60_000);
}
