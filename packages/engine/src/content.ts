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
  | 'homeothermy'
  // «Время летать» (Time to Fly)
  | 'viviparous'
  | 'ambush'
  | 'intellect'
  | 'metamorphose'
  | 'flight'
  | 'shell'
  | 'specA'
  | 'specB'
  | 'trematode'
  | 'anglerfish'
  | 'inkCloud'
  // «Континенты» (Continents)
  | 'herding'
  | 'migration'
  | 'suckerfish'
  | 'regeneration'
  | 'cnidocytes'
  | 'recombination'
  | 'aedificator'
  | 'neoplasm';

export type PairTraitId = 'symbiosis' | 'communication' | 'cooperation' | 'trematode' | 'recombination';

export type CardSet = 'base' | 'gift' | 'fly' | 'continents' | 'plants';

export const SETS: Record<CardSet, string> = { base: 'Базовый набор', gift: 'Подарочные карты', fly: 'Время летать', continents: 'Континенты', plants: 'Растения' };

/** Continents: the three locations. Laurasia lies above the player's divider, Gondwana below, the Ocean to the right. */
export type Loc = 'laurasia' | 'gondwana' | 'ocean';
export const LOCS: Loc[] = ['laurasia', 'gondwana', 'ocean'];
export const LOC_NAMES: Record<Loc, string> = { laurasia: 'Лавразия', gondwana: 'Гондвана', ocean: 'Океан' };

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
  /** The card can only be played as an animal (Anglerfish). */
  animalOnly?: boolean;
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
  homeothermy: { id: 'homeothermy', name: 'Теплокровность', en: 'Homeothermy', food: 1, set: 'gift', text: 'Каждый свой ход в питании может взять ещё одну красную фишку.' },
  viviparous: { id: 'viviparous', name: 'Живорождение', en: 'Viviparous', food: 1, set: 'fly', text: 'Став накормленным, рождает новое животное — верхнюю карту колоды. Оно сытое в этот ход.' },
  ambush: { id: 'ambush', name: 'Засада', en: 'Ambush', food: 0, set: 'fly', text: 'Хищник нападает на животное, когда то берёт красную фишку из базы. Съел — фишка остаётся в базе.' },
  intellect: { id: 'intellect', name: 'Интеллект', en: 'Intellect', food: 1, set: 'fly', text: 'Раз за ход хищник игнорирует одно свойство жертвы.' },
  metamorphose: { id: 'metamorphose', name: 'Метаморфоза', en: 'Metamorphose', food: 0, set: 'fly', text: 'Вместо взятия еды сбрасывает своё свойство (не повышающее потребность) и получает синюю.' },
  flight: { id: 'flight', name: 'Полёт', en: 'Flight', food: 0, set: 'fly', text: 'Не атакуется хищником, у которого столько же или больше свойств.' },
  shell: { id: 'shell', name: 'Раковина', en: 'Shell', food: 0, set: 'fly', text: 'При атаке прячется: не съедено, но до конца хода не получает еду. После смерти раковина ждёт нового хозяина.' },
  specA: { id: 'specA', name: 'Специализация A', en: 'Specialization A', food: 0, set: 'fly', text: 'Раз за ход вместо взятия еды получает красную фишку не из базы — если на столе нет другой Специализации A.' },
  specB: { id: 'specB', name: 'Специализация B', en: 'Specialization B', food: 0, set: 'fly', text: 'Раз за ход вместо взятия еды получает красную фишку не из базы — если на столе нет другой Специализации B.' },
  trematode: { id: 'trematode', name: 'Трематода', en: 'Trematode', food: 1, pair: true, hostile: true, set: 'fly', text: 'Паразит на паре соседних животных другого игрока: +1 к потребности каждого. Не сбрасывается.' },
  anglerfish: { id: 'anglerfish', name: 'Удильщик', en: 'Anglerfish', food: 0, animalOnly: true, set: 'fly', text: 'Только животное. Когда нападают на ваше животное без свойств — вскройте и атакуйте хищника.' },
  inkCloud: { id: 'inkCloud', name: 'Чернильное облако', en: 'Ink cloud', food: 0, set: 'fly', text: 'Раз за ход при атаке уходит от хищника. Хищник может напасть снова в следующий свой ход.' },
  herding: { id: 'herding', name: 'Стадность', en: 'Herding', food: 0, set: 'continents', text: 'Не атакуется, пока стадных в этой локации не меньше, чем хищников (считая всех игроков).' },
  migration: { id: 'migration', name: 'Миграция', en: 'Migration', food: 0, set: 'continents', text: 'Раз за ход в свою фазу питания переходит в другую локацию. В этот ход игрок не ест и не использует другие свойства.' },
  suckerfish: { id: 'suckerfish', name: 'Прилипала', en: 'Suckerfish', food: 0, set: 'continents', text: 'Может переместиться вместе с животным, которое мигрирует из той же локации.' },
  regeneration: { id: 'regeneration', name: 'Регенерация', en: 'Regeneration', food: 0, set: 'continents', text: 'Ещё максимум одно свойство, не повышающее потребность. Съели — свойства остаются, в вымирание на них кладут новое животное.' },
  cnidocytes: { id: 'cnidocytes', name: 'Стрекательные клетки', en: 'Cnidocytes', food: 0, set: 'continents', text: 'Напавший хищник парализован: до начала следующего хода все его свойства не действуют.' },
  recombination: { id: 'recombination', name: 'Рекомбинация', en: 'Recombination', food: 0, pair: true, set: 'continents', text: 'Раз за ход в свою фазу питания животные пары меняются одним непарным свойством.' },
  aedificator: { id: 'aedificator', name: 'Эдификатор', en: 'Aedificator', food: 0, set: 'continents', text: 'В начале фазы питания добавляет 2 красные фишки в кормовую базу своей локации.' },
  neoplasm: { id: 'neoplasm', name: 'Неоплазия', en: 'Neoplasm', food: 0, hostile: true, set: 'continents', text: 'Играется на чужое животное под его свойства. Каждую фазу кормовой базы выключает свойство над собой; выключать нечего — животное гибнет.' },
};

