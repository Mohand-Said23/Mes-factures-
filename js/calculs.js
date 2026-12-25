// Calculs : totaux et périodes. Aucune dépendance à l'écran.
import { taxesIncluses } from './lecture.js';

/** Additionne une liste de lignes. Net = brut − frais. */
export function additionner(lignes) {
  const t = { tournees: 0, courses: 0, adapte: 0, regulier: 0, brut: 0, avantTaxes: 0, tps: 0, tvq: 0, frais: 0, net: 0, client: 0, paye: 0 };
  for (const l of lignes) {
    if (l.type === 'adapte') { t.tournees++; t.adapte += l.brut; }
    if (l.type === 'reguliere') { t.courses++; t.regulier += l.brut; }
    const { tps, tvq, avantTaxes } = taxesIncluses(l.brut);
    t.brut += l.brut;
    t.tps += tps;
    t.tvq += tvq;
    t.avantTaxes += avantTaxes;
    t.frais += l.frais;
    t.client += l.client;
  }
  t.net = t.brut - t.frais;
  t.paye = t.net - t.client;
  return t;
}

// Les dates sont des textes « 2026-09-17 » : elles se comparent et se trient directement.
const versDate = (jour) => { const [a, m, j] = jour.split('-').map(Number); return new Date(a, m - 1, j); };
export const versJour = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Début et fin de la semaine (lundi à dimanche), du mois ou de l'année qui contient un jour. */
export function periode(mode, jour) {
  const d = versDate(jour);
  const [a, m, j] = [d.getFullYear(), d.getMonth(), d.getDate()];
  if (mode === 'semaine') {
    const lundi = j - ((d.getDay() + 6) % 7);
    return { du: versJour(new Date(a, m, lundi)), au: versJour(new Date(a, m, lundi + 6)) };
  }
  if (mode === 'mois') return { du: versJour(new Date(a, m, 1)), au: versJour(new Date(a, m + 1, 0)) };
  return { du: `${a}-01-01`, au: `${a}-12-31` };
}

/** Un jour de la période précédente (-1) ou suivante (+1). */
export function deplacer(mode, jour, sens) {
  const { du, au } = periode(mode, jour);
  const d = versDate(sens < 0 ? du : au);
  d.setDate(d.getDate() + sens);
  return versJour(d);
}

export const dansPeriode = (lignes, { du, au }) => lignes.filter((l) => l.date >= du && l.date <= au);

const format = (jour, options) => new Intl.DateTimeFormat('fr-CA', options).format(versDate(jour));
export const jourCourt = (jour) => format(jour, { day: 'numeric', month: 'short' });
export const jourLong = (jour) => format(jour, { day: 'numeric', month: 'long', year: 'numeric' });

export function nomPeriode(mode, { du, au }) {
  if (mode === 'annee') return `Année ${du.slice(0, 4)}`;
  if (mode === 'mois') { const n = format(du, { month: 'long', year: 'numeric' }); return n[0].toUpperCase() + n.slice(1); }
  return `${jourCourt(du)} au ${jourCourt(au)} ${au.slice(0, 4)}`;
}

/** 123456 → « 1 234,56 $ » */
export function argent(cents) {
  const [entier, dec] = (Math.abs(cents) / 100).toFixed(2).split('.');
  return `${cents < 0 ? '−' : ''}${entier.replace(/\B(?=(\d{3})+$)/g, '\u00a0')},${dec}\u00a0$`;
}
