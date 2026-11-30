import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene.ts';
import { t, type TextKey } from '../core/i18n.ts';
import { hintPanel, inkHex, label, wrapText } from './widgets.ts';
import { milestone } from '../platform/analytics.ts';

// Навчання на першому рівні: по одному короткому кроку, кожен із маркером у світі гри
export type TutStep = 'hold' | 'release' | 'stamp' | 'land' | 'done';

// Кроки для аналітики: номер у назві, щоб воронка навчання йшла по порядку (stamp буває пропущено)
const STEP_NO: Record<TutStep, number> = { hold: 1, release: 2, stamp: 3, land: 4, done: 5 };

// Кінчик пальця на полотні tut-hand-up (частки ширини й висоти)
export const HAND_TIP = { x: 0.343, y: 0.01 };
// Зсув кінчика натиснутого пальця (tut-hand-down) від HAND_TIP — звідти розходяться кільця
const PRESS_TIP = { x: 0.097, y: 0.063 };
// Цикл жесту «натисни»: коротко піднято, довше натиснуто (з кільцями в мить дотику)
const HOLD_CYCLE = 1.6;
const HOLD_UP = 0.4;
// Скільки рука «відпусти» ще видна після того, як гравець відпустив (останні 0.3 с згасає)
const RELEASE_LINGER = 1.2;
// Висота руки на екрані (у частках u) і де стоїть кінчик пальця (частки ширини й висоти екрана)
const HAND_H = 240;
const HAND_POS = { x: 0.78, y: 0.58 };

// tap — жест «натисни» по колу; pressed — палець натиснутий і стоїть; up — палець піднятий («відпусти»)
type HandMode = 'tap' | 'pressed' | 'up' | 'hidden';

const TEXT: Record<Exclude<TutStep, 'done'>, TextKey> = {
  hold: 'tut_hold',
  release: 'tut_release',
  stamp: 'tut_stamp',
  land: 'tut_land'
};

export class Tutorial
{
  step: TutStep;
  private scene: Phaser.Scene;
  private layer: Phaser.GameObjects.Container;
  private u: number;
  private bubble?: Phaser.GameObjects.Container;
  private g: Phaser.GameObjects.Graphics;
  private hand?: Phaser.GameObjects.Image;
  private handT = 0;
  private handMode: HandMode = 'hidden';
  private visT = 0;
  private releasedT = 0;
  private t = 0;
  private airborne = 0;
  private calm = 0;
  private stepT = 0;

  constructor( scene: Phaser.Scene, layer: Phaser.GameObjects.Container, u: number, step: TutStep )
  {
    this.scene = scene;
    this.layer = layer;
    this.u = u;
    this.step = step;
    this.report();
    this.g = scene.add.graphics();
    layer.add( this.g );
    if ( scene.textures.exists( 'tut-hand-up' ) && scene.textures.exists( 'tut-hand-down' ) )
    {
      // Початок координат — кінчик піднятого пальця: натиснутий кадр на тому ж полотні, тож його палець сам опускається
      this.hand = scene.add.image( 0, 0, 'tut-hand-up' ).setOrigin( HAND_TIP.x, HAND_TIP.y ).setVisible( false );
      layer.add( this.hand );
    }
    this.showText();
  }

  destroy(): void
  {
    this.g.destroy();
    this.hand?.destroy();
    this.bubble?.destroy();
  }

  private go( step: TutStep ): void
  {
    this.step = step;
    this.releasedT = 0;
    this.stepT = 0;
    this.report();
    this.showText();
  }

  // Раз на гравця: до якого кроку навчання він дійшов
  private report(): void
  {
    milestone( `t${ STEP_NO[ this.step ] }_${ this.step }` );
  }

