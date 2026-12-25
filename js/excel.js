// Export Excel sans bibliothèque : un fichier .xlsx est un ZIP qui contient du XML.
import { taxesIncluses } from './lecture.js';

const TABLE_CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (octets) => (octets.reduce((c, o) => TABLE_CRC[(c ^ o) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

/** Construit un ZIP sans compression à partir de { nom: texte }. */
function zip(fichiers) {
  const enc = new TextEncoder();
  const morceaux = [], index = [];
  let position = 0;
  const entete = (signature, champs) => {
    const vue = new DataView(new ArrayBuffer(4 + champs.reduce((s, [t]) => s + t, 0)));
    vue.setUint32(0, signature, true);
    let p = 4;
    for (const [taille, v] of champs) { taille === 2 ? vue.setUint16(p, v, true) : vue.setUint32(p, v, true); p += taille; }
    return new Uint8Array(vue.buffer);
  };
  for (const [nom, texte] of Object.entries(fichiers)) {
    const n = enc.encode(nom), d = enc.encode(texte);
    // version, options, méthode, heure, date (1er janv. 1980), crc, tailles, longueurs
    const commun = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 33], [4, crc32(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    const local = entete(0x04034b50, commun);
    index.push(entete(0x02014b50, [[2, 20], ...commun, [2, 0], [2, 0], [2, 0], [4, 0], [4, position]]), n);
    morceaux.push(local, n, d);
    position += local.length + n.length + d.length;
  }
  const taille = index.reduce((s, o) => s + o.length, 0), nb = index.length / 2;
  return new Blob([...morceaux, ...index, entete(0x06054b50, [[2, 0], [2, 0], [2, nb], [2, nb], [4, taille], [4, position], [2, 0]])],
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const xml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const colonne = (i) => String.fromCharCode(65 + i);
const NOMS = { adapte: 'Transport adapté', reguliere: 'Course régulière', frais: 'Frais', client: 'Reçu du client', ignore: 'Non compté', 'a-classer': 'À classer' };
const TITRES = ['Date', 'Heure', 'Facture', 'Type', 'Référence', 'Brut', 'Avant taxes', 'TPS', 'TVQ', 'Frais Taxelco', 'Net', 'Reçu du client', 'Payé par Taxelco', 'Déclaré le'];

export function creerExcel(factures) {
  const lignes = factures.flatMap((f) => f.lignes.map((l) => ({ ...l, numero: f.numero }))).sort((a, b) => a.date.localeCompare(b.date));
  const donnees = lignes.map((l) => {
    const t = taxesIncluses(l.brut), net = l.brut - l.frais;
    return [l.date, l.heure ?? '', l.numero, NOMS[l.type], l.ref,
      ...[l.brut, t.avantTaxes, t.tps, t.tvq, l.frais, net, l.client, net - l.client].map((c) => c / 100), l.declareLe ?? ''];
  });
  const cellule = (v, i, r, style) => typeof v === 'number'
    ? `<c r="${colonne(i)}${r}" s="${style}"><v>${v}</v></c>`
    : `<c r="${colonne(i)}${r}" s="${style === 1 ? 0 : style}" t="inlineStr"><is><t>${xml(v)}</t></is></c>`;
  const rangee = (valeurs, r, style) => `<row r="${r}">${valeurs.map((v, i) => cellule(v, i, r, style)).join('')}</row>`;
  const fin = donnees.length + 1, rTotal = fin + 1;
  const totaux = donnees.length ? `<row r="${rTotal}"><c r="A${rTotal}" s="2" t="inlineStr"><is><t>Total</t></is></c>${
    [5, 6, 7, 8, 9, 10, 11, 12].map((i) => {
      const somme = donnees.reduce((s, d) => s + Math.round(d[i] * 100), 0) / 100;
      return `<c r="${colonne(i)}${rTotal}" s="3"><f>SUM(${colonne(i)}2:${colonne(i)}${fin})</f><v>${somme}</v></c>`;
    }).join('')}</row>` : '';
  const T = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const PR = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip({
    '[Content_Types].xml': `${T}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CT}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/></Types>`,
    '_rels/.rels': `${T}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${T}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="Courses" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${T}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${T}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${T}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="14" width="16" customWidth="1"/></cols><sheetData>${rangee(TITRES, 1, 2)}${donnees.map((d, i) => rangee(d, i + 2, 1)).join('')}${totaux}</sheetData></worksheet>`,
  });
}
