import test from 'node:test';
import assert from 'node:assert/strict';
import { enCents, taxesIncluses, lireFacture, classer } from '../js/lecture.js';
import { additionner, periode, deplacer, argent } from '../js/calculs.js';
import { creerCopie, lireCopie, fusionner } from '../js/stockage.js';
import { factureFictive, PTR } from './facture-fictive.js';

// 100,00 + 50,00 + 25,00 de brut, 17,00 de frais, 4,00 reçus du client
const base = {
  lignes: [
    [...PTR('ABC0001', '28/02/2026'), '100,00'],
    ['[FDSTRA] Frais de service - Transport adapté STM MTQ exc.', null, '-\u200b10,00'],
    ['[PERC] Perception STM (ABC0001_28/02/2026 to STM1)', '28/02/2026 00:00:00', '-4,00'],
    [...PTR('ABC0002', '02/03/2026'), '50,00'],
    ['[FDSTRA] Frais de service - Transport adapté STM MTQ exc.', null, '-5,00'],
    ['[INV] Course - Comptes corporatif [tx. Incl.] (111A to 222)', '03/03/2026 17:42:13', '25,00'],
    ['[FDSINV] Frais de service - Comptes corporatifs', null, '-2,00'],
  ],
  pied: [['Sous-total', '134,00'], ['TVQ TAXI 9.975%', '2,17'], ['TVQ STM 9.975%', '13,02'], ['TPS TAXI 5%', '1,09'], ['TPS STM 5%', '6,52'], ['Total', '154,00']],
};

test('lit les montants, même avec un espace invisible', () => {
  assert.equal(enCents('-\u200b19,14'), -1914);
  assert.equal(enCents('1\u00a0234,56 $'), 123456);
  assert.equal(enCents('TPS + TVQ'), null);
});

test('retrouve les taxes comprises', () => {
  assert.deepEqual(taxesIncluses(11498), { tps: 500, tvq: 998, avantTaxes: 10000 });
});

test('calcule brut, frais, net et perceptions', () => {
  const f = lireFacture(factureFictive(base));
  const t = additionner(f.lignes);
  assert.equal(f.numero, 'BILL000000001');
  assert.equal(f.date, '2026-03-05');
  assert.equal(f.ecart, 0);
  assert.equal(f.ecartTaxes, 0);
  assert.deepEqual([t.tournees, t.courses, t.adapte, t.regulier], [2, 1, 15000, 2500]);
  assert.deepEqual([t.brut, t.frais, t.net, t.client, t.paye], [17500, 1700, 15800, 400, 15400]);
});

test('chaque course garde sa propre date, son heure et ses frais', () => {
  const { lignes } = lireFacture(factureFictive(base));
  assert.deepEqual(lignes.map((l) => [l.date, l.heure, l.frais, l.client]),
    [['2026-02-28', null, 1000, 400], ['2026-03-02', null, 500, 0], ['2026-03-03', '17:42', 200, 0]]);
});

test('garde l’ordre des lignes sur plusieurs pages', () => {
  const lignes = Array.from({ length: 30 }, (_, i) => [...PTR(`ABC${i}`, '02/03/2026'), '10,00']);
  const f = lireFacture(factureFictive({ lignes, pied: [['Sous-total', '1,00'], ['Total', '300,00']] }));
  assert.equal(f.lignes.length, 30);
  assert.equal(f.ecart, 0);
});

test('signale une ligne inconnue au lieu de l’ignorer', () => {
  const f = lireFacture(factureFictive({
    lignes: [...base.lignes, ['[BONUS] Ajustement spécial', null, '12,00']], pied: [['Sous-total', '1,00'], ['Total', '166,00']],
  }));
  const inconnue = f.lignes.at(-1);
  assert.equal(inconnue.type, 'a-classer');
  assert.equal(f.ecart, 0);
  assert.equal(additionner(f.lignes).brut, 17500);
  assert.equal(classer(inconnue, 'reguliere').brut, 1200);
  assert.equal(classer({ ...inconnue, montant: -300 }, 'frais').frais, 300);
});

test('détecte un total qui ne correspond pas', () => {
  const f = lireFacture(factureFictive({ ...base, pied: [['Sous-total', '1,00'], ['Total', '155,00']] }));
  assert.equal(f.ecart, -100);
});

test('refuse un autre document', () => {
  assert.throws(() => lireFacture([{ page: 1, x: 0, y: 0, texte: 'Bonjour' }]), /pas une facture/);
});

test('périodes : semaine du lundi au dimanche, mois et déplacement', () => {
  assert.deepEqual(periode('semaine', '2026-11-01'), { du: '2026-10-26', au: '2026-11-01' });
  assert.deepEqual(periode('mois', '2028-02-10'), { du: '2028-02-01', au: '2028-02-29' });
  assert.equal(deplacer('mois', '2026-01-31', 1), '2026-02-01');
  assert.equal(deplacer('semaine', '2026-01-01', -1), '2025-12-28');
  assert.equal(argent(-123456789), '−1\u00a0234\u00a0567,89\u00a0$');
});

test('la copie se relit, et remet les déclarations sans doublon', () => {
  const f = lireFacture(factureFictive(base));
  const declaree = { ...f, lignes: f.lignes.map((l) => ({ ...l, declareLe: '2026-03-10' })) };
  const copie = lireCopie(creerCopie([declaree]));
  assert.deepEqual(copie, [declaree]);
  assert.deepEqual(fusionner(copie, []), [declaree]);
  assert.deepEqual(fusionner(copie, [f]), [declaree]);
  assert.deepEqual(fusionner(copie, [declaree]), []);
  assert.throws(() => lireCopie('{}'), /pas une copie/);
});