  private showText(): void
  {
    this.bubble?.destroy();
    this.bubble = undefined;
    if ( this.step === 'done' )
    {
      return;
    }
    const u = this.u;
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    // Панель світла, тож текст темний і без обведення — так він читається на пергаменті
    const tx = label( this.scene, 0, 0, t( TEXT[ this.step ] ), 36 * u, inkHex(), false );
    wrapText( tx, Math.min( w * 0.7, 900 * u ) );
    const c = this.scene.add.container( w / 2, h * 0.27 );
    // Пергамент нижчий за свої кути виглядає рваною смужкою, тож тримаємо мінімальну висоту
    c.add( hintPanel( this.scene, tx.width + 110 * u, Math.max( 150 * u, tx.height + 80 * u ) ) );
    c.add( tx );
    c.setAlpha( 0 );
    this.layer.add( c );
    this.scene.tweens.add( { targets: c, alpha: 1, y: c.y - 10 * u, duration: 260, ease: 'Sine.out' } );
    this.bubble = c;
  }

  update( gs: GameScene, dt: number ): void
  {
    this.t += dt;
    this.stepT += dt;
    const s = gs.s;
    const lvl = gs.lvl;
    // Остання доставка в тому самому кадрі ставить фазу 'won', тож цей крок перевіряємо й після перемоги
    if ( this.step === 'land' && s.target >= lvl.targets.length )
    {
      this.go( 'done' );
    }
    if ( gs.phase === 'play' || gs.phase === 'intro' )
    {
      this.airborne = s.grounded ? 0 : this.airborne + dt;
      this.calm = gs.burning ? 0 : this.calm + dt;
      switch ( this.step )
      {
        case 'hold':
          if ( this.airborne > 0.6 && s.y < lvl.start.y - 120 )
          {
            this.go( 'release' );
          }
          break;
        case 'release':
          // Чекаємо, поки гравець справді відпустить, — так він відчує, що куля сповільнюється сама.
          // Підказка тримається щонайменше 3 с: хто відпустив одразу, все одно встигне її прочитати
          if ( this.calm > 0.8 && this.airborne > 0 && this.stepT > 3 )
          {
            this.go( !s.stamp && s.x < lvl.stamp.x ? 'stamp' : 'land' );
          }
          break;
        case 'stamp':
          if ( s.stamp || s.x > lvl.stamp.x + 60 )
          {
            this.go( 'land' );
          }
          break;
      }
    }
    this.draw( gs, dt );
  }

  private draw( gs: GameScene, dt: number ): void
  {
    const g = this.g;
    const u = this.u;
    g.clear();
    const cam = gs.cameras.main;
    const toScreen = ( x: number, y: number ) => ( { x: ( x - cam.worldView.x ) * cam.zoom, y: ( y - cam.worldView.y ) * cam.zoom } );
    const s = gs.s;
    const lvl = gs.lvl;
    this.drawHand( gs, dt );
    if ( this.step === 'stamp' )
    {
      const p = toScreen( lvl.stamp.x, lvl.stamp.y );
      this.arrow( p.x, p.y - 50 * u * cam.zoom * 0.7 );
    }
    else if ( this.step === 'land' )
    {
      const tg = lvl.targets[ Math.min( s.target, lvl.targets.length - 1 ) ];
      const p = toScreen( tg.x, tg.y - 90 );
      this.arrow( p.x, p.y );
    }
  }

  // Який жест показує рука на цьому кроці
  private pickHandMode( gs: GameScene, dt: number ): HandMode
  {
    switch ( this.step )
    {
      case 'hold':
        // «Натисни», а коли гравець натиснув — палець стоїть натиснутим
        return gs.burning ? 'pressed' : 'tap';
      case 'release':
        // Палець піднятий, поки гравець тримає, і ще трохи після того, як відпустив
        this.releasedT = gs.burning ? 0 : this.releasedT + dt;
        return this.releasedT < RELEASE_LINGER ? 'up' : 'hidden';
      case 'stamp':
        // Поки марку не взято — «натисни, відпусти» по колу: до марки підіймаються короткими натисканнями
        return 'tap';
      default:
        return 'hidden';
    }
  }

