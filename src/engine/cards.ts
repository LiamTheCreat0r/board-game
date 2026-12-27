import { COLORS, type Card, type CardColor, type CardKind, type CardValue, type Color, type Slot } from './types';

export interface CardInfo {
  name: string;
  /** Texte court de la carte. `n` est sa valeur, déjà mise en forme. */
  text(n: string): string;
  /** Détruite après son effet au lieu d'aller en défausse. */
  once: boolean;
}

export const CARD_INFO: Record<CardKind, CardInfo> = {
  detruire: { name: 'Détruire', once: false, text: (n) => `Détruis ${n} de la pioche d'un adversaire` },
  infliger: { name: 'Infliger', once: false, text: (n) => `Un adversaire défausse ${n} de sa main` },
  recuperer: { name: 'Récupérer', once: false, text: (n) => `Reprends ${n} de ta défausse` },
  reveler: { name: 'Révéler', once: false, text: (n) => `Regarde ${n.replace('carte', 'marqueur')} chez toi` },
  piocher: { name: 'Piocher', once: false, text: (n) => `Prends ${n} dans la pioche d'un adversaire` },
  reparer: { name: 'Réparer', once: true, text: (n) => `Reprends ${n} de ta pile détruite` },
  echanger: { name: 'Échanger', once: true, text: () => 'Échange 2 tuiles de 2 joueurs' },
  annihiler: { name: 'Annihiler', once: true, text: () => 'Un adversaire perd une tuile' },
  inverser: { name: 'Inverser', once: true, text: () => 'Un joueur échange sa main et sa défausse' },
  'joker-echange': { name: 'Joker échange', once: true, text: () => 'Échange 2 tuiles adverses' },
  'joker-rejouer': { name: 'Joker rejouer', once: true, text: () => 'Rejoue un tour' },
  'joker-tricolore': { name: 'Joker tricolore', once: true, text: () => '2 tuiles voisines prennent toute couleur' },
};

/** Familles de 6 cartes, avec la couleur de la carte de valeur 3. */
const FAMILIES: [CardKind, Color][] = [
  ['detruire', 'bleu'],
  ['infliger', 'rouge'],
  ['recuperer', 'vert'],
  ['reveler', 'rouge'],
  ['piocher', 'vert'],
];

const SINGLES: [CardKind, CardColor, CardValue][] = [
  ['detruire', 'bleu', 'aleatoire'],
  ['infliger', 'rouge', 'aleatoire'],
  ['recuperer', 'vert', 'aleatoire'],
  ['reveler', 'rouge', 'aleatoire'],
  ['piocher', 'vert', 'aleatoire'],
  ['reparer', 'bleu', 'aleatoire'],
  ['echanger', 'rouge', null],
  ['annihiler', 'vert', null],
  ['inverser', 'bleu', null],
  ['joker-echange', 'joker', null],
  ['joker-rejouer', 'joker', null],
  ['joker-tricolore', 'joker', null],
];

/** Le paquet de 42 cartes d'un joueur : 13 par couleur et 3 jokers. */
export function buildDeck(owner: number): Card[] {
  const cards: Omit<Card, 'id'>[] = FAMILIES.flatMap(([kind, dot]) => [
    ...COLORS.map((color) => ({ kind, color, value: 1 as const })),
    ...COLORS.filter((color) => color !== dot).map((color) => ({ kind, color, value: 2 as const })),
    { kind, color: dot, value: 3 as const },
  ]);
  for (const [kind, color, value] of SINGLES) cards.push({ kind, color, value });
  return cards.map((card, i) => ({ ...card, id: `${owner}-${i}` }));
}

export const matches = (card: Card, slot: Slot): boolean =>
  card.color === 'joker' || slot.tricolor || card.color === slot.marker;

export const cardTitle = (card: Card): string => {
  const { name } = CARD_INFO[card.kind];
  if (card.value === null) return name;
  return `${name} ${card.value === 'aleatoire' ? '?' : card.value}`;
};

export const cardText = (card: Card): string => {
  const n = card.value === 'aleatoire' ? '1 à 3 cartes' : `${card.value} carte${card.value === 1 ? '' : 's'}`;
  return CARD_INFO[card.kind].text(n);
};
