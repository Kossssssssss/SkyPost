import { save, persist, record, starsOf } from './save.ts';
import { allLevels, levelUnlocked } from '../levels/index.ts';
import { track } from '../platform/analytics.ts';
import type { TextKey } from './i18n.ts';

// Завдання листоноші: три одночасно. Виконав одне — монети одразу, а на його місце приходить нове,
// тож мета на найближчі пару рівнів є завжди. Кожні TASKS_PER_CHEST виконаних — посилка листоноші з монетами.
// Відкриваються після 1-2 (коли закінчилось навчання)

export type TaskKind = 'letters' | 'levels' | 'stamps' | 'gasStar' | 'three' | 'firstTry' | 'improve' | 'newLevel';

export interface Task
{
  kind: TaskKind;
  goal: number;
  n: number;
  coins: number;
}

export interface TaskState
{
  list: Task[];
  // Скільки виконано за весь час: від цього лічильник до наступної посилки
  done: number;
  // Заслужені, але ще не відкриті посилки
  chests: number;
}

export const TASK_SLOTS = 3;
export const TASKS_PER_CHEST = 3;
export const CHEST_COINS = 40;
export const TASKS_FROM = '1-2';

// Можливі цілі й нагороди за них (рівнями складності); can — чи завдання зараз узагалі можна виконати
interface Def
{
  goals: number[];
  coins: number[];
  can?: () => boolean;
}

// Рівень відкрито, але не пройдено: є куди летіти вперше
const hasNewLevel = () => allLevels().some( ( l ) => levelUnlocked( l.id ) && !record( l.id ).done );
// Є пройдений рівень без усіх зірок
const hasImprovable = () => allLevels().some( ( l ) => record( l.id ).done && starsOf( l.id ) < 3 );

const DEFS: Record<TaskKind, Def> = {
  letters: { goals: [ 4, 6, 10 ], coins: [ 10, 15, 20 ] },
  levels: { goals: [ 2, 3, 5 ], coins: [ 10, 15, 25 ] },
  stamps: { goals: [ 1, 2, 3 ], coins: [ 10, 15, 20 ] },
  gasStar: { goals: [ 1, 2, 3 ], coins: [ 10, 15, 20 ] },
  three: { goals: [ 1, 2 ], coins: [ 20, 30 ] },
  firstTry: { goals: [ 2, 3 ], coins: [ 15, 20 ] },
  improve: { goals: [ 1, 2 ], coins: [ 15, 25 ], can: hasImprovable },
  newLevel: { goals: [ 1, 2 ], coins: [ 10, 20 ], can: hasNewLevel }
};

export const TASK_TEXT: Record<TaskKind, TextKey> = {
  letters: 'task_letters',
  levels: 'task_levels',
  stamps: 'task_stamps',
  gasStar: 'task_gasStar',
  three: 'task_three',
  firstTry: 'task_firstTry',
  improve: 'task_improve',
  newLevel: 'task_newLevel'
};

// Перший набір легкий і зрозумілий: перше виконання — вже за рівень-два
const FIRST: Array<[ TaskKind, number ]> = [ [ 'letters', 0 ], [ 'levels', 0 ], [ 'stamps', 0 ] ];

function make( kind: TaskKind, tier: number ): Task
{
  const d = DEFS[ kind ];
  const i = Math.min( tier, d.goals.length - 1 );
  return { kind, goal: d.goals[ i ], n: 0, coins: d.coins[ i ] };
}

function state(): TaskState
{
  return save().tasks;
}

export function tasksOpen(): boolean
{
  return record( TASKS_FROM ).done;
}

// Нове завдання на місце виконаного: іншого типу, ніж ті, що вже в списку, і таке, яке зараз можна виконати.
// Що більше пройдено рівнів, то частіше трапляються довші цілі
function pick( except: TaskKind[] ): Task
{
  const kinds = ( Object.keys( DEFS ) as TaskKind[] ).filter( ( k ) => !except.includes( k ) && ( DEFS[ k ].can?.() ?? true ) );
  const kind = kinds[ Math.floor( Math.random() * kinds.length ) ] ?? 'levels';
  const cleared = allLevels().filter( ( l ) => record( l.id ).done ).length;
  const top = cleared < 6 ? 0 : cleared < 16 ? 1 : 2;
  return make( kind, Math.floor( Math.random() * ( top + 1 ) ) );
}