  // Рука в правій частині екрана, не на кулі: тиснути можна будь-де
  private drawHand( gs: GameScene, dt: number ): void
  {
    const hand = this.hand;
    if ( !hand )
    {
      return;
    }
    const mode = this.pickHandMode( gs, dt );
    const wasHidden = !hand.visible;
    // Жест щоразу починається спочатку, коли змінюється
    this.handT = mode === this.handMode ? this.handT + dt : 0;
    this.handMode = mode;
    if ( mode === 'hidden' )
    {
      hand.setVisible( false );
      return;
    }
    const u = this.u;
    let down = mode === 'pressed';
    let dy = 0;
    // Рука, що щойно з'явилась, проявляється, а не вистрибує
    this.visT = wasHidden ? 0 : this.visT + dt;
    let alpha = Math.min( 1, this.visT / 0.15 );
    if ( mode === 'tap' )
    {
      const k = this.handT % HOLD_CYCLE;
      down = k >= HOLD_UP;
      if ( !down )
      {
        // Рука підлітає до екрана перед дотиком
        dy = ( 1 - k / HOLD_UP ) * 26 * u;
      }
    }
    else if ( mode === 'up' )
    {
      // Палець відривається: рука трохи відходить угору й так стоїть, а наприкінці згасає
      dy = -Math.min( 1, this.handT / 0.25 ) * 24 * u;
      alpha = Math.min( alpha, ( RELEASE_LINGER - this.releasedT ) / 0.3 );
    }
    const tex = down ? 'tut-hand-down' : 'tut-hand-up';
    const tap = mode === 'tap' && down && hand.texture.key !== tex;
    hand.setTexture( tex );
    hand.setDisplaySize( HAND_H * u * hand.width / hand.height, HAND_H * u );
    const x = this.scene.scale.width * HAND_POS.x;
    const y = this.scene.scale.height * HAND_POS.y;
    if ( tap )
    {
      this.tapRings( x + PRESS_TIP.x * hand.displayWidth, y + PRESS_TIP.y * hand.displayHeight );
    }
    hand.setPosition( x, y + dy );
    hand.setAlpha( alpha );
    hand.setVisible( true );
  }

  // Мить дотику: від кінчика пальця розходяться два акварельні кільця
  private tapRings( x: number, y: number ): void
  {
    if ( !this.scene.textures.exists( 'tut-ring' ) )
    {
      return;
    }
    const u = this.u;
    for ( let i = 0; i < 2; i++ )
    {
      const r = this.scene.add.image( x, y, 'tut-ring' ).setAlpha( 0.9 );
      r.setDisplaySize( 30 * u, 30 * u );
      const end = r.scaleX * ( 150 / 30 );
      this.layer.addAt( r, this.layer.getIndex( this.hand! ) );
      this.scene.tweens.add( {
        targets: r, scaleX: end, scaleY: end, alpha: 0, duration: 650, delay: i * 160, ease: 'Sine.out',
        onComplete: () => r.destroy()
      } );
    }
  }

  // Стрілка, що підстрибує над ціллю
  private arrow( x: number, y: number ): void
  {
    const g = this.g;
    const u = this.u;
    const bob = Math.sin( this.t * 6 ) * 10 * u;
    const s = 26 * u;
    g.fillStyle( 0x000000, 0.18 );
    g.fillTriangle( x - s + 4 * u, y - s + bob + 6 * u, x + s + 4 * u, y - s + bob + 6 * u, x + 4 * u, y + s * 0.6 + bob + 6 * u );
    g.fillStyle( 0xffd23a, 1 );
    g.fillTriangle( x - s, y - s + bob, x + s, y - s + bob, x, y + s * 0.6 + bob );
    g.lineStyle( 4 * u, 0x24304a, 0.8 );
    g.strokeTriangle( x - s, y - s + bob, x + s, y - s + bob, x, y + s * 0.6 + bob );
  }
}
