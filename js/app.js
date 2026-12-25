// Écrans et boutons. Les calculs sont dans calculs.js, la lecture dans lecture.js.
import { lireFacture, classer } from './lecture.js';
import { additionner, periode, deplacer, dansPeriode, nomPeriode, jourCourt, jourLong, versJour, argent } from './calculs.js';
import * as stockage from './stockage.js';
import { creerExcel } from './excel.js';

const ecran = document.querySelector('#ecran');
const message = document.querySelector('#message');
const aujourdhui = () => versJour(new Date());

let factures = [];
const etat = {
  vue: 'factures',            // factures | facture | sev | sauvegarde
  numero: null,               // facture ouverte
  mode: 'mois', jour: aujourdhui(), du: periode('mois', aujourdhui()).du, au: aujourdhui(),
  modeSev: 'mois', jourSev: aujourdhui(),
};

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const s = (n) => (Math.abs(n) > 1 ? 's' : '');
const toutesLignes = () => factures.flatMap((f) => f.lignes);
const revenu = (l) => l.type === 'adapte' || l.type === 'reguliere';
const compte = (t) => [t.tournees && `${t.tournees} tournée${s(t.tournees)} adaptée${s(t.tournees)}`, t.courses && `${t.courses} course${s(t.courses)} régulière${s(t.courses)}`].filter(Boolean).join(' · ') || 'Aucune course';

// ---- Petits morceaux d'écran ----

const rangee = (nom, cents, classe = '') => `<div class="rangee ${classe}"><span>${nom}</span><span>${argent(cents)}</span></div>`;
const taxes = (t) => rangee('Avant taxes', t.avantTaxes) + rangee('TPS', t.tps) + rangee('TVQ', t.tvq);
const duo = (t) => `<div class="duo"><div><span>Brut à déclarer</span><strong>${argent(t.brut)}</strong></div><div><span>Mon net</span><strong>${argent(t.net)}</strong></div></div>`;
const vedette = (titre, t) => `<section class="vedette"><p>${titre}</p>${duo(t)}<p>${compte(t)}</p></section>`;

const details = (t) => `
  <section class="carte"><h2>Mon brut</h2>
    ${rangee('Transport adapté', t.adapte)}${rangee('Courses régulières', t.regulier)}
    ${rangee('Brut, taxes incluses', t.brut, 'total')}${taxes(t)}
  </section>
  <section class="carte"><h2>Mon net</h2>
    ${rangee('Brut', t.brut)}${rangee('Frais Taxelco', -t.frais)}
    ${rangee('Mon net', t.net, 'total')}${rangee('Reçu des clients', t.client)}${rangee('Payé par Taxelco', t.paye)}
  </section>`;

const choix = (action, options, actif) => `<div class="choix">${options.map(([v, nom]) =>
  `<button type="button" data-action="${action}" data-valeur="${v}" aria-pressed="${v === actif}">${nom}</button>`).join('')}</div>`;

const fleches = (action, titre, sous = '') => `<div class="fleches">
  <button type="button" data-action="${action}" data-valeur="-1" aria-label="Période précédente">‹</button>
  <div><strong>${titre}</strong>${sous && `<span>${sous}</span>`}</div>
  <button type="button" data-action="${action}" data-valeur="1" aria-label="Période suivante">›</button></div>`;

function etiquette(f) {
  if (f.lignes.some((l) => l.type === 'a-classer')) return '<span class="etiquette alerte">À classer</span>';
  if (f.ecart) return '<span class="etiquette alerte">À vérifier</span>';
  const r = f.lignes.filter(revenu), faits = r.filter((l) => l.declareLe).length;
  if (r.length && faits === r.length) return '<span class="etiquette fait">Déclarée</span>';
  return `<span class="etiquette">${faits ? 'En partie déclarée' : 'À déclarer'}</span>`;
}

// ---- Écrans ----

