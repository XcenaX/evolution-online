// Russian texts: the chronicle lines for game events.
import { LOC_NAMES, TRAITS, type Cid, type GameEvent, type TraitId } from '@evo/engine';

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
}

export type LineKind = 'turn' | 'phase' | 'play' | 'food' | 'hunt' | 'death' | 'info' | 'end';

export function describe(e: GameEvent, n: Namer): { text: string; kind: LineKind } | null {
  const { who, an } = n;
  switch (e.e) {
    case 'turnStart':
      return { text: `Ход ${e.turn}${e.last ? ' — последний!' : ''} Первым ходит ${who(e.first)}`, kind: 'turn' };
    case 'phase':
      if (e.phase === 'food' || e.phase === 'growth') return null;
      return { text: e.phase === 'extinction' ? 'Фаза вымирания' : e.phase === 'feeding' ? 'Фаза питания' : 'Фаза развития', kind: 'phase' };
    case 'animalPlayed':
      return { text: `${who(e.by)}: новое животное (${an(e.animal)})`, kind: 'play' };
    case 'traitPlayed':
      return { text: `${who(e.by)}: «${traitName(e.trait)}» → ${an(e.animal)}${e.animal2 ? ` и ${an(e.animal2)}` : ''}`, kind: 'play' };
    case 'passed':
      return { text: `${who(e.by)}: пас`, kind: 'info' };
    case 'foodRolled':
      return { text: `Кубики: ${e.dice.join(' + ')} → в кормовой базе ${e.food}`, kind: 'food' };
    case 'food':
      return {
        text: `${an(e.animal)} ${e.fat ? 'запасает жир' : e.color === 'red' ? 'берёт еду' : 'получает синюю фишку'}${
          e.via ? ` («${traitName(e.via)}»)` : e.color === 'blue' && e.from !== undefined ? ` от ${an(e.from)}` : ''
        }`,
        kind: 'food',
      };
    case 'fatUsed':
      return { text: `${an(e.animal)} тратит жир: ${e.count}`, kind: 'food' };
    case 'grazed':
      return { text: `${an(e.animal)} топчет фишку в кормовой базе`, kind: 'food' };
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
    // «Растения»: the journal lines come with the plants table
    case 'plantNew':
    case 'plantPlayed':
    case 'plantGrew':
    case 'plantFood':
    case 'plantCovers':
    case 'plantDied':
    case 'specDropped':
    case 'cover':
    case 'plantIgnored':
    case 'plantAttack':
    case 'drugged':
    case 'honey':
    case 'parasiteFed':
    case 'anglerPlant':
      return null;
  }
}

export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