/** «Растения»: a plant card (and the Parasitic plant, which is a card of the lizard deck). */
export type PlantKind = 'perennial' | 'grass' | 'succulent' | 'legume' | 'fruits' | 'ephemeral' | 'fungi' | 'liana' | 'carnivorous' | 'parasitic';

/** Traits played on plants. Mycorrhiza lies between two plants, the Parasitic plant is a plant of its own. */
export type PlantTraitId = 'aquatic' | 'tree' | 'spiky' | 'rootVegetable' | 'officinalis' | 'honey' | 'proteinRich' | 'mycorrhiza';

export interface PlantDef {
  id: PlantKind;
  name: string;
  en: string;
  /** Red tokens when it comes into play. */
  start: number;
  /** The Golden rule: never more red tokens than this. */
  max: number;
  /** The apple: predators may eat from it. */
  fruit: boolean;
  /** Shelter tokens printed on the card. */
  covers: number;
  /** Growth arrows: [tokens on the plant, tokens it must have], the last row meaning «that many or more». No arrows — no growth. */
  growth?: [number, number][];
  /** Lives through the extinction without food. */
  hardy?: boolean;
  text: string;
}

export const PLANTS: Record<PlantKind, PlantDef> = {
  perennial: { id: 'perennial', name: 'Многолетник', en: 'Perennial', start: 3, max: 5, fruit: false, covers: 0, growth: [[1, 2], [2, 3], [3, 5]], text: 'Обычное растение.' },
  grass: { id: 'grass', name: 'Злак', en: 'Grass', start: 2, max: 5, fruit: false, covers: 0, growth: [[1, 2], [2, 3], [3, 5]], text: 'Обычное растение.' },
  succulent: { id: 'succulent', name: 'Суккулент', en: 'Succulent', start: 3, max: 4, fruit: true, covers: 1, growth: [[1, 2], [2, 3], [3, 4]], text: 'С яблоком и одним убежищем.' },
  legume: { id: 'legume', name: 'Бобовое', en: 'Legume', start: 2, max: 5, fruit: false, covers: 0, growth: [[1, 3], [2, 4], [3, 5]], text: 'Быстро разрастается.' },
  fruits: { id: 'fruits', name: 'Плодовое', en: 'Fruits', start: 2, max: 5, fruit: true, covers: 0, growth: [[1, 5], [2, 4], [3, 3]], text: 'С яблоком. Обильный урожай сменяется спадом.' },
  ephemeral: { id: 'ephemeral', name: 'Однолетник', en: 'Ephemeral', start: 2, max: 3, fruit: false, covers: 0, growth: [[1, 2], [2, 3]], hardy: true, text: 'Без еды не гибнет: получает красную в конце фазы роста.' },
  fungi: { id: 'fungi', name: 'Гриб', en: 'Fungi', start: 1, max: 4, fruit: true, covers: 0, text: 'С яблоком. Получает красную за каждое погибшее животное. Не разрастается.' },
  // [ew] The rules only describe the Liana, its card is not in the PDF: start, maximum and the apple are from
  // ivan-work/evolution-web plantTypeData.js — check against the box. Its growth is in the rules (p. 8), see `growPlant`.
  liana: { id: 'liana', name: 'Лиана', en: 'Liana', start: 1, max: 6, fruit: true, covers: 0, text: 'С яблоком. В фазу роста получает по красной за каждое растение, не являющееся Лианой.' },
  carnivorous: { id: 'carnivorous', name: 'Хищное', en: 'Carnivorous plant', start: 2, max: 6, fruit: true, covers: 0, text: 'С яблоком. Раз за фазу питания нападает на животное. Не разрастается.' },
  // The maximum is printed on the card only (p. 12), not in the rules' text. Starts empty, no apple [ew].
  parasitic: { id: 'parasitic', name: 'Растение-паразит', en: 'Parasitic plant', start: 0, max: 6, fruit: false, covers: 0, hardy: true, text: 'Растёт на хозяине и тянет с него еду. Погибает вместе с ним.' },
};

