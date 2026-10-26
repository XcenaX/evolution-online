// Trait and deck definitions. Texts are short paraphrases for the UI; full rules live in docs/RULES.md.

export type TraitId =
  | 'carnivorous'
  | 'fatTissue'
  | 'big'
  | 'swimming'
  | 'running'
  | 'mimicry'
  | 'scavenger'
  | 'symbiosis'
  | 'piracy'
  | 'tailLoss'
  | 'communication'
  | 'grazing'
  | 'parasite'
  | 'hibernation'
  | 'poisonous'
  | 'cooperation'
  | 'burrowing'
  | 'camouflage'
  | 'sharpVision'
  // gift set
  | 'shy'
  | 'rStrategy'
  | 'homeothermy';

export type PairTraitId = 'symbiosis' | 'communication' | 'cooperation';

export type CardSet = 'base' | 'gift';

export const SETS: Record<CardSet, string> = { base: 'Базовый набор', gift: 'Подарочные карты' };

export interface TraitDef {
  id: TraitId;
  name: string;
  en: string;
  /** Extra food this trait adds to the animal's need (and to the final score). */
  food: number;
  pair?: boolean;
  /** Can only be played on another player's animal. */
  hostile?: boolean;
  /** Can be played on any player's animal. */
  anyOwner?: boolean;
  set: CardSet;
  text: string;
}

export const TRAITS: Record<TraitId, TraitDef> = {
  carnivorous: { id: 'carnivorous', name: 'Хищник', en: 'Carnivorous', set: 'base', food: 1, text: 'Раз за ход вместо взятия еды может атаковать животное. Съел — получает 2 синие.' },
  fatTissue: { id: 'fatTissue', name: 'Жировой запас', en: 'Fat tissue', set: 'base', food: 0, text: 'Накормленное животное запасает еду жёлтой фишкой. В свой ход жёлтые можно превратить в синие.' },
  big: { id: 'big', name: 'Большой', en: 'High body weight', set: 'base', food: 1, text: 'Атаковать может только Большой хищник.' },
  swimming: { id: 'swimming', name: 'Водоплавающее', en: 'Swimming', set: 'base', food: 0, text: 'Атакует и атакуется только водоплавающими.' },
  running: { id: 'running', name: 'Быстрое', en: 'Running', set: 'base', food: 0, text: 'При атаке бросок: 4–6 — убежало.' },
  mimicry: { id: 'mimicry', name: 'Мимикрия', en: 'Mimicry', set: 'base', food: 0, text: 'Раз за ход переводит атаку на другое своё животное.' },
  scavenger: { id: 'scavenger', name: 'Падальщик', en: 'Scavenger', set: 'base', food: 0, text: 'Когда кого-то съели — получает синюю. Несовместим с Хищником.' },
  symbiosis: { id: 'symbiosis', name: 'Симбиоз', en: 'Symbiosis', set: 'base', food: 0, pair: true, text: 'Пока жив симбионт, второе не атакуется, но ест только после симбионта.' },
  piracy: { id: 'piracy', name: 'Пиратство', en: 'Piracy', set: 'base', food: 0, text: 'Вместо взятия еды крадёт фишку у ненакормленного животного.' },
  tailLoss: { id: 'tailLoss', name: 'Отбрасывание хвоста', en: 'Tail loss', set: 'base', food: 0, text: 'При атаке сбрасывает свойство и выживает. Хищник получает 1 синюю.' },
  communication: { id: 'communication', name: 'Взаимодействие', en: 'Communication', set: 'base', food: 0, pair: true, text: 'Одно берёт красную из базы — второе тоже берёт красную.' },
  grazing: { id: 'grazing', name: 'Топотун', en: 'Grazing', set: 'base', food: 0, text: 'Каждый раунд питания может уничтожить красную фишку базы.' },
  parasite: { id: 'parasite', name: 'Паразит', en: 'Parasite', set: 'base', food: 2, hostile: true, text: 'Играется только на чужое животное.' },
  hibernation: { id: 'hibernation', name: 'Спячка', en: 'Hibernation', set: 'base', food: 0, text: 'Животное считается накормленным. Не два хода подряд и не в последний ход.' },
  poisonous: { id: 'poisonous', name: 'Ядовитое', en: 'Poisonous', set: 'base', food: 0, text: 'Съевший его хищник погибает в фазу вымирания.' },
  cooperation: { id: 'cooperation', name: 'Сотрудничество', en: 'Cooperation', set: 'base', food: 0, pair: true, text: 'Одно получает еду — второе получает синюю.' },
  burrowing: { id: 'burrowing', name: 'Норное', en: 'Burrowing', set: 'base', food: 0, text: 'Накормленное не может быть атаковано.' },
  camouflage: { id: 'camouflage', name: 'Камуфляж', en: 'Camouflage', set: 'base', food: 0, text: 'Атакует только хищник с Острым зрением.' },
  sharpVision: { id: 'sharpVision', name: 'Острое зрение', en: 'Sharp vision', set: 'base', food: 0, text: 'Может атаковать животных с Камуфляжем.' },
  shy: { id: 'shy', name: 'Пугливое', en: 'Shy', food: 0, set: 'gift', text: 'После нападения хищники до конца хода его не трогают.' },
  rStrategy: { id: 'rStrategy', name: 'r-Стратегия', en: 'r-Strategy', food: 0, set: 'gift', anyOwner: true, text: 'Можно сыграть на любое животное. Карт за него не дают — в начале хода рождаются два новых животных.' },
  homeothermy: { id: 'homeothermy', name: 'Теплокровность', en: 'Homeothermy', food: 0, set: 'gift', text: 'Каждый свой ход в питании может взять ещё одну красную фишку.' },
};

