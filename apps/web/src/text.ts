// Russian texts: the chronicle lines for game events.
import { LOC_NAMES, PLANT_TRAITS, TRAITS, type Cid, type GameEvent, type PlantIgnore, type TraitId } from '@evo/engine';

export const traitName = (t: string) => TRAITS[t as TraitId]?.name ?? t;

// Soft hyphens where long names may break on narrow cards (never in the middle of a syllable).
const SHY: Partial<Record<TraitId, string>> = {
  swimming: 'Водо­плавающее',
  communication: 'Взаимо­действие',
  cooperation: 'Сотруд­ничество',
  tailLoss: 'Отбрасы­вание хвоста',
  homeothermy: 'Тепло­кровность',
  scavenger: 'Падаль­щик',
  sharpVision: 'Острое зрение',
  fatTissue: 'Жировой запас',
  rStrategy: 'r-Стратегия',
  hibernation: 'Спячка',
  camouflage: 'Камуф­ляж',
  mimicry: 'Мими­крия',
  burrowing: 'Норное',
  piracy: 'Пират­ство',
  poisonous: 'Ядовитое',
  viviparous: 'Живо­рождение',
  metamorphose: 'Метамор­фоза',
  inkCloud: 'Черниль­ное облако',
  specA: 'Специали­зация A',
  specB: 'Специали­зация B',
  intellect: 'Интел­лект',
  trematode: 'Трема­тода',
  anglerfish: 'Удиль­щик',
  herding: 'Стад­ность',
  migration: 'Мигра­ция',
  suckerfish: 'Прили­пала',
  regeneration: 'Регене­рация',
  cnidocytes: 'Стрекатель­ные клетки',
  recombination: 'Рекомби­нация',
  aedificator: 'Эдифи­катор',
  neoplasm: 'Нео­плазия',
};

// Short names for the strips of narrow cards (the loupe shows the full ones).
const SHORT: Partial<Record<TraitId, string>> = {
  swimming: 'Водоплав.',
  communication: 'Взаимод.',
  cooperation: 'Сотрудн.',
  tailLoss: 'Отбр. хвоста',
  fatTissue: 'Жир. запас',
  sharpVision: 'Остр. зрение',
  homeothermy: 'Теплокров.',
  viviparous: 'Живородящ.',
  metamorphose: 'Метаморф.',
  inkCloud: 'Чернила',
  specA: 'Спец. A',
  specB: 'Спец. B',
  cnidocytes: 'Стрекат. клетки',
  recombination: 'Рекомбин.',
  regeneration: 'Регенер.',
  aedificator: 'Эдификат.',
};

export const traitShort = (t: TraitId) => SHORT[t] ?? TRAITS[t].name;

/** A trait name for narrow places: breaks only at the soft hyphens. */
export const traitLabel = (t: TraitId) => SHY[t] ?? TRAITS[t].name;

export interface Namer {
  who(pid: string): string;
  an(cid: Cid): string;
  /** A plant's name on the table. */
  pl(id: number): string;
}

/** What Intellect or Specialization may ignore on a plant, for texts. */
export const plantIgnoreName = (w: PlantIgnore) => (w === 'noFruit' ? 'нет яблока' : w === 'counter' ? 'контратаку' : `«${PLANT_TRAITS[w].name}»`);

export type LineKind = 'turn' | 'phase' | 'play' | 'food' | 'hunt' | 'death' | 'info' | 'end';

