# Cartographie JDR

Éditeur de cartes quadrillées pour le jeu de rôle, dans le navigateur : donjons, villes, régions.

- Exports : image PNG/WebP (Eryndral et toute table virtuelle), Universal VTT (.dd2vtt, Roll20 et Foundry), scène Foundry v12.
- Grille carrée d'abord, hexagonale ensuite.
- Style visé : dessin encré à l'aquarelle, vue de dessus.

## Utiliser l'éditeur

Tout tourne dans le navigateur, sans serveur. La carte est enregistrée automatiquement dans le navigateur ; **Fichier › Enregistrer le fichier .carte** (Ctrl+S) produit un fichier à garder ou partager, qui contient aussi tes images importées.

| Outil | Touche | Ce qu'il fait |
| --- | --- | --- |
| Sélection | V | Choisir, déplacer (aimanté), tourner (R), miroir (F), dupliquer (Ctrl+D), supprimer (Suppr) |
| Murs | W | Glisser = pièce fermée ; clics successifs = mur libre (Entrée pour finir) ; Maj = sans aimant |
| Portes et fenêtres | D | Clic sur un mur : porte, porte secrète ou fenêtre, qui coupe le mur |
| Pinceau de terrain | B | Herbe, terre, dalles, plancher, sable, eau, neige, grotte, avec fondus doux |
| Objets | O | Clic ou glisser-déposer depuis la bibliothèque ; import de tes PNG/WebP |
| Lumières | L | Source avec rayon vif et faible, couleur |
| Notes MJ | N | Notes cachées aux joueurs |

**Générer…** (en haut à droite, ou Fichier › Générer une carte) crée une carte de départ : donjon, caverne, village ou région. On choisit une graine (la même graine redonne la même carte), une taille et une densité ; pour un village, avec ou sans rivière ; pour une région, la forme des terres (continent, île, côte, terres intérieures). Le résultat n'est fait que d'éléments normaux de l'éditeur (murs, portes, sols peints, objets, rivières et routes, textes, notes MJ) : tout se retouche ensuite.

Export (Ctrl+E) : image PNG ou WebP à 50–200 px par case. Le préréglage **Eryndral** donne une image sans grille dessinée et affiche la taille d'une case en pixels, à reporter dans Eryndral.

## Développer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests unitaires (Vitest)
npm run test:e2e   # parcours dans le navigateur (Playwright)
npm run build      # site statique dans dist/
```

Organisation du code :

- `src/model` : le modèle de données (positions en cases), la géométrie des murs et ouvertures, le terrain par poids.
- `src/state` : l'état de l'éditeur (Zustand + Immer), l'historique annuler/rétablir.
- `src/render` : le rendu PixiJS (scène, terrain en tuiles, textures générées).
- `src/tools` : les outils (murs, portes, pinceau, objets…) et la sélection.
- `src/io` : sauvegarde IndexedDB, fichier .carte, export image.
- `src/gen` : la génération procédurale (donjon, caverne, village, région), à partir d'une graine.
- `src/ui` : l'interface React.

## Mise en ligne

Le workflow `.github/workflows/pages.yml` publie le site sur GitHub Pages à chaque fusion dans `main`. Pour l'activer : **Settings › Pages › Source : GitHub Actions**. GitHub Pages sur un dépôt privé demande un compte GitHub Pro ; sinon, rendre le dépôt public ou utiliser un autre hébergeur statique (Cloudflare Pages, Netlify) avec le dossier `dist/`.

## Documents

- Cahier des charges : https://claude.ai/artifact/TUbytJSnexLAFcaeXgGNYi
- Maquette de l'interface : https://claude.ai/artifact/ScTuMRtugcshaxkSbR3or1

## Feuille de route

1. Cadrage et maquette (fait)
2. Éditeur de base : grille, calques, murs, portes, terrain, assets, sauvegarde, export image (fait)
3. Contenu et accélérateurs : routes et rivières, dispersion, bibliothèque, préfabriqués, vue joueur
4. Exports VTT : Universal VTT, Foundry v12, puis génération procédurale et assets IA