function vueFactures() {
  const p = etat.mode === 'dates' ? { du: etat.du, au: etat.au } : periode(etat.mode, etat.jour);
  const liste = factures.filter((f) => dansPeriode(f.lignes, p).length).sort((a, b) => b.date.localeCompare(a.date) || b.numero.localeCompare(a.numero));
  const t = additionner(dansPeriode(toutesLignes(), p));
  const nom = nomPeriode(etat.mode, p);
  const selecteur = etat.mode === 'dates'
    ? `<div class="dates"><label>Du <input type="date" data-champ="du" value="${etat.du}"></label><label>Au <input type="date" data-champ="au" value="${etat.au}"></label></div>`
    : fleches('deplacer', nom);
  return `<h1>Mes factures</h1>
    ${choix('mode', [['semaine', 'Semaine'], ['mois', 'Mois'], ['annee', 'Année'], ['dates', 'Dates']], etat.mode)}
    ${selecteur}
    ${factures.length ? vedette(nom, t) : ''}
    <label class="bouton principal">Ajouter des PDF<input type="file" accept="application/pdf,.pdf" multiple data-fichiers="pdf"></label>
    ${!factures.length ? '<p class="vide">Ajoute tes factures Taxelco en PDF. Elles sont lues sur ton téléphone et rien n’est envoyé en ligne.</p>'
    : liste.length ? `<section class="carte liste">${liste.map((f) => {
      const x = additionner(f.lignes);
      return `<button type="button" data-action="ouvrir" data-valeur="${esc(f.numero)}"><span><strong>${jourLong(f.date)}</strong><small>${compte(x)}</small></span><span><strong>${argent(x.brut)}</strong>${etiquette(f)}</span></button>`;
    }).join('')}</section>${details(t)}` : '<p class="vide">Aucune facture pour cette période.</p>'}`;
}

function vueFacture() {
  const f = factures.find((x) => x.numero === etat.numero);
  if (!f) { etat.vue = 'factures'; return vueFactures(); }
  const t = additionner(f.lignes);
  const jours = f.lignes.map((l) => l.date).sort();
  const liste = (type) => f.lignes.filter((l) => l.type === type).sort((a, b) => (a.date + (a.heure ?? '')).localeCompare(b.date + (b.heure ?? '')));
  const bloc = (titre, lignes) => lignes.length ? `<h2>${titre}</h2><section class="carte liste">${lignes.map((l) => `<div><span><strong>${jourCourt(l.date)}${l.heure ? ` à ${l.heure.replace(':', ' h ')}` : ''}${l.type === 'adapte' ? ` · ${esc(l.ref)}` : ''}</strong>
    <small>${[/corporatif/i.test(l.description) && 'Compte corporatif', `Frais ${argent(l.frais)}`, l.client && `Reçu du client ${argent(l.client)}`, l.declareLe && `Déclarée le ${jourCourt(l.declareLe)}`].filter(Boolean).join(' · ')}</small></span><span><strong>${argent(l.brut)}</strong></span></div>`).join('')}</section>` : '';
  const inconnues = f.lignes.map((l, i) => [l, i]).filter(([l]) => l.inconnue);
  const options = [['a-classer', 'Choisir…'], ['adapte', 'Transport adapté'], ['reguliere', 'Course régulière'], ['frais', 'Frais Taxelco'], ['client', 'Reçu du client'], ['ignore', 'Ne pas compter']];
  return `<button type="button" class="retour" data-action="vue" data-valeur="factures">‹ Factures</button>
    <div><h1>${jourLong(f.date)}</h1><p class="gris">${esc(f.numero)}</p></div>
    ${vedette(jours[0] === jours.at(-1) ? jourLong(jours[0]) : `${jourCourt(jours[0])} au ${jourCourt(jours.at(-1))}`, t)}
    ${f.ecart ? `<p class="avis alerte"><strong>À vérifier.</strong> Le calcul et le total de la facture (${argent(f.total)}) ont un écart de ${argent(Math.abs(f.ecart))}. Ne déclare pas cette facture sans la comparer au PDF.</p>`
    : `<p class="avis"><strong>Total vérifié.</strong> Le calcul est égal au total de la facture : ${argent(f.total)}.</p>`}
    ${f.ecartTaxes > 5 ? '<p class="avis alerte"><strong>Taxes à vérifier.</strong> La TPS et la TVQ calculées ne sont pas celles inscrites sur la facture.</p>' : ''}
    ${inconnues.length ? `<h2>Lignes à classer</h2><section class="carte">${inconnues.map(([l, i]) => `<label class="classement"><span>${esc(l.description || l.code)} · ${argent(l.montant)}</span><select data-ligne="${i}" ${l.declareLe ? 'disabled' : ''}>${options.map(([v, nom]) => `<option value="${v}" ${v === l.type ? 'selected' : ''}>${nom}</option>`).join('')}</select></label>`).join('')}</section>` : ''}
    ${details(t)}${bloc('Tournées adaptées', liste('adapte'))}${bloc('Courses régulières', liste('reguliere'))}
    <button type="button" class="bouton danger" data-action="supprimer">Supprimer cette facture</button>`;
}

