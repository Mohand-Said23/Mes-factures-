// Extrait le texte d'un PDF avec PDF.js (Mozilla), directement sur le téléphone.
import * as pdfjs from '../vendor/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;

export async function morceauxDuPdf(fichier) {
  const tache = pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()), verbosity: 0 });
  try {
    const pdf = await tache.promise;
    const morceaux = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const { items } = await (await pdf.getPage(page)).getTextContent();
      for (const i of items) morceaux.push({ page, x: i.transform[4], y: i.transform[5], texte: i.str });
    }
    return morceaux;
  } catch {
    throw new Error("Ce fichier n'est pas un PDF lisible.");
  } finally {
    await tache.destroy();
  }
}
