// Plain-language facts about an animal for the loupe and the expanded seat: food, fat, states, who may attack it.
import { LOC_NAMES, TRAITS, activeTraits, isFed, isOff, need, type Animal, type PlayerView, type TraitId } from '@evo/engine';

/** The trait works on the animal (not under a Neoplasm, not paralysed). */
const has = (a: Animal, t: TraitId) => activeTraits(a).some((x) => x.trait === t);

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
  if (a.specUsed) out.push('Специализация потрачена до следующего хода');
  if (a.pairNeed) out.push(`Трематоды: +${a.pairNeed} к еде`);
  // «Континенты»
  if (a.loc) out.push(a.loc === 'ocean' ? 'Живёт в Океане: +1 очко в конце' : `Живёт: ${LOC_NAMES[a.loc]}`);
  if (a.paralysed) out.push('Парализовано до следующего хода: свойства не действуют, еды нужно 1');
  // «Растения»
  if (a.cover) out.push('Под убежищем до вымирания: никто не атакует');
  if (a.drugged) out.push('Лекарственное: свойства не действуют до конца питания');
  else if (a.dosed) out.push('Лекарственное: считается накормленным');
  const off = a.traits.filter((t) => isOff(a, t.cid)).length;
  if (off) out.push(`Неоплазия выключила свойств: ${off}`);
  return out;
}

/** «Атаковать может только Большой хищник» and the like, from the static attack rules (engine canAttack). */
export function attackLine(a: Animal, v: PlayerView): string {
  if (a.cover) return 'Под убежищем: атаковать нельзя, Интеллект не поможет';
  if (v.links.some((l) => l.trait === 'symbiosis' && l.b === a.id)) return 'Атаковать нельзя, пока жив его симбионт';
  if (has(a, 'burrowing') && isFed(a)) return 'Сейчас атаковать нельзя: накормлено и сидит в норе';
  if (has(a, 'shy') && a.shyAttacked) return 'До конца хода хищники его не трогают';
  if (a.shelled) return 'Сидит в раковине: до конца хода не атакуется (кроме Засады и Интеллекта)';
  const here = a.loc ? (a.loc === 'ocean' ? ' · напасть могут только хищники Океана' : ` · напасть могут только хищники с этого континента`) : '';
  if (has(a, 'herding')) {
    let herd = 0;
    let preds = 0;
    for (const o of Object.values(v.animals)) {
      if (!o || o.loc !== a.loc) continue;
      if (has(o, 'herding')) herd++;
      if (has(o, 'carnivorous')) preds++;
    }
    if (herd >= preds) return `Стадность: стадных здесь ${herd}, хищников ${preds} — не атакуется${here}`;
  }
  const req: string[] = [];
  if (has(a, 'big')) req.push('Большой');
  if (has(a, 'swimming')) req.push('Водоплавающий');
  if (has(a, 'camouflage')) req.push('с Острым зрением');
  const flight = has(a, 'flight') ? ` · Полёт: только хищник, у которого меньше ${traitCards(a, v)} ${traitCards(a, v) === 1 ? 'свойства' : 'свойств'}` : '';
  if (req.length) return `Атаковать может только хищник: ${req.join(' + ')}${flight}${here}`;
  if (flight) return `Атаковать может хищник, у которого меньше ${traitCards(a, v)} ${traitCards(a, v) === 1 ? 'свойства' : 'свойств'} (Полёт)${here}`;
  if (a.loc === 'ocean') return 'Атаковать могут только хищники Океана';
  return `Атаковать может любой хищник, кроме водоплавающих${here}`;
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

/** A note on a trait line: the fat on it, or that it does not work now (Neoplasm, paralysis). */
export function traitNote(a: Animal, t: Animal['traits'][number], plantNames?: Record<number, string>): string | undefined {
  if (isOff(a, t.cid)) return 'выключено Неоплазией';
  if (a.paralysed) return 'паралич';
  if (a.drugged) return 'Лекарственное';
  if (t.plant !== undefined) return `ест только: ${plantNames?.[t.plant] ?? 'своё растение'}`;
  if (t.trait === 'fatTissue') return t.fat ? 'жир запасён' : 'жира нет';
  return undefined;
}

/** Trait cards touching the animal (pair cards count), as Flight compares them. */
const traitCards = (a: Animal, v: PlayerView) => a.traits.length + v.links.filter((l) => l.a === a.id || l.b === a.id).length;

export const traitFood = (t: TraitId) => TRAITS[t].food;