/** Lignes montrées à l'écran SEV : ce qui reste à déclarer, sinon ce qui est déjà déclaré. */
function lignesSev() {
  const p = periode(etat.modeSev, etat.jourSev);
  const lignes = dansPeriode(toutesLignes(), p).filter(revenu);
  const reste = lignes.filter((l) => !l.declareLe);
  return { p, reste, faites: lignes.filter((l) => l.declareLe), montrees: reste.length ? reste : lignes };
}

function vueSev() {
  const { p, reste, faites, montrees } = lignesSev();
  const carte = (titre, type, nom) => {
    const l = montrees.filter((x) => x.type === type);
    if (!l.length) return '';
    const t = additionner(l), jours = l.map((x) => x.date).sort();
    return `<section class="carte sev"><div class="entete"><h2>${titre}</h2><strong>${l.length} ${nom}${s(l.length)}</strong></div>
      ${duo(t)}<div class="groupe">${taxes(t)}</div>
      <div class="groupe">${rangee('Frais Taxelco', -t.frais)}${t.client ? rangee('Reçu des clients', t.client) : ''}${rangee('Payé par Taxelco', t.paye)}</div>
      <div class="groupe"><div class="rangee"><span>Première ${nom}</span><span>${jourCourt(jours[0])}</span></div><div class="rangee"><span>Dernière ${nom}</span><span>${jourCourt(jours.at(-1))}</span></div></div></section>`;
  };
  const dates = [...new Set(faites.map((l) => l.declareLe))].sort();
  const statut = !montrees.length ? 'Rien à déclarer' : !reste.length ? `Déclaré le ${jourCourt(dates.at(-1))}` : faites.length ? 'Nouveau, pas encore déclaré' : 'Pas encore déclaré';
  const suspectes = factures.filter((f) => (f.ecart || f.lignes.some((l) => l.type === 'a-classer')) && dansPeriode(f.lignes, p).length).length;
  return `<h1>À déclarer au SEV</h1>
    ${choix('modeSev', [['semaine', 'Semaine'], ['mois', 'Mois']], etat.modeSev)}
    ${fleches('deplacerSev', nomPeriode(etat.modeSev, p), statut)}
    ${suspectes ? `<p class="avis alerte"><strong>${suspectes} facture${s(suspectes)} à vérifier</strong> dans cette période. Ouvre l'onglet Factures avant de déclarer.</p>` : ''}
    ${reste.length && faites.length ? `<p class="avis">Ces montants sont seulement les nouvelles courses. ${faites.length} autre${s(faites.length)} de cette période ${faites.length > 1 ? 'sont déjà déclarées' : 'est déjà déclarée'}.</p>` : ''}
    ${carte('Transport adapté', 'adapte', 'tournée')}${carte('Courses régulières', 'reguliere', 'course')}
    ${reste.length ? '<button type="button" class="bouton principal" data-action="declarer">Marquer comme déclaré</button>' : ''}
    ${!reste.length && faites.length ? '<button type="button" class="bouton" data-action="annulerDeclaration">Annuler la déclaration</button>' : ''}
    ${!montrees.length ? '<p class="vide">Aucune course dans cette période.</p>' : ''}`;
}

function vueSauvegarde() {
  let derniere = null;
  try { derniere = JSON.parse(localStorage.getItem('derniere-copie')); } catch { /* aucune copie connue */ }
  const statut = !derniere ? 'Aucune copie faite pour le moment' : `Dernière copie : ${jourLong(derniere.jour)}`;
  const n = factures.length;
  return `<h1>Sauvegarde</h1>
    <section class="carte aere"><p><strong>${n} facture${s(n)} sur cet appareil.</strong> Garde une copie dans iCloud ou Google Drive : si tu perds ton téléphone, tu pourras tout remettre.</p>
      <p class="avis ${derniere && !derniere.modifie ? '' : 'alerte'}">${statut}${derniere?.modifie ? '. Des changements ne sont pas encore dans la copie.' : ''}</p>
      <button type="button" class="bouton principal" data-action="copier" ${n ? '' : 'disabled'}>Sauvegarder une copie</button>
      <label class="bouton">Remettre une copie<input type="file" accept=".json,application/json" data-fichiers="copie"></label></section>
    <section class="carte aere"><p><strong>Excel.</strong> Une ligne par tournée et par course, avec tous les détails.</p>
      <button type="button" class="bouton" data-action="excel" ${n ? '' : 'disabled'}>Exporter vers Excel</button></section>
    <p class="gris">Tes factures restent sur ton téléphone. Rien n'est envoyé en ligne.</p>`;
}