export interface PlantTraitDef {
  id: PlantTraitId;
  name: string;
  en: string;
  /** Shelter tokens this card adds to its plant. */
  covers: number;
  text: string;
}

export const PLANT_TRAITS: Record<PlantTraitId, PlantTraitDef> = {
  aquatic: { id: 'aquatic', name: 'Водное', en: 'Aquatic', covers: 0, text: 'Еду берёт только Водоплавающее.' },
  tree: { id: 'tree', name: 'Дерево', en: 'Tree', covers: 1, text: 'Еду берёт только Большое и/или с Полётом. Одно убежище.' },
  spiky: { id: 'spiky', name: 'Колючее', en: 'Spiky', covers: 3, text: 'Три убежища.' },
  rootVegetable: { id: 'rootVegetable', name: 'Корнеплод', en: 'Root vegetable', covers: 0, text: 'Еду берёт только Норное.' },
  officinalis: { id: 'officinalis', name: 'Лекарственное', en: 'Officinalis', covers: 0, text: 'Съевшее считается накормленным, но его свойства не действуют до конца фазы питания.' },
  honey: { id: 'honey', name: 'Медонос', en: 'Honey plant', covers: 0, text: 'Съев, вытяните случайную карту у игрока, у которого карт в руке больше.' },
  proteinRich: { id: 'proteinRich', name: 'Питательное', en: 'Protein rich', covers: 0, text: 'Съевшее получает ещё синюю. Доступно Хищнику.' },
  mycorrhiza: { id: 'mycorrhiza', name: 'Микориза', en: 'Mycorrhiza', covers: 0, text: 'Связывает два растения: спасает от гибели то, на котором нет еды.' },
};

/** Plants on the table by player count (p. 3): at the start, added in the growth phase, the most (without Parasites). */
export const PLANT_TABLE: Record<number, { start: number; add: number; max: number }> = {
  2: { start: 3, add: 1, max: 6 },
  3: { start: 4, add: 2, max: 8 },
  4: { start: 5, add: 3, max: 10 },
  5: { start: 6, add: 3, max: 12 },
  6: { start: 7, add: 3, max: 14 },
  7: { start: 8, add: 4, max: 16 },
  8: { start: 9, add: 4, max: 18 },
};

/** Still with the owner: the hand with the Plants and the Continents together. The Plants deal 8 (p. 2), the Continents 10. */
export const PLANTS_HAND_WITH_CONTINENTS = 10;
/** The hand with the Plants (p. 2). */
export const PLANTS_HAND = 8;

/** A physical card: one or two trait sides, and with the Plants maybe a plant side (the Parasitic plant has only that). */
export interface CardDef {
  id: string;
  traits: TraitId[];
  /** The side played on a plant (light text on a dark field). */
  plant?: PlantTraitId | 'parasitic';
}

const card = (...traits: [TraitId] | [TraitId, TraitId]): CardDef => ({ id: traits.join('+'), traits });
const plantCard = (plant: PlantTraitId | 'parasitic', ...traits: [] | [TraitId]): CardDef => ({ id: [plant, ...traits].join('+'), plant, traits });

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

/** «Время летать», 42 cards (composition from ivan-work/evolution-web Deck_TimeToFly; check against the box). */
export const DECK_FLY: [number, CardDef][] = [
  [2, card('flight', 'carnivorous')],
  [2, card('flight', 'specA')],
  [2, card('flight', 'specB')],
  [2, card('intellect', 'fatTissue')],
  [2, card('intellect', 'specA')],
  [2, card('ambush', 'specB')],
  [2, card('ambush', 'swimming')],
  [4, card('anglerfish')],
  [4, card('inkCloud')],
  [4, card('shell')],
  [2, card('metamorphose', 'carnivorous')],
  [2, card('metamorphose', 'specA')],
  [2, card('viviparous', 'specB')],
  [2, card('viviparous', 'swimming')],
  [4, card('trematode', 'communication')],
  [2, card('trematode', 'cooperation')],
  [2, card('trematode', 'fatTissue')],
];

