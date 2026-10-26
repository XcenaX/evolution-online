// Plain-language facts about an animal for the loupe and the expanded seat: food, fat, states, who may attack it.
import { TRAITS, isFed, need, type Animal, type PlayerView, type TraitId } from '@evo/engine';

const has = (a: Animal, t: TraitId) => a.traits.some((x) => x.trait === t);

export function foodLine(a: Animal): string {
  const n = need(a);
  const fats = a.traits.filter((t) => t.trait === 'fatTissue');
  const full = fats.filter((t) => t.fat).length;
  const blue = a.blue ? ` (синих ${a.blue})` : '';
  return `Еда ${Math.min(a.food, n)} из ${n}${blue}${fats.length ? ` · жир ${full}/${fats.length}` : ''}`;
}

/** Short states: fed, hibernating, poisoned. */
export function stateLines(a: Animal): string[] {
  const out: string[] = [];
  if (a.hibernating) out.push('Спит: считается накормленным');
  else if (isFed(a)) out.push('Накормлено ✓');
  else out.push('Голодает: не наестся — вымрет');
  if (a.poisoned) out.push('Отравлено: погибнет в фазу вымирания');
  if (a.shelled) out.push('В раковине до конца хода: не атакуется и не ест');
  if (a.inkUsed) out.push('Чернила потрачены');
  if (a.intellectUsed) out.push('Интеллект потрачен');
  if (a.pairNeed) out.push(`Трематоды: +${a.pairNeed} к еде`);
  return out;
}

/** «Атаковать может только Большой хищник» and the like, from the static attack rules (engine canAttack). */
export function attackLine(a: Animal, v: PlayerView): string {
  if (v.links.some((l) => l.trait === 'symbiosis' && l.b === a.id)) return 'Атаковать нельзя, пока жив его симбионт';
  if (has(a, 'burrowing') && isFed(a)) return 'Сейчас атаковать нельзя: накормлено и сидит в норе';
  if (has(a, 'shy') && a.shyAttacked) return 'До конца хода хищники его не трогают';
  if (a.shelled) return 'Сидит в раковине: до конца хода не атакуется (кроме Засады и Интеллекта)';
  const req: string[] = [];
  if (has(a, 'big')) req.push('Большой');
  if (has(a, 'swimming')) req.push('Водоплавающий');
  if (has(a, 'camouflage')) req.push('с Острым зрением');
  const flight = has(a, 'flight') ? ` · Полёт: только хищник, у которого меньше ${traitCards(a, v)} ${traitCards(a, v) === 1 ? 'свойства' : 'свойств'}` : '';
  if (req.length) return `Атаковать может только хищник: ${req.join(' + ')}${flight}`;
  if (flight) return `Атаковать может хищник, у которого меньше ${traitCards(a, v)} ${traitCards(a, v) === 1 ? 'свойства' : 'свойств'} (Полёт)`;
  return 'Атаковать может любой хищник, кроме водоплавающих';
}

/** Defences that still may save it when attacked. */
export function defenceLine(a: Animal): string | null {
  const d: string[] = [];
  if (has(a, 'running')) d.push('убегает на 4–6');
  if (has(a, 'mimicry') && !a.mimicryUsed) d.push('Мимикрия');
  if (has(a, 'tailLoss')) d.push('Отбрасывание хвоста');
  if (has(a, 'poisonous')) d.push('Ядовитое — съевший погибнет');
  if (has(a, 'shell')) d.push('Раковина');
  if (has(a, 'inkCloud') && !a.inkUsed) d.push('Чернильное облако');
  return d.length ? `Защита: ${d.join(', ')}` : null;
}

/** Trait cards touching the animal (pair cards count), as Flight compares them. */
const traitCards = (a: Animal, v: PlayerView) => a.traits.length + v.links.filter((l) => l.a === a.id || l.b === a.id).length;

export const traitFood = (t: TraitId) => TRAITS[t].food;
