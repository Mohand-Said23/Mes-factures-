# Mes factures

Application web pour iPhone qui lit les factures PDF d'un chauffeur de taxi et calcule le brut à déclarer, les frais et le net.

**Le problème.** Chaque facture mélange des tournées de transport adapté, des courses régulières, des frais et des perceptions. Pour déclarer ses revenus dans le système d'enregistrement des ventes (SEV), il faut additionner tout ça à la main.

**La solution.** On ajoute les PDF, et l'application donne les totaux par semaine, mois, année ou dates choisies. Elle retient aussi ce qui a déjà été déclaré.

## L'essayer

Ouvrir l'application, puis ajouter [`exemples/facture-fictive.pdf`](exemples/facture-fictive.pdf) (données inventées).

Sur iPhone : ouvrir dans Safari, puis **Partager → Sur l'écran d'accueil**.

## Choix techniques

| Choix | Raison |
|---|---|
| Aucun serveur | Les factures contiennent des données personnelles : elles restent sur le téléphone (IndexedDB). Une politique de sécurité (CSP) bloque toute connexion extérieure. |
| Pas d'IA pour lire les PDF | Les factures suivent toujours le même modèle. Un programme classique est gratuit, rapide et prévisible. |
| Montants en cents entiers | Évite les erreurs d'arrondi des nombres à virgule. |
| Total vérifié | Le calcul est comparé au total et aux taxes inscrits sur la facture. Tout écart est signalé. |
| Lignes inconnues signalées | Une ligne jamais vue est montrée à l'utilisateur au lieu d'être ignorée. |
| Une seule dépendance | [PDF.js](https://mozilla.github.io/pdf.js/) (Mozilla, licence Apache 2.0), incluse dans `vendor/`. |

## Organisation du code

- `js/lecture.js` : texte du PDF → facture
- `js/calculs.js` : totaux et périodes
- `js/stockage.js` : base locale et copie de sécurité
- `js/excel.js` : export `.xlsx`
- `js/pdf.js` : extraction du texte avec PDF.js
- `js/app.js` : écrans et boutons
- `sw.js` : fonctionnement hors ligne

## Développement

```sh
npm test                      # tests (Node 20 ou plus, rien à installer)
python3 -m http.server 8000   # puis ouvrir http://localhost:8000
```

À chaque mise à jour publiée, changer `VERSION` dans `sw.js`.

## Crédits

Conception, règles d'affaires et validation par l'auteur du dépôt. Code développé avec l'aide de Claude (Anthropic).