export function describe(e: GameEvent, n: Namer): { text: string; kind: LineKind } | null {
  const { who, an, pl } = n;
  switch (e.e) {
    case 'turnStart':
      return { text: `Ход ${e.turn}${e.last ? ' — последний!' : ''} Первым ходит ${who(e.first)}`, kind: 'turn' };
    case 'phase':
      if (e.phase === 'food') return null;
      return { text: e.phase === 'extinction' ? 'Фаза вымирания' : e.phase === 'feeding' ? 'Фаза питания' : e.phase === 'growth' ? 'Фаза роста' : 'Фаза развития', kind: 'phase' };
    case 'animalPlayed':
      return { text: `${who(e.by)}: новое животное (${an(e.animal)})`, kind: 'play' };
    case 'traitPlayed':
      return { text: `${who(e.by)}: «${traitName(e.trait)}» → ${an(e.animal)}${e.animal2 ? ` и ${an(e.animal2)}` : ''}`, kind: 'play' };
    case 'passed':
      return { text: `${who(e.by)}: пас`, kind: 'info' };
    case 'foodRolled':
      // (with the Plants only the Ocean has a bank, and no dice)
      return { text: e.dice.length ? `Кубики: ${e.dice.join(' + ')} → в кормовой базе ${e.food}` : `В Океане корма: ${e.food}`, kind: 'food' };
    case 'food':
      return {
        text: `${an(e.animal)} ${e.fat ? 'запасает жир' : e.color === 'red' ? 'берёт еду' : 'получает синюю фишку'}${
          e.via ? ` («${traitName(e.via)}»)` : e.color === 'blue' && e.from !== undefined ? ` от ${an(e.from)}` : ''
        }${e.plant !== undefined ? ` — ${pl(e.plant)}` : ''}`,
        kind: 'food',
      };
    case 'fatUsed':
      return { text: `${an(e.animal)} тратит жир: ${e.count}`, kind: 'food' };
    case 'grazed':
      return { text: e.plant !== undefined ? `${an(e.animal)} топчет фишку — ${pl(e.plant)}` : `${an(e.animal)} топчет фишку в кормовой базе`, kind: 'food' };
    case 'hibernated':
      return { text: `${an(e.animal)} впадает в спячку`, kind: 'food' };
    case 'stolen':
      return { text: `${an(e.pirate)} крадёт еду у ${an(e.from)}`, kind: 'hunt' };
    case 'attack':
      return { text: `${an(e.predator)} нападает на ${an(e.target)}!`, kind: 'hunt' };
    case 'redirected':
      return { text: `Мимикрия: атака переходит на ${an(e.to)}`, kind: 'hunt' };
    case 'ran':
      return { text: `${an(e.animal)} убегает: выпало ${e.roll} — ${e.escaped ? 'спаслось!' : 'не вышло'}`, kind: 'hunt' };
    case 'tailLost':
      return { text: `${an(e.animal)} отбрасывает «${traitName(e.trait)}» и выживает`, kind: 'hunt' };
    case 'eaten':
      return { text: `${an(e.predator)} съедает ${an(e.victim)}`, kind: 'death' };
    case 'died':
      return { text: `${an(e.animal)} ${e.reason === 'poison' ? 'погибает от яда' : 'вымирает от голода'}`, kind: 'death' };
    case 'dealt':
      return { text: `${who(e.to)} берёт карт: ${e.count}`, kind: 'info' };
    case 'endTurn':
      return null;
    case 'gameOver':
      return { text: `Игра окончена! Победа: ${e.winners.map(who).join(', ')}`, kind: 'end' };
    // «Время летать» — plain log lines until the table shows these properly
    case 'ambush':
      return { text: `Засада! ${an(e.predator)} подстерегает ${an(e.target)}`, kind: 'hunt' };
    case 'ignored':
      return { text: `${an(e.predator)} не замечает «${traitName(e.trait)}» у ${an(e.target)}`, kind: 'hunt' };
    case 'anglerRevealed':
      return { text: `${an(e.animal)} — это Удильщик!`, kind: 'hunt' };
    case 'shellHidden':
      return { text: `${an(e.animal)} прячется в раковину`, kind: 'hunt' };
    case 'ink':
      return { text: `${an(e.animal)} выпускает чернила и уходит`, kind: 'hunt' };
    case 'shellFreed':
      return { text: 'Раковина остаётся в центре стола', kind: 'info' };
    case 'shellTaken':
      return { text: `${an(e.animal)} занимает раковину`, kind: 'play' };
    case 'metamorphosed':
      return { text: `${an(e.animal)}: метаморфоза, сброшено «${traitName(e.trait)}»`, kind: 'food' };
    case 'specialized':
      return { text: `${an(e.animal)}: специализация`, kind: 'food' };
    case 'born':
      return { text: `${an(e.parent)} рождает ${an(e.animal)}${e.last ? ' — колода кончилась, ход последний!' : ''}`, kind: 'play' };
    // «Континенты»
    case 'aedificator':
      return { text: `${an(e.animal)}: эдификатор, +${e.count} в кормовую базу`, kind: 'food' };
    case 'migration':
      return { text: `${who(e.by)} объявляет миграцию`, kind: 'play' };
    case 'moved':
      return { text: `${an(e.animal)}: ${LOC_NAMES[e.from]} → ${LOC_NAMES[e.to]}`, kind: 'play' };
    case 'pairDropped':
      return { text: `«${traitName(e.trait)}» уходит в снос: животные разошлись`, kind: 'info' };
    case 'neoplasm':
      return { text: `Неоплазия: у ${an(e.animal)} перестаёт действовать «${traitName(e.trait)}»`, kind: 'death' };
    case 'paralysed':
      return { text: `${an(e.animal)} парализован стрекательными клетками`, kind: 'hunt' };
    case 'recombined':
      return { text: `Рекомбинация: ${an(e.a)} и ${an(e.b)} меняются свойствами`, kind: 'play' };
    case 'regenerated':
      return { text: `${an(e.animal)} отрастает на месте съеденного`, kind: 'play' };
    // «Растения»
    case 'plantNew':
      return { text: `Новое растение: ${pl(e.plant)}${e.loc ? ` (${LOC_NAMES[e.loc]})` : ''}`, kind: 'play' };
    case 'plantPlayed':
      if (e.parasite !== undefined) return { text: `${who(e.by)}: Паразит на растении ${pl(e.plant)}`, kind: 'play' };
      if (e.plant2 !== undefined) return { text: `${who(e.by)}: Микориза связала ${pl(e.plant)} и ${pl(e.plant2)}`, kind: 'play' };
      return { text: `${who(e.by)}: «${e.trait ? PLANT_TRAITS[e.trait].name : ''}» на растении ${pl(e.plant)}`, kind: 'play' };
    case 'plantGrew':
      return { text: `${pl(e.plant)}: еды было ${e.from}, стало ${e.to}`, kind: 'food' };
    case 'plantFood': {
      const why = { fungi: 'погибло животное', meal: 'съедено животное', tail: 'отброшен хвост', rescue: 'спасено без еды', aedificator: 'Эдификатор', parasite: 'Паразит' }[e.via];
      return { text: `${pl(e.plant)}: +${e.count} к еде (${why})`, kind: 'food' };
    }
    case 'plantCovers':
      return { text: `${pl(e.plant)}: убежищ ${e.covers}`, kind: 'info' };
    case 'plantDied':
      return { text: `${pl(e.plant)} погибает: ${e.reason === 'food' ? 'нет еды' : e.reason === 'host' ? 'погиб хозяин' : 'съело ядовитое'}`, kind: 'death' };
    case 'specDropped':
      return { text: `${an(e.animal)}: растение погибло, «${traitName(e.trait)}» уходит в снос`, kind: 'info' };
    case 'cover':
      return { text: `${an(e.animal)} берёт убежище — ${pl(e.plant)}`, kind: 'food' };
    case 'plantIgnored':
      return { text: `${an(e.animal)} не замечает ${plantIgnoreName(e.what)} — ${pl(e.plant)}`, kind: 'food' };
    case 'plantAttack':
      return { text: `${pl(e.plant)} ${e.counter ? 'контратакует' : 'нападает на'} ${an(e.target)}!${e.ignore ? ` «${traitName(e.ignore)}» не в счёт` : ''}`, kind: 'hunt' };
    case 'drugged':
      return { text: `${an(e.animal)} накормлено, но его свойства не действуют до конца питания (${pl(e.plant)})`, kind: 'food' };
    case 'honey':
      return { text: `Медонос: ${who(e.by)} тянет карту у ${who(e.from)}`, kind: 'info' };
    case 'parasiteFed':
      return { text: `${pl(e.plant)} тянет фишку с растения ${pl(e.host)}`, kind: 'food' };
    case 'anglerPlant':
      return { text: e.ok ? `${an(e.animal)} перехватывает фишку растения ${pl(e.plant)}: нападение сорвано` : `${an(e.animal)} не дотянулся до растения ${pl(e.plant)}`, kind: 'hunt' };
  }
}

export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
