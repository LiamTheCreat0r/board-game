import type { GameState } from './types';

/**
 * Effets de carte, déclenchés quand la couleur de la carte correspond au marqueur.
 *
 * La liste réelle reste à fournir. Pour ajouter un effet : l'écrire ici avec son texte et son
 * `apply`, puis lui donner un nombre d'exemplaires dans `DECK_EFFECTS`.
 */
export interface Effect {
  /** Texte imprimé sur la carte. */
  text: string;
  /** Modifie l'état. `player` est le joueur qui vient de réussir, `slot` l'emplacement joué. */
  apply(state: GameState, player: number, slot: number): void;
}

const define = <K extends string>(effects: Record<K, Effect>) => effects;

export const EFFECTS = define({
  'a-definir': { text: 'Effet à définir', apply: () => {} },
});

export type EffectId = keyof typeof EFFECTS;

/** Effets distribués en boucle sur les cartes de chaque couleur. */
export const DECK_EFFECTS: EffectId[] = ['a-definir'];
