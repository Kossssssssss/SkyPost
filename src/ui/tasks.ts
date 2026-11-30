import Phaser from 'phaser';
import { t } from '../core/i18n.ts';
import { tasks, chestProgress, chestReady, TASK_TEXT, TASKS_PER_CHEST, type Task } from '../core/tasks.ts';
import { audio } from '../core/audio.ts';
import { openChest } from './gift.ts';
import { button, label, panel, uiScale, fitText, fadeIn, popIn, gauge, COLORS, inkHex } from './widgets.ts';

// Текст завдання з прогресом: «Доставити листи 3/6»
export function taskLine( tk: Task ): string
{
  return `${ t( TASK_TEXT[ tk.kind ] ) } ${ tk.n }/${ tk.goal }`;
}

// Вікно «Завдання листоноші» поверх будь-якої сцени: три завдання зі шкалами й нагородою,
// нижче — скільки ще до посилки. Заслужену посилку відкривають тут же
export function openTasks( scene: Phaser.Scene, onClose: () => void ): void
{
  const u = uiScale();
  const w = scene.scale.width;
  const h = scene.scale.height;
  const root = scene.add.container( 0, 0 ).setDepth( 4000 );
  const dim = scene.add.rectangle( 0, 0, w, h, 0x101830, 0.55 ).setOrigin( 0 ).setInteractive();
  root.add( dim );
  fadeIn( scene, dim );
  // Вікно вміщається і на телефоні: там у висоті лише ~650u
  const cw = 820 * u;
  const ch = 620 * u;
  const c = scene.add.container( w / 2, h / 2 );
  root.add( c );
  c.add( panel( scene, cw, ch ) );
  popIn( scene, c );
  c.add( fitText( label( scene, 0, -ch / 2 + 62 * u, t( 'tasksTitle' ), 50 * u, inkHex(), false ), cw - 120 * u ) );

  let closing = false;
  const close = ( then?: () => void ) =>
  {
    if ( closing )
    {
      return;
    }
    closing = true;
    scene.tweens.add( {
      targets: root, alpha: 0, duration: 180,
      onComplete: () =>
      {
        root.destroy();
        ( then ?? onClose )();
      }
    } );
  };

  // Сітка: ліва колонка — текст, під ним шкала й лічильник; права колонка — нагорода (монета або посилка),
  // на одній лінії зі шкалою. Усі рядки, зокрема посилка, тримаються тих самих колонок
  const left = -cw / 2 + 64 * u;
  const right = cw / 2 - 64 * u;
  const barH = 18 * u;
  // Рваний торець смужки виступає за заливку, тож заливку зсуваємо, щоб край смужки стояв по лінії тексту
  const barL = left + barH * 0.45;
  const barW = 400 * u;
  const countX = barL + barW + barH * 0.45 + 22 * u;
  const iconSize = 52 * u;
  const iconX = right - iconSize / 2;
  // Нагорода стоїть на лінії шкали, тож текст над нею може займати всю ширину
  const textW = right - left;

  const row = ( y: number, text: string, n: number, goal: number, col: number, textCol: string ) =>
  {
    c.add( fitText( label( scene, left, y, text, 27 * u, textCol, false ).setOrigin( 0, 0.5 ), textW ) );
    const line = y + 42 * u;
    const bar = gauge( scene, barL + barW / 2, line, barW, barH, col );
    bar.set( n / goal );
    c.add( bar.box );
    c.add( label( scene, countX, line, `${ n }/${ goal }`, 24 * u, inkHex(), false ).setOrigin( 0, 0.5 ) );
    return line;
  };

  const ROW = 96 * u;
  const top = -ch / 2 + 132 * u;
  tasks().forEach( ( tk, i ) =>
  {
    const line = row( top + i * ROW, t( TASK_TEXT[ tk.kind ] ), tk.n, tk.goal, COLORS.blue, inkHex() );
    const coin = scene.add.image( iconX, line, 'coin' );
    coin.setScale( iconSize / coin.height );
    c.add( coin );
    c.add( label( scene, iconX - iconSize / 2 - 8 * u, line, '+' + tk.coins, 30 * u, '#8a5a2a', false ).setOrigin( 1, 0.5 ) );
  } );

  // Посилка за кожні TASKS_PER_CHEST завдань — таким самим рядком; коробка стоїть у колонці нагород
  const ready = chestReady();
  const n = ready ? TASKS_PER_CHEST : chestProgress();
  const line = row( top + 3 * ROW + 12 * u, t( 'tasksChest', TASKS_PER_CHEST ), n, TASKS_PER_CHEST, COLORS.green, '#8a5a2a' );
  const box = scene.add.image( iconX - 6 * u, line - 6 * u, scene.textures.exists( 'parcel' ) ? 'parcel' : 'letter' );
  box.setScale( ( iconSize * 1.45 ) / box.height );
  c.add( box );

  // Кнопки внизу: OK, а коли посилка готова — «Відкрити» поруч
  const by = ch / 2 - 66 * u;
  const ok = button( scene, ready ? -130 * u : 0, by, {
    w: 220 * u, h: 76 * u, text: 'OK', size: 32 * u, color: ready ? COLORS.blue : COLORS.green, dark: ready ? COLORS.blueDark : COLORS.greenDark,
    onClick: () =>
    {
      audio.click();
      close();
    }
  } );
  c.add( ok );
  if ( ready )
  {
    scene.tweens.add( { targets: box, angle: { from: -7, to: 7 }, duration: 180, yoyo: true, repeat: -1, repeatDelay: 600, ease: 'Sine.inOut' } );
    c.add( button( scene, 130 * u, by, {
      w: 220 * u, h: 76 * u, text: t( 'chestOpen' ), size: 30 * u, color: COLORS.green, dark: COLORS.greenDark,
      onClick: () =>
      {
        audio.click();
        // Після посилки вікно завдань відкривається знову — з оновленим лічильником
        close( () => openChest( scene, () => openTasks( scene, onClose ) ) );
      }
    } ) );
  }
}
