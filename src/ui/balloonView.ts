import Phaser from 'phaser';
import { save } from '../core/save.ts';
import { RES } from '../core/art.ts';
import { TOP_OFF } from '../core/sim.ts';

// Мальовані скіни мають різну площу малюнка на однаковому полотні, тож кожен зводимо до еталона:
// кошики — до рамки плетеного (по обох осях), пілоти — до площі лиса (однаково по осях, щоб вуха не стискали тіло)
const REF: Record<string, string> = { bas: 'bas:bas-wicker', plt: 'plt:plt-fox' };
const fitCache = new Map<string, { x: number; y: number }>();

function measure( scene: Phaser.Scene, key: string ): { w: number; h: number; area: number }
{
  const src = scene.textures.get( key ).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const cv = document.createElement( 'canvas' );
  cv.width = src.width;
  cv.height = src.height;
  const ctx = cv.getContext( '2d', { willReadFrequently: true } )!;
  ctx.drawImage( src, 0, 0 );
  const d = ctx.getImageData( 0, 0, cv.width, cv.height ).data;
  let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1, area = 0;
  for ( let y = 0; y < cv.height; y++ )
  {
    for ( let x = 0; x < cv.width; x++ )
    {
      if ( d[ ( y * cv.width + x ) * 4 + 3 ] > 40 )
      {
        area++;
        x0 = Math.min( x0, x );
        x1 = Math.max( x1, x );
        y0 = Math.min( y0, y );
        y1 = Math.max( y1, y );
      }
    }
  }
  return area ? { w: x1 - x0 + 1, h: y1 - y0 + 1, area } : { w: cv.width, h: cv.height, area: cv.width * cv.height };
}

export function skinFit( scene: Phaser.Scene, key: string ): { x: number; y: number }
{
  const hit = fitCache.get( key );
  if ( hit )
  {
    return hit;
  }
  const ref = REF[ key.slice( 0, 3 ) ];
  let fit = { x: 1, y: 1 };
  if ( ref && ref !== key && scene.textures.exists( key ) && scene.textures.exists( ref ) )
  {
    const a = measure( scene, key );
    const b = measure( scene, ref );
    if ( key.startsWith( 'bas' ) )
    {
      fit = { x: b.w / a.w, y: b.h / a.h };
    }
    else
    {
      const k = Math.sqrt( b.area / a.area );
      fit = { x: k, y: k };
    }
  }
  fitCache.set( key, fit );
  return fit;
}

// Події, на які пілот відгукується: підстрибує, присідає, хитається, тремтить, радіє
export type Reaction = 'burn' | 'liftoff' | 'land' | 'bump' | 'stamp' | 'deliver' | 'scare' | 'win' | 'fall';

// Пілот стоїть у кошику низом на цій висоті; підскок піднімає його над краєм кошика
const PILOT_Y = -12;

type AnimKey = 'hop' | 'squash' | 'spin' | 'puff';

export class BalloonView extends Phaser.GameObjects.Container
{
  private env: Phaser.GameObjects.Image;
  private basket: Phaser.GameObjects.Image;
  private pilot: Phaser.GameObjects.Image;
  private flame: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private flick = 0;
  // Намальоване полум'я має три кадри; без них лишається один кодовий
  private flameFrames: string[];
  // Розмір кодового полум'я 24 px завширшки: масштаби нижче розраховані на нього
  private flameK: number;
  // Живий пілот: поточні зсуви від реакцій (підскок, присідання, поворот) і подих оболонки від натискання
  private anim: Record<AnimKey, number> = { hop: 0, squash: 1, spin: 0, puff: 0 };
  private fx: Partial<Record<AnimKey, Phaser.Tweens.Tween>> = {};
  private clock = Math.random() * 10;
  private pilotK = { x: 1, y: 1 };
  private party?: Phaser.Time.TimerEvent;
  private breathe = 1;