// Список на зараз: відкриває перший набір і прибирає завдання, які стали неможливими
// (усі рівні пройдено — «нові рівні» більше не виконати)
export function tasks(): Task[]
{
  const st = state();
  if ( !tasksOpen() )
  {
    return [];
  }
  let changed = false;
  if ( st.list.length === 0 && st.done === 0 )
  {
    st.list = FIRST.map( ( [ k, tier ] ) => make( k, tier ) );
    changed = true;
  }
  st.list.forEach( ( tk, i ) =>
  {
    const d = DEFS[ tk.kind ] as Def | undefined;
    if ( !d || ( d.can && !d.can() ) )
    {
      st.list[ i ] = pick( st.list.map( ( x ) => x.kind ) );
      changed = true;
    }
  } );
  while ( st.list.length < TASK_SLOTS )
  {
    st.list.push( pick( st.list.map( ( x ) => x.kind ) ) );
    changed = true;
  }
  if ( changed )
  {
    persist();
  }
  return st.list;
}

// Прогрес до наступної посилки: 0..TASKS_PER_CHEST-1
export function chestProgress(): number
{
  return state().done % TASKS_PER_CHEST;
}

export function chestReady(): boolean
{
  return state().chests > 0;
}

// Додати прогрес завданням цих типів; виконані нагороджуються й замінюються. Повертає виконані
function advance( by: Partial<Record<TaskKind, number>> ): Task[]
{
  const st = state();
  // Подія, яка щойно відкрила завдання (перемога на 1-2), у них не зараховується: перший набір починається з нуля
  const fresh = st.list.length === 0 && st.done === 0;
  const list = tasks();
  if ( list.length === 0 || fresh )
  {
    return [];
  }
  const done: Task[] = [];
  list.forEach( ( tk, i ) =>
  {
    const add = by[ tk.kind ] ?? 0;
    if ( add <= 0 )
    {
      return;
    }
    tk.n = Math.min( tk.goal, tk.n + add );
    if ( tk.n < tk.goal )
    {
      return;
    }
    done.push( tk );
    save().coins += tk.coins;
    st.done++;
    if ( st.done % TASKS_PER_CHEST === 0 )
    {
      st.chests++;
    }
    track( 'task_done', { action: tk.kind, progress: tk.goal, coins: tk.coins } );
    st.list[ i ] = pick( [ ...st.list.map( ( x ) => x.kind ), ...done.map( ( x ) => x.kind ) ] );
  } );
  persist();
  return done;
}

// Доставлено лист (зокрема в спробі, яка потім не вдалась)
export function taskLetter(): Task[]
{
  return advance( { letters: 1 } );
}

export interface WinFacts
{
  stamp: boolean;
  gas: boolean;
  firstTry: boolean;
  firstClear: boolean;
  newStars: number;
}

// Рівень пройдено
export function taskWin( w: WinFacts ): Task[]
{
  return advance( {
    levels: 1,
    stamps: w.stamp ? 1 : 0,
    gasStar: w.gas ? 1 : 0,
    three: w.stamp && w.gas ? 1 : 0,
    firstTry: w.firstTry ? 1 : 0,
    improve: !w.firstClear && w.newStars > 0 ? 1 : 0,
    newLevel: w.firstClear ? 1 : 0
  } );
}

// Відкрити посилку листоноші: монети в гаманець
export function claimChest(): number
{
  const st = state();
  if ( st.chests <= 0 )
  {
    return 0;
  }
  st.chests--;
  save().coins += CHEST_COINS;
  persist();
  track( 'task_chest', { coins: CHEST_COINS } );
  return CHEST_COINS;
}
