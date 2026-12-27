import type { Controller } from '../engine/types';

export const CONTROLLER_LABEL: Record<Controller, string> = {
  humain: 'Toi',
  hasard: 'Bot hasard',
  prudent: 'Bot prudent',
  equilibre: 'Bot équilibré',
  agressif: 'Bot agressif',
};

export const BOT_HELP =
  "Hasard joue n'importe quoi. Prudent, équilibré et agressif déduisent les couleurs restantes : le prudent s'arrête tôt après une réussite, l'agressif continue souvent et attaque le dominant dès qu'il peut.";
