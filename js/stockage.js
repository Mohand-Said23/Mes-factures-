// Stockage : les factures restent dans la base IndexedDB du téléphone.
const NOM = 'mes-factures';

function ouvrir() {
  return new Promise((ok, erreur) => {
    const demande = indexedDB.open(NOM, 1);
    demande.onupgradeneeded = () => demande.result.createObjectStore('factures', { keyPath: 'numero' });
    demande.onsuccess = () => ok(demande.result);
    demande.onerror = () => erreur(demande.error);
  });
}

async function operation(mode, action) {
  const base = await ouvrir();
  try {
    return await new Promise((ok, erreur) => {
      const transaction = base.transaction('factures', mode);
      const demande = action(transaction.objectStore('factures'));
      transaction.oncomplete = () => ok(demande?.result);
      transaction.onerror = transaction.onabort = () => erreur(transaction.error);
    });
  } finally {
    base.close();
  }
}

export const toutLire = () => operation('readonly', (s) => s.getAll());
/** Enregistre plusieurs factures d'un coup : tout passe, ou rien. */
export const enregistrer = (factures) => operation('readwrite', (s) => { factures.forEach((f) => s.put(f)); });
export const supprimer = (numero) => operation('readwrite', (s) => s.delete(numero));

// ---- Copie de sécurité ----

export const creerCopie = (factures) => JSON.stringify({ application: NOM, version: 1, factures }, null, 1);

const jour = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const TYPES = ['adapte', 'reguliere', 'frais', 'client', 'ignore', 'a-classer'];
const ligneValide = (l) => l && TYPES.includes(l.type) && jour(l.date) && (l.declareLe === null || jour(l.declareLe)) &&
  ['montant', 'brut', 'frais', 'client'].every((c) => Number.isInteger(l[c]));
const factureValide = (f) => f && /^BILL\d+$/.test(f.numero) && jour(f.date) &&
  ['total', 'ecart', 'ecartTaxes'].every((c) => Number.isInteger(f[c])) && Array.isArray(f.lignes) && f.lignes.every(ligneValide);

export function lireCopie(texte) {
  let copie;
  try { copie = JSON.parse(texte); } catch { copie = null; }
  if (copie?.application !== NOM || !Array.isArray(copie.factures) || !copie.factures.every(factureValide)) {
    throw new Error("Ce fichier n'est pas une copie de Mes factures.");
  }
  return copie.factures;
}

/**
 * Compare une copie au téléphone et retourne les factures à enregistrer :
 * celles qui manquent, et celles que la copie connaît comme déclarées (pour ne jamais déclarer deux fois).
 */
export function fusionner(copie, actuelles) {
  const connues = new Map(actuelles.map((f) => [f.numero, f]));
  return copie.flatMap((c) => {
    const f = connues.get(c.numero);
    if (!f) return [c];
    if (f.lignes.length !== c.lignes.length) return [];
    const lignes = f.lignes.map((l, i) => (!l.declareLe && c.lignes[i].declareLe ? { ...l, declareLe: c.lignes[i].declareLe } : l));
    return lignes.some((l, i) => l !== f.lignes[i]) ? [{ ...f, lignes }] : [];
  });
}
