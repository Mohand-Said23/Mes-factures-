// Lecture d'une facture : transforme le texte du PDF en données.
// Ce fichier ne touche ni à l'écran ni au stockage, donc il se teste facilement.
// Tous les montants sont en cents (nombres entiers) pour éviter les erreurs d'arrondi.

const TPS = 0.05;
const TVQ = 0.09975;

/** « -1 234,56 $ » → -123456 (cents). Retourne null si ce n'est pas un montant. */
export function enCents(texte) {
  const net = texte.replace(/[\s\u00a0\u202f\u200b$]/g, '').replace(/[−‐‑–]/g, '-');
  const m = /^(-?)(\d+),(\d{2})$/.exec(net);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number(m[3]);
  return m[1] ? -cents : cents;
}

/** Retrouve les taxes comprises dans un montant taxes incluses. */
export function taxesIncluses(brut) {
  const base = brut / (1 + TPS + TVQ);
  const tps = Math.round(base * TPS);
  const tvq = Math.round(base * TVQ);
  return { tps, tvq, avantTaxes: brut - tps - tvq };
}

/** Regroupe les morceaux de texte { page, x, y, texte } en rangées, de haut en bas. */
export function enRangees(morceaux) {
  const tries = [...morceaux].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const rangees = [];
  for (const m of tries) {
    const derniere = rangees.at(-1);
    if (derniere && derniere.page === m.page && Math.abs(derniere.y - m.y) < 3) derniere.cellules.push(m);
    else rangees.push({ page: m.page, y: m.y, cellules: [m] });
  }
  return rangees.map((r) => {
    const cellules = r.cellules.sort((a, b) => a.x - b.x).map((c) => c.texte.trim());
    return { cellules, texte: cellules.join(' ') };
  });
}

/** Le montant d'une rangée est toujours le dernier nombre à droite. */
function dernierMontant(cellules) {
  for (let i = cellules.length - 1; i >= 0; i--) {
    const cents = enCents(cellules[i]);
    if (cents !== null) return cents;
  }
  return null;
}

/** Décide ce qu'est une ligne à partir de son code et de sa description. */
function nature(code, description) {
  if (code === 'PERC') return 'client';
  if (code.startsWith('FDS') || /^frais de service/i.test(description)) return 'frais';
  if (/^course/i.test(description)) return /transport adapté/i.test(description) ? 'adapte' : 'reguliere';
  return 'a-classer';
}

/** Donne un type à une ligne : range son montant dans la bonne colonne. */
export function classer(ligne, type) {
  return {
    ...ligne,
    type,
    brut: type === 'adapte' || type === 'reguliere' ? ligne.montant : 0,
    frais: type === 'frais' ? -ligne.montant : 0,
    client: type === 'client' ? -ligne.montant : 0,
  };
}

/** Lit les lignes [CODE] du tableau et la date écrite sous chacune. */
function lireLignes(rangees) {
  const lignes = [];
  for (const { cellules, texte } of rangees) {
    if (/^Sous-total/i.test(texte)) break;
    const debut = /^\[([A-Z]+)\]\s*(.*)$/.exec(cellules[0]);
    if (debut) {
      const reference = /\(([^)]+?) to [^)]*\)/.exec(debut[2]);
      lignes.push({
        code: debut[1],
        description: debut[2].replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*\[tx\. Incl\.\]/i, ''),
        cle: reference ? reference[1] : null,
        montant: dernierMontant(cellules.slice(1)),
        date: null,
        heure: null,
      });
      continue;
    }
    const date = /^Date:\s*(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}))?/.exec(texte);
    if (date && lignes.length) {
      lignes.at(-1).date = `${date[3]}-${date[2]}-${date[1]}`;
      lignes.at(-1).heure = date[4] && date[4] !== '00:00' ? date[4] : null;
    }
  }
  return lignes;
}

/** Lit le bas de la facture : { 'total': 75236, 'tps stm': 3550, … } */
function lirePied(rangees) {
  const pied = {};
  const debut = rangees.findIndex((r) => /^Sous-total/i.test(r.texte));
  if (debut < 0) return pied;
  for (const { cellules, texte } of rangees.slice(debut)) {
    const nom = /^(Sous-total|Total(?!\w)|TPS STM|TVQ STM|TPS TAXI|TVQ TAXI)/i.exec(texte);
    const montant = dernierMontant(cellules);
    if (nom && montant !== null) pied[nom[1].toLowerCase()] ??= montant;
  }
  return pied;
}

/** Transforme tous les morceaux de texte d'un PDF en une facture. */
export function lireFacture(morceaux) {
  const rangees = enRangees(morceaux.filter((m) => m.texte.trim()));
  const numero = /\bBILL\d+\b/.exec(rangees.map((r) => r.texte).join('\n'))?.[0];
  const lues = lireLignes(rangees);
  const pied = lirePied(rangees);
  if (!numero || !lues.length || pied.total === undefined) {
    throw new Error("Ce PDF n'est pas une facture fournisseur reconnue.");
  }
  if (lues.some((l) => l.montant === null)) {
    throw new Error("Un montant n'a pas pu être lu dans cette facture.");
  }

  const iDate = rangees.findIndex((r) => /^Date de la facture/i.test(r.texte));
  const date = rangees.slice(iDate + 1).flatMap((r) => r.cellules).find((c) => /^\d{4}-\d{2}-\d{2}$/.test(c));
  if (iDate < 0 || !date) throw new Error("La date de la facture est introuvable.");

  // Chaque frais suit sa course dans la facture. Une perception porte la même référence que sa tournée.
  const lignes = [];
  let course = null;
  for (const l of lues) {
    const type = nature(l.code, l.description);
    if (type === 'adapte' || type === 'reguliere') {
      course = { ...classer(l, type), ref: (l.cle ?? '').split('_')[0], date: l.date ?? date, declareLe: null };
      lignes.push(course);
      continue;
    }
    const cible = type === 'client' ? lignes.find((c) => c.cle && c.cle === l.cle) : type === 'frais' ? course : null;
    if (cible) {
      cible[type] -= l.montant;
    } else {
      lignes.push({ ...classer(l, 'a-classer'), inconnue: true, ref: l.code, date: l.date ?? course?.date ?? date, declareLe: null });
    }
  }

  // Deux contrôles : le total de la facture et les taxes indiquées en bas.
  const calcule = lues.reduce((s, l) => s + l.montant, 0);
  const taxes = (type, taxe) => lignes.filter((l) => l.type === type).reduce((s, l) => s + taxesIncluses(l.brut)[taxe], 0);
  const ecartTaxes =
    Math.abs(taxes('adapte', 'tps') - (pied['tps stm'] ?? 0)) +
    Math.abs(taxes('adapte', 'tvq') - (pied['tvq stm'] ?? 0)) +
    Math.abs(taxes('reguliere', 'tps') - (pied['tps taxi'] ?? 0)) +
    Math.abs(taxes('reguliere', 'tvq') - (pied['tvq taxi'] ?? 0));

  return { numero, date, lignes, total: pied.total, ecart: calcule - pied.total, ecartTaxes };
}
