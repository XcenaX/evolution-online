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
  | 'sharpVision';

export type PairTraitId = 'symbiosis' | 'communication' | 'cooperation';

export interface TraitDef {
  id: TraitId;
  name: string;
  en: string;
  /** Extra food this trait adds to the animal's need (and to the final score). */
  food: number;
  pair?: boolean;
  /** Can only be played on another player's animal. */
  hostile?: boolean;
  text: string;
}

export const TRAITS: Record<TraitId, TraitDef> = {
  carnivorous: { id: 'carnivorous', name: 'Хищник', en: 'Carnivorous', food: 1, text: 'Раз за ход вместо взятия еды может атаковать животное. Съел — получает 2 синие.' },
  fatTissue: { id: 'fatTissue', name: 'Жировой запас', en: 'Fat tissue', food: 0, text: 'Накормленное животное запасает еду жёлтой фишкой. В свой ход жёлтые можно превратить в синие.' },
  big: { id: 'big', name: 'Большой', en: 'High body weight', food: 1, text: 'Атаковать может только Большой хищник.' },
  swimming: { id: 'swimming', name: 'Водоплавающее', en: 'Swimming', food: 0, text: 'Атакует и атакуется только водоплавающими.' },
  running: { id: 'running', name: 'Быстрое', en: 'Running', food: 0, text: 'При атаке бросок: 4–6 — убежало.' },
  mimicry: { id: 'mimicry', name: 'Мимикрия', en: 'Mimicry', food: 0, text: 'Раз за ход переводит атаку на другое своё животное.' },
  scavenger: { id: 'scavenger', name: 'Падальщик', en: 'Scavenger', food: 0, text: 'Когда кого-то съели — получает синюю. Несовместим с Хищником.' },
  symbiosis: { id: 'symbiosis', name: 'Симбиоз', en: 'Symbiosis', food: 0, pair: true, text: 'Пока жив симбионт, второе не атакуется, но ест только после симбионта.' },
  piracy: { id: 'piracy', name: 'Пиратство', en: 'Piracy', food: 0, text: 'Раз за ход крадёт фишку у ненакормленного животного.' },
  tailLoss: { id: 'tailLoss', name: 'Отбрасывание хвоста', en: 'Tail loss', food: 0, text: 'При атаке сбрасывает свойство и выживает. Хищник получает 1 синюю.' },
  communication: { id: 'communication', name: 'Взаимодействие', en: 'Communication', food: 0, pair: true, text: 'Одно берёт красную из базы — второе тоже берёт красную.' },
  grazing: { id: 'grazing', name: 'Топотун', en: 'Grazing', food: 0, text: 'Каждый раунд питания может уничтожить красную фишку базы.' },
  parasite: { id: 'parasite', name: 'Паразит', en: 'Parasite', food: 2, hostile: true, text: 'Играется только на чужое животное.' },
  hibernation: { id: 'hibernation', name: 'Спячка', en: 'Hibernation', food: 0, text: 'Животное считается накормленным. Не два хода подряд и не в последний ход.' },
  poisonous: { id: 'poisonous', name: 'Ядовитое', en: 'Poisonous', food: 0, text: 'Съевший его хищник погибает в фазу вымирания.' },
  cooperation: { id: 'cooperation', name: 'Сотрудничество', en: 'Cooperation', food: 0, pair: true, text: 'Одно получает еду — второе получает синюю.' },
  burrowing: { id: 'burrowing', name: 'Норное', en: 'Burrowing', food: 0, text: 'Накормленное не может быть атаковано.' },
  camouflage: { id: 'camouflage', name: 'Камуфляж', en: 'Camouflage', food: 0, text: 'Атакует только хищник с Острым зрением.' },
  sharpVision: { id: 'sharpVision', name: 'Острое зрение', en: 'Sharp vision', food: 0, text: 'Может атаковать животных с Камуфляжем.' },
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

export const CARD_DEFS: Record<string, CardDef> = Object.fromEntries(DECK_BASE.map(([, d]) => [d.id, d]));

export function buildDeck(list: [number, CardDef][] = DECK_BASE): string[] {
  const out: string[] = [];
  for (const [n, d] of list) for (let i = 0; i < n; i++) out.push(d.id);
  return out;
}