function afficher(haut = false) {
  ecran.innerHTML = { factures: vueFactures, facture: vueFacture, sev: vueSev, sauvegarde: vueSauvegarde }[etat.vue]();
  const onglet = etat.vue === 'facture' ? 'factures' : etat.vue;
  document.querySelectorAll('nav button').forEach((b) => b.toggleAttribute('aria-current', b.dataset.valeur === onglet));
  if (haut) scrollTo(0, 0);
}

let minuterie;
function dire(texte, erreur = false) {
  message.textContent = texte;
  message.className = erreur ? 'visible erreur' : 'visible';
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { message.className = ''; }, erreur ? 9000 : 5000);
}

// ---- Actions ----

async function sauver(modifiees) {
  await stockage.enregistrer(modifiees);
  await recharger();
}

async function recharger() {
  factures = await stockage.toutLire();
  try {
    const c = JSON.parse(localStorage.getItem('derniere-copie'));
    if (c) localStorage.setItem('derniere-copie', JSON.stringify({ ...c, modifie: true }));
  } catch { /* sans importance */ }
}

async function ajouterPdf(fichiers) {
  dire('Lecture en cours…');
  const { morceauxDuPdf } = await import('./pdf.js');
  const nouvelles = [], doublons = [], erreurs = [];
  for (const fichier of fichiers) {
    try {
      const f = lireFacture(await morceauxDuPdf(fichier));
      if ([...factures, ...nouvelles].some((x) => x.numero === f.numero)) doublons.push(f);
      else nouvelles.push(f);
    } catch (e) {
      erreurs.push(`${fichier.name} : ${e.message}`);
    }
  }
  if (nouvelles.length) {
    await sauver(nouvelles);
    navigator.storage?.persist?.();
    const recente = nouvelles.reduce((a, b) => (a.date > b.date ? a : b));
    if (etat.mode === 'dates') etat.mode = 'mois';
    etat.jour = recente.date;
    if (nouvelles.length === 1) Object.assign(etat, { vue: 'facture', numero: recente.numero });
  }
  afficher(true);
  dire([
    nouvelles.length && `${nouvelles.length} facture${s(nouvelles.length)} ajoutée${s(nouvelles.length)}.`,
    doublons.length && `${doublons.length} déjà présente${s(doublons.length)}, pas ajoutée${s(doublons.length)}.`,
    ...erreurs,
  ].filter(Boolean).join(' '), erreurs.length > 0);
}

async function remettreCopie([fichier]) {
  const ajouts = stockage.fusionner(stockage.lireCopie(await fichier.text()), factures);
  if (ajouts.length) await sauver(ajouts);
  afficher();
  dire(ajouts.length ? `${ajouts.length} facture${s(ajouts.length)} remise${s(ajouts.length)}.` : 'Tout est déjà à jour sur ton téléphone.');
}

