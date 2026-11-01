// «Растения»: what the table needs to know about plants, apart from drawing them.
import { PLANTS, PLANT_TRAITS, need, type Animal, type Loc, type Plant, type PlantKind, type PlantTraitId, type PlayerView } from '@evo/engine';

/** The plant side of a card: a trait played on a plant, or the Parasitic plant. */
export type PlantSide = PlantTraitId | 'parasitic';

/** Is this a game with the Plants (food on plants, no dice)? */
export const isPlants = (v: { sets?: string[] }) => (v.sets ?? []).includes('plants');

export const plantOf = (v: PlayerView, id: number): Plant | undefined => v.plants?.table.find((p) => p.id === id);

const ART = '/cards/plants';
/** The drawing of a plant. The Parasitic plant has only its round illustration. */
export const plantArt = (k: PlantKind) => (k === 'parasitic' ? `${ART}/traits/parasitic.png` : `${ART}/art/${k}.png`);
/** The whole printed card, without tokens. Neither the Liana nor the Parasitic plant has one. */
export const plantPrint = (k: PlantKind) => (k === 'liana' || k === 'parasitic' ? null : `${ART}/cards/${k}.png`);
export const plantSideArt = (s: PlantSide) => `${ART}/traits/${s}.png`;
const PRINTED_SIDES: readonly PlantSide[] = ['aquatic', 'honey', 'rootVegetable', 'officinalis', 'parasitic'];
/** The whole printed lizard card; only five of them are in the rules. */
export const plantSidePrint = (s: PlantSide) => (PRINTED_SIDES.includes(s) ? `${ART}/traitcards/${s}.png` : null);
export const APPLE = `${ART}/symbols/apple.png`;
export const PLANT_DECK_ART = `${ART}/symbols/plant-deck.png`;

export const plantSideName = (s: PlantSide) => (s === 'parasitic' ? PLANTS.parasitic.name : PLANT_TRAITS[s].name);
export const plantSideEn = (s: PlantSide) => (s === 'parasitic' ? PLANTS.parasitic.en : PLANT_TRAITS[s].en).toUpperCase();
export const plantSideText = (s: PlantSide) => (s === 'parasitic' ? 'Играется на растение и растёт рядом с ним. Тянет с хозяина еду, погибает вместе с ним. Не больше 6 фишек.' : PLANT_TRAITS[s].text);
/** The print colour of a plant side: dark green, Aquatic blue, Parasitic violet. */
export const plantSideTone = (s: PlantSide) => (s === 'aquatic' ? 'aqua' : s === 'parasitic' ? 'para' : 'leaf');

/** A plant's name on the table. */
export const plantShort = (k: PlantKind) => (k === 'parasitic' ? 'Паразит' : PLANTS[k].name);

/** Parasites beside their hosts, the rest in the order they came. */
export function tableOrder(list: Plant[]): Plant[] {
  const out: Plant[] = [];
  const add = (p: Plant) => {
    out.push(p);
    for (const c of list) if (c.host === p.id) add(c);
  };
  for (const p of list) if (p.host === undefined || !list.some((h) => h.id === p.host)) add(p);
  return out;
}

/** The plants of a location, in table order (every plant without the Continents). */
export const plantsOf = (v: PlayerView, loc: Loc | null): Plant[] => tableOrder((v.plants?.table ?? []).filter((p) => !loc || p.loc === loc));

/** Red tokens lying on the plants of a location. */
export const foodOn = (v: PlayerView, loc: Loc | null) => plantsOf(v, loc).reduce((n, p) => n + p.food, 0);

/** Tokens the animals of a location still need (every animal without the Continents). */
export function wantedAt(v: PlayerView, loc: Loc | null) {
  return Object.values(v.animals)
    .filter((a): a is Animal => !!a && (!loc || a.loc === loc))
    .reduce((n, a) => n + (a.hibernating || a.dosed ? 0 : Math.max(0, need(a) - a.food)), 0);
}

/** The growth table in words: «1→2, 2→3, 3+→5». */
export function growthLine(k: PlantKind): string {
  if (k === 'liana') return '+1 за каждое растение, кроме Лиан';
  const rows = PLANTS[k].growth;
  if (!rows) return 'не разрастается';
  return rows.map(([from, to], i) => `${from}${i === rows.length - 1 ? '+' : ''}→${to}`).join(', ');
}