/** «Континенты», 42 cards (composition from the comments of ivan-work/evolution-web Deck_ContinentsShort; check against the box). */
export const DECK_CONTINENTS: [number, CardDef][] = [
  [2, card('herding', 'swimming')],
  [4, card('herding', 'cooperation')],
  [2, card('herding', 'carnivorous')],
  [4, card('migration', 'carnivorous')],
  [4, card('migration', 'swimming')],
  [2, card('suckerfish', 'swimming')],
  [2, card('suckerfish', 'cooperation')],
  [2, card('regeneration', 'cooperation')],
  [2, card('regeneration', 'swimming')],
  [2, card('regeneration', 'carnivorous')],
  [2, card('cnidocytes', 'swimming')],
  [2, card('cnidocytes', 'communication')],
  [2, card('recombination', 'carnivorous')],
  [2, card('recombination', 'swimming')],
  [2, card('aedificator', 'carnivorous')],
  [2, card('aedificator', 'swimming')],
  [2, card('neoplasm', 'swimming')],
  [2, card('neoplasm', 'communication')],
];

/** «Растения», the lizard deck: 36 cards (p. 15). [ew] Copies of each card and the four pairs marked below are from
 *  ivan-work/evolution-web Deck_Plantarium, not from the PDF: check against the box. */
export const DECK_PLANTS: [number, CardDef][] = [
  [4, plantCard('aquatic', 'burrowing')],
  [4, plantCard('honey', 'big')],
  [4, plantCard('rootVegetable', 'fatTissue')],
  [4, plantCard('officinalis', 'carnivorous')],
  [4, plantCard('parasitic')],
  [4, plantCard('mycorrhiza', 'swimming')], // [ew] pair not shown in the PDF
  [4, plantCard('proteinRich', 'swimming')], // [ew] pair not shown in the PDF
  [4, plantCard('tree', 'carnivorous')], // [ew] pair not shown in the PDF
  [4, plantCard('spiky', 'communication')], // [ew] pair not shown in the PDF
];

/** «Растения», the plant deck. [ew] From ivan-work/evolution-web PlantDeck_Plantarium: the PDF has no counts. Check against the box. */
export const PLANT_DECK: [number, PlantKind][] = [
  [4, 'fungi'],
  [4, 'grass'],
  [4, 'perennial'],
  [4, 'legume'],
  [4, 'liana'],
  [4, 'fruits'],
  [4, 'succulent'],
  [4, 'carnivorous'],
  [4, 'ephemeral'],
];

export const DECKS: Record<CardSet, [number, CardDef][]> = { base: DECK_BASE, gift: DECK_GIFT, fly: DECK_FLY, continents: DECK_CONTINENTS, plants: DECK_PLANTS };

export const deckFor = (sets: CardSet[]): [number, CardDef][] => sets.flatMap((s) => DECKS[s]);

export const CARD_DEFS: Record<string, CardDef> = Object.fromEntries(Object.values(DECKS).flatMap((l) => l.map(([, d]) => [d.id, d])));

/** Short game: half of every kind of card, as the rules advise for two players, so every trait still turns up.
 *  Odd stacks round up and down in turn (the deck stays a half), a single card always stays. */
export function halveDeck(list: [number, CardDef][]): [number, CardDef][] {
  const merged = new Map<string, [number, CardDef]>();
  for (const [n, d] of list) {
    const m = merged.get(d.id);
    if (m) m[0] += n;
    else merged.set(d.id, [n, d]);
  }
  let odd = 0;
  return [...merged.values()].map(([n, d]) => [n % 2 ? Math.max(1, (n + (odd++ % 2 ? -1 : 1)) / 2) : n / 2, d]);
}

/** Gambler mode: this many Anglerfish on top of the four of «Время летать». */
export const GAMBLER_ANGLERS = 12;

/** The deck list of a game: its sets, the gambler's Anglerfish, then halved for a short game. */
export function deckForGame(sets: CardSet[], o: { short?: boolean; gambler?: boolean } = {}): [number, CardDef][] {
  const list = o.gambler ? [...deckFor(sets), [GAMBLER_ANGLERS, card('anglerfish')] as [number, CardDef]] : deckFor(sets);
  return o.short ? halveDeck(list) : list;
}

export function buildDeck(list: [number, CardDef][] = DECK_BASE): string[] {
  const out: string[] = [];
  for (const [n, d] of list) for (let i = 0; i < n; i++) out.push(d.id);
  return out;
}