  constructor( scene: Phaser.Scene, x: number, y: number )
  {
    super( scene, x, y );
    const k = 1 / RES;
    this.glow = scene.add.image( 0, -30, 'soft' ).setTint( 0xffa040 ).setAlpha( 0 ).setScale( 1.4 ).setBlendMode( Phaser.BlendModes.ADD );
    this.env = scene.add.image( 0, -TOP_OFF, 'env:env-classic' ).setOrigin( 0.5, 0 ).setScale( k );
    this.pilot = scene.add.image( 0, PILOT_Y, 'plt:plt-fox' ).setOrigin( 0.5, 1 ).setScale( k * 0.9 );
    this.basket = scene.add.image( 0, 0, 'bas:bas-wicker' ).setOrigin( 0.5, 1 ).setScale( k );
    this.flame = scene.add.image( 0, -19, 'flame' ).setOrigin( 0.5, 1 ).setScale( 0.5 ).setBlendMode( Phaser.BlendModes.ADD ).setAlpha( 0 );
    this.flameFrames = [ 'flame', 'flame1', 'flame2' ].filter( ( f ) => scene.textures.exists( f ) );
    this.flameK = 24 / this.flame.width;
    if ( this.flameFrames.length > 1 )
    {
      // Намальоване полум'я при додаванні кольорів вицвітає до жовтої плями, тож кладемо його звичайно
      this.flame.setBlendMode( Phaser.BlendModes.NORMAL );
    }
    this.add( [ this.glow, this.env, this.pilot, this.flame, this.basket ] );
    this.applySkins();
    scene.add.existing( this );
    // Пілот живе сам: і в польоті, і над картою, і в магазині
    scene.events.on( 'update', this.tick, this );
    this.once( 'destroy', () =>
    {
      scene.events.off( 'update', this.tick, this );
      this.party?.remove();
      Object.values( this.fx ).forEach( ( tw ) => tw?.stop() );
    } );
  }

  private tick( _time: number, delta: number ): void
  {
    const dt = Math.min( delta, 100 ) / 1000;
    this.clock += dt;
    const a = this.anim;
    // Дихає й гойдається, а від нахилу кулі трохи відхиляється назад, як пасажир на ходу
    const bob = Math.sin( this.clock * 2.6 ) * 1.2;
    const sway = Math.sin( this.clock * 1.8 ) * 0.07;
    this.pilot.y = PILOT_Y - a.hop + bob;
    this.pilot.rotation = sway - this.rotation * 1.8 + a.spin;
    this.pilot.setScale( this.pilotK.x * ( 1 + ( 1 - a.squash ) * 0.6 ), this.pilotK.y * a.squash );
    this.env.setScale( ( 1 / RES ) * ( this.breathe + a.puff * 0.07 ), ( 1 / RES ) * ( 1 - a.puff * 0.02 ) );
  }

  // Одна хвиля значення: від поточного до піку й назад до спокою, times разів
  private kick( key: AnimKey, peak: number, ms: number, times = 1 ): void
  {
    const rest = key === 'squash' ? 1 : 0;
    const from = this.anim[ key ];
    this.fx[ key ]?.stop();
    this.fx[ key ] = this.scene.tweens.addCounter( {
      from: 0, to: 1, duration: ms * times,
      onUpdate: ( tw ) =>
      {
        const p = tw.getValue() ?? 1;
        this.anim[ key ] = rest + ( peak - rest ) * Math.abs( Math.sin( p * Math.PI * times ) ) + ( from - rest ) * ( 1 - p );
      },
      onComplete: () => { this.anim[ key ] = rest; }
    } );
  }

  // Хитання з затуханням: пілот хилиться в обидва боки й заспокоюється
  private wobble( peak: number, ms: number, times = 2 ): void
  {
    this.fx.spin?.stop();
    this.fx.spin = this.scene.tweens.addCounter( {
      from: 0, to: 1, duration: ms,
      onUpdate: ( tw ) =>
      {
        const p = tw.getValue() ?? 1;
        this.anim.spin = peak * Math.sin( p * Math.PI * 2 * times ) * ( 1 - p );
      },
      onComplete: () => { this.anim.spin = 0; }
    } );
  }

  // Мальовані частинки над головою пілота: серця, зірочки
  private emote( tex: string, n: number, tint?: number[] ): void
  {
    if ( !this.scene.textures.exists( tex ) )
    {
      return;
    }
    const k = 16 / ( this.scene.textures.get( tex ).getSourceImage().width || 16 ) * this.scaleX;
    const em = this.scene.add.particles( this.x, this.y - 40 * this.scaleY, tex, {
      speedX: { min: -50, max: 50 }, speedY: { min: -110, max: -50 }, gravityY: 60, lifespan: 1000,
      scale: { start: k, end: k * 0.5 }, alpha: { start: 1, end: 0 }, rotate: { min: -30, max: 30 },
      ...( tint ? { tint } : {} ), emitting: false
    } ).setDepth( this.depth + 1 );
    em.explode( n );
    this.scene.time.delayedCall( 1300, () => em.destroy() );
  }