/** Feuille de partage de l'iPhone si possible, sinon téléchargement. Retourne false si annulé. */
async function partager(blob, nom) {
  const fichier = new File([blob], nom, { type: blob.type });
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return true; } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const lien = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: nom });
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
  return true;
}

/** Applique une date de déclaration (ou null) aux lignes choisies. */
async function marquer(lignes, date) {
  const choisies = new Set(lignes);
  const modifiees = factures.filter((f) => f.lignes.some((l) => choisies.has(l)))
    .map((f) => ({ ...f, lignes: f.lignes.map((l) => (choisies.has(l) ? { ...l, declareLe: date } : l)) }));
  await sauver(modifiees);
  afficher();
}

const actions = {
  vue(v) {
    etat.vue = v;
    if (v === 'sev') { // ouvrir sur la plus ancienne période non déclarée
      const reste = toutesLignes().filter((l) => revenu(l) && !l.declareLe).map((l) => l.date).sort();
      if (reste.length) etat.jourSev = reste[0];
    }
    afficher(true);
  },
  mode(v) { etat.mode = v; afficher(); },
  deplacer(v) { etat.jour = deplacer(etat.mode, etat.jour, Number(v)); afficher(); },
  modeSev(v) { etat.modeSev = v; afficher(); },
  deplacerSev(v) { etat.jourSev = deplacer(etat.modeSev, etat.jourSev, Number(v)); afficher(); },
  ouvrir(v) { Object.assign(etat, { vue: 'facture', numero: v }); afficher(true); },
  async supprimer() {
    if (!confirm('Supprimer cette facture ? Tu devras rajouter le PDF pour la revoir.')) return;
    await stockage.supprimer(etat.numero);
    await recharger();
    etat.vue = 'factures';
    afficher(true);
    dire('Facture supprimée.');
  },
  async declarer() {
    await marquer(lignesSev().reste, aujourdhui());
    dire('Marqué comme déclaré.');
  },
  async annulerDeclaration() {
    if (!confirm('Remettre ces courses à « pas encore déclaré » ?')) return;
    await marquer(lignesSev().faites, null);
  },
  async copier() {
    const blob = new Blob([stockage.creerCopie(factures)], { type: 'application/json' });
    if (!await partager(blob, `mes-factures-${aujourdhui()}.json`)) return;
    localStorage.setItem('derniere-copie', JSON.stringify({ jour: aujourdhui(), modifie: false }));
    afficher();
  },
  excel: () => partager(creerExcel(factures), `mes-factures-${aujourdhui()}.xlsx`),
};

const essayer = async (action) => {
  try { await action(); } catch (e) { console.error(e); dire(e.message || 'Une erreur est survenue.', true); }
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (b) essayer(() => actions[b.dataset.action](b.dataset.valeur));
});

document.addEventListener('change', (e) => {
  const c = e.target;
  if (c.dataset.fichiers) {
    const fichiers = [...c.files];
    c.value = '';
    if (fichiers.length) essayer(() => (c.dataset.fichiers === 'pdf' ? ajouterPdf : remettreCopie)(fichiers));
  } else if (c.dataset.champ && c.value) {
    etat[c.dataset.champ] = c.value;
    if (etat.du > etat.au) etat[c.dataset.champ === 'du' ? 'au' : 'du'] = c.value;
    afficher();
  } else if (c.dataset.ligne) {
    const f = factures.find((x) => x.numero === etat.numero);
    essayer(async () => {
      await sauver([{ ...f, lignes: f.lignes.map((l, i) => (i === Number(c.dataset.ligne) ? classer(l, c.value) : l)) }]);
      afficher();
    });
  }
});

// ---- Démarrage ----

essayer(async () => {
  factures = await stockage.toutLire();
  const derniere = factures.map((f) => f.date).sort().at(-1);
  if (derniere) etat.jour = derniere;
  afficher();
});
navigator.serviceWorker?.register('sw.js').catch(() => { /* l'application marche aussi sans mode hors ligne */ });