/** A physical card: one or two trait sides. */
export interface CardDef {
  id: string;
  traits: [TraitId] | [TraitId, TraitId];
}

const card = (...traits: [TraitId] | [TraitId, TraitId]): CardDef => ({ id: traits.join('+'), traits });

/** Base set, 84 cards (composition from ivan-work/evolution-web; matches the rulebook examples). */
export const DECK_BASE: [number, CardDef][] = [
  [8, card('swimming')],
  [4, card('running')],
  [4, card('mimicry')],
  [4, card('scavenger')],
  [4, card('piracy')],
  [4, card('tailLoss')],
  [4, card('symbiosis')],
  [4, card('poisonous', 'carnivorous')],
  [4, card('hibernation', 'carnivorous')],
  [4, card('communication', 'carnivorous')],
  [4, card('cooperation', 'carnivorous')],
  [4, card('big', 'carnivorous')],
  [4, card('parasite', 'carnivorous')],
  [4, card('communication', 'fatTissue')],
  [4, card('big', 'fatTissue')],
  [4, card('parasite', 'fatTissue')],
  [4, card('burrowing', 'fatTissue')],
  [4, card('sharpVision', 'fatTissue')],
  [4, card('camouflage', 'fatTissue')],
  [4, card('grazing', 'fatTissue')],
];

/** 18 special cards of the gift set (composition from ivan-work/evolution-web). */
export const DECK_GIFT: [number, CardDef][] = [
  [6, card('rStrategy')],
  [3, card('homeothermy', 'swimming')],
  [3, card('homeothermy', 'fatTissue')],
  [3, card('shy', 'swimming')],
  [3, card('shy', 'carnivorous')],
];

export const DECKS: Record<CardSet, [number, CardDef][]> = { base: DECK_BASE, gift: DECK_GIFT };

export const deckFor = (sets: CardSet[]): [number, CardDef][] => sets.flatMap((s) => DECKS[s]);

export const CARD_DEFS: Record<string, CardDef> = Object.fromEntries(Object.values(DECKS).flatMap((l) => l.map(([, d]) => [d.id, d])));

export function buildDeck(list: [number, CardDef][] = DECK_BASE): string[] {
  const out: string[] = [];
  for (const [n, d] of list) for (let i = 0; i < n; i++) out.push(d.id);
  return out;
}