  react( kind: Reaction ): void
  {
    switch ( kind )
    {
      case 'burn':
        // Натиснули — пілот смикає пальник, оболонка видихає, полум'я спалахує одразу
        this.kick( 'squash', 0.86, 110 );
        this.kick( 'puff', 1, 260 );
        this.flame.setAlpha( 1 );
        break;
      case 'liftoff':
        this.kick( 'hop', 6, 180 );
        break;
      case 'land':
        this.kick( 'squash', 0.84, 120 );
        break;
      case 'bump':
        this.kick( 'squash', 0.72, 140 );
        this.wobble( 0.35, 700, 2 );
        this.emote( 'p-star', 3, [ 0xffe07a ] );
        break;
      case 'stamp':
        this.kick( 'hop', 12, 170 );
        this.wobble( 0.3, 600, 1 );
        this.emote( 'p-star', 4, [ 0xffe07a, 0xffffff ] );
        break;
      case 'deliver':
        this.kick( 'hop', 14, 160, 2 );
        this.emote( 'p-heart', 3 );
        break;
      case 'scare':
        // Пролетіли впритул до небезпеки: пілот здригається й тремтить
        this.kick( 'hop', 5, 120 );
        this.wobble( 0.16, 520, 5 );
        break;
      case 'win':
        // Свято: пілот стрибає в кошику, хитається то в один, то в другий бік, сиплються серця
        this.party?.remove();
        {
          let n = 0;
          const jump = () =>
          {
            this.kick( 'hop', 20, 240 );
            this.wobble( n % 2 ? -0.3 : 0.3, 480, 1 );
            if ( n % 2 === 0 )
            {
              this.emote( 'p-heart', 2 );
            }
            n++;
          };
          jump();
          this.party = this.scene.time.addEvent( { delay: 520, loop: true, callback: jump } );
        }
        break;
      case 'fall':
        this.party?.remove();
        this.wobble( 0.5, 900, 4 );
        this.kick( 'hop', 10, 200 );
        break;
    }
  }

  applySkins( equip = save().equip ): void
  {
    this.env.setTexture( 'env:' + equip.envelope );
    const k = 1 / RES;
    const bk = 'bas:' + equip.basket;
    const pk = 'plt:' + equip.pilot;
    const bf = skinFit( this.scene, bk );
    const pf = skinFit( this.scene, pk );
    this.basket.setTexture( bk ).setScale( k * bf.x, k * bf.y );
    this.pilotK = { x: k * 0.9 * pf.x, y: k * 0.9 * pf.y };
    this.pilot.setTexture( pk ).setScale( this.pilotK.x, this.pilotK.y );
  }

  pose( burning: boolean, heat: number, tilt: number, dt: number ): void
  {
    this.flick += dt * 30;
    const f = burning ? 0.8 + Math.sin( this.flick ) * 0.15 + Math.random() * 0.1 : 0;
    this.flame.setAlpha( Phaser.Math.Linear( this.flame.alpha, f, 0.5 ) );
    this.flame.setScale( ( 0.42 + f * 0.18 ) * this.flameK, ( 0.45 + f * 0.35 ) * this.flameK );
    if ( this.flameFrames.length > 1 )
    {
      // Кадр міняється приблизно 10 разів на секунду: мерехтіння, а не миготіння
      this.flame.setTexture( this.flameFrames[ Math.floor( this.flick / 3 ) % this.flameFrames.length ] );
    }
    this.glow.setAlpha( Phaser.Math.Linear( this.glow.alpha, burning ? 0.35 : heat * 0.1, 0.2 ) );
    this.rotation = Phaser.Math.Linear( this.rotation, tilt, 0.08 );
    // Оболонка трохи «дихає» від жару — ледь помітна віддача на керування (масштаб ставить tick)
    this.breathe = 1 + heat * 0.035;
  }
}
