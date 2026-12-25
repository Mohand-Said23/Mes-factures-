// Construit une fausse facture, avec la même mise en page qu'un vrai PDF. Aucune donnée réelle.
export function factureFictive({ lignes, pied, numero = 'BILL000000001', date = '2026-03-05' }) {
  const m = [
    { page: 1, x: 30, y: 660, texte: 'Facture fournisseur' }, { page: 1, x: 235, y: 660, texte: numero },
    { page: 1, x: 30, y: 520, texte: 'Date de la facture :' }, { page: 1, x: 30, y: 505, texte: date },
  ];
  let y = 440;
  let page = 1;
  for (const [description, jour, montant] of lignes) {
    if (y < 80) { page++; y = 640; }
    m.push({ page, x: 33, y, texte: description }, { page, x: 410, y, texte: '1' }, { page, x: 450, y, texte: '9,99' },
      { page, x: 545, y, texte: montant }, { page, x: 575, y, texte: '$' });
    if (jour) m.push({ page, x: 33, y: y - 11.5, texte: `Date: ${jour}` });
    y -= 30;
  }
  y -= 20;
  for (const [nom, montant] of pied) { m.push({ page, x: 366, y, texte: nom }, { page, x: 545, y, texte: `${montant} $` }); y -= 16; }
  return m;
}

export const PTR = (ref, jour) => [`[PTR] Course - Transport adapté régulier [tx. Incl.] (${ref}_${jour} to STM1)`, `${jour} 00:00:00 MTQ exc.`];
