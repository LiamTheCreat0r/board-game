# Prototype jeu de plateau

Version web locale du jeu, pour tester les règles contre des bots ou entre bots.

```sh
npm install
npm run dev     # développement
npm test        # règles et bots
npm run build   # dist/index.html, un seul fichier qui s'ouvre sans serveur
```

## Organisation

- `src/engine/` : règles, bots et simulations, sans dépendance à l'interface.
  - `types.ts` : réglages par défaut (`DEFAULT_CONFIG`) et forme de l'état.
  - `effects.ts` : effets des cartes, à compléter.
- `src/ui/` : interface React, glisser-déposer avec dnd kit.

## Hypothèses à confirmer

Ces points ne sont pas fixés par les règles écrites :

- paquet de 30 cartes par joueur, 10 par couleur, main complétée à 5 en fin de tour ;
- 3e réussite d'un tour à 2 points, comme la 2e ;
- après une réussite, la carte suivante peut viser le dominant au lieu de marquer, une fois par tour ;
- pas de dominant en cas d'égalité en tête ;
- les cartes ratées restent sur le plateau, et le plateau est défaussé après un Drame ;
- compteur de Drames : 2 par joueur ;
- un plateau rempli parce qu'un Drame adverse a retiré le dernier emplacement libre se vide au début du tour, sans provoquer de Drame.

## Mise en ligne

Chaque push sur la branche par défaut lance les tests puis publie le site sur GitHub Pages (`.github/workflows/pages.yml`). À activer une seule fois : Settings > Pages > Source > GitHub Actions.
