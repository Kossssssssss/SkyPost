import Phaser from 'phaser';
import type { LevelData, Theme } from '../core/level.ts';
import { groundY } from '../core/level.ts';

// Мешканці рівня: тваринки на землі, на блоках і у воді. Вони живуть самі (стрибають, пасуться, бігають),
// помічають кулю, коли та пролітає поруч (дивляться, підстрибують, тікають, злітають), і радіють доставці.
// Лише декорація: у фізиці їх немає, і стоять вони там, де куля не сідає (не на старті й не біля скриньок)

type Kind = 'rabbit' | 'sheep' | 'crab' | 'fish' | 'goat' | 'marmot' | 'cow' | 'frog' | 'sparrow' | 'cat' | 'owl' | 'duck';

// Як поводиться: стрибун, травоїдний, птах, краб, качка на воді, риба, що вистрибує, спокійний спостерігач
type Way = 'hop' | 'graze' | 'bird' | 'crab' | 'float' | 'leap' | 'watch';

interface KindInfo
{
  tex: string;
  // Висота в одиницях рівня
  h: number;
  way: Way;
  // Наскільки ноги ховаються в траві (додатне — нижче лінії ґрунту)
  sink: number;
}

const KINDS: Record<Kind, KindInfo> = {
  rabbit: { tex: 'a-rabbit', h: 42, way: 'hop', sink: 2 },
  frog: { tex: 'a-frog', h: 26, way: 'hop', sink: 0 },
  marmot: { tex: 'a-marmot', h: 42, way: 'hop', sink: 2 },
  sheep: { tex: 'a-sheep', h: 48, way: 'graze', sink: 3 },
  cow: { tex: 'a-cow', h: 58, way: 'graze', sink: 3 },
  goat: { tex: 'a-goat', h: 54, way: 'graze', sink: 2 },
  sparrow: { tex: 'a-sparrow', h: 19, way: 'bird', sink: 0 },
  crab: { tex: 'a-crab', h: 26, way: 'crab', sink: 0 },
  duck: { tex: 'a-duck', h: 30, way: 'float', sink: 0 },
  fish: { tex: 'a-fish', h: 34, way: 'leap', sink: 0 },
  cat: { tex: 'a-cat', h: 44, way: 'watch', sink: 2 },
  owl: { tex: 'a-owl', h: 42, way: 'watch', sink: 0 }
};

// Хто де живе в кожній темі: на землі, на блоках (скелі, острови, дахи) і у воді
const HOMES: Record<Theme, { ground: Kind[]; top: Kind[]; water: Kind[] }> = {
  meadow: { ground: [ 'rabbit', 'sheep', 'sparrow', 'rabbit', 'sheep' ], top: [ 'sparrow', 'rabbit' ], water: [ 'duck', 'fish' ] },
  sea: { ground: [ 'crab', 'sparrow' ], top: [ 'crab', 'sparrow', 'crab' ], water: [ 'duck', 'fish', 'fish' ] },
  mountain: { ground: [ 'marmot', 'goat', 'sparrow' ], top: [ 'goat', 'marmot', 'sparrow' ], water: [ 'fish', 'duck' ] },
  storm: { ground: [ 'cow', 'frog', 'sparrow', 'cow' ], top: [ 'frog', 'sparrow' ], water: [ 'duck', 'fish' ] },
  night: { ground: [ 'cat', 'frog' ], top: [ 'owl', 'cat', 'owl' ], water: [ 'fish', 'duck' ] }
};

// Куля помічається, коли кошик ближче за NOTICE по горизонталі й не вище за SKY над тваринкою; ближче за FLEE — тікає
const NOTICE = 190;
const FLEE = 95;
const SKY = 280;

interface Critter
{
  kind: Kind;
  info: KindInfo;
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  k: number;
  // Куди дивиться: 1 — праворуч (так намальовано), -1 — ліворуч
  face: number;
  // До наступної власної дії, с
  wait: number;
  busy: boolean;
  // Птах відлетів: повернеться, коли куля буде далеко
  away: boolean;
  // Уже помітили кулю в цей приліт (скидається, коли вона відлетить)
  seen: boolean;
}

export class Critters
{
  private scene: Phaser.Scene;
  private list: Critter[] = [];
  private objects: Phaser.GameObjects.GameObject[] = [];
  private timers: Phaser.Time.TimerEvent[] = [];

  constructor( scene: Phaser.Scene, lvl: LevelData, depthGround: number, depthTop: number )
  {
    this.scene = scene;
    const home = HOMES[ lvl.theme ];
    if ( !home )
    {
      return;
    }
    // Однаковий набір тваринок на кожній спробі рівня
    const rnd = new Phaser.Math.RandomDataGenerator( [ 'critters-' + lvl.id ] );
    const gy = groundY( lvl );
    const avoid: [ number, number ][] = [ [ lvl.start.x - 190, lvl.start.x + 130 ] ];
    for ( const tg of lvl.targets )
    {
      avoid.push( [ tg.x - tg.w / 2 - 50, tg.x + tg.w / 2 + 50 ] );
    }
    const free = ( x: number, pad = 0 ) => !avoid.some( ( [ a, b ] ) => x > a - pad && x < b + pad );
    const onGroundBlock = ( x: number ) => lvl.blocks.some( ( b ) => b.y + b.h >= gy - 2 && x > b.x - 30 && x < b.x + b.w + 30 );
    const budget = Math.min( 9, Math.round( lvl.width / 320 ) );
    let made = 0;
    const put = ( kind: Kind, x: number, y: number, depth: number ) =>
    {
      this.spawn( kind, x, y, depth, rnd );
      avoid.push( [ x - 45, x + 45 ] );
      made++;
    };

    // На блоках: скелі, острови, дахи — по одній тваринці на широкий блок, не там, де скринька чи старт
    for ( const b of rnd.shuffle( [ ...lvl.blocks ] ) )
    {
      if ( made >= Math.ceil( budget / 2 ) || b.w < 70 )
      {
        continue;
      }
      const x = b.x + b.w * rnd.realInRange( 0.25, 0.75 );
      const hasTarget = lvl.targets.some( ( tg ) => Math.abs( tg.y - b.y ) < 6 && tg.x > b.x - 40 && tg.x < b.x + b.w + 40 );
      if ( hasTarget || !free( x ) || ( Math.abs( lvl.start.y - b.y ) < 6 && lvl.start.x > b.x && lvl.start.x < b.x + b.w ) )
      {
        continue;
      }
      put( rnd.pick( home.top ), x, b.y, depthTop );
    }

    if ( !lvl.water )
    {
      // Земля: точки з кроком, що трохи гуляє, між стартом і краєм рівня
      for ( let x = 140 + rnd.between( 0, 160 ); x < lvl.width - 120 && made < budget; x += rnd.between( 240, 420 ) )
      {
        if ( free( x ) && !onGroundBlock( x ) )
        {
          put( rnd.pick( home.ground ), x, gy, depthGround );
        }
      }
    }
    else
    {
      // Вода: качки пливуть, риба час від часу вистрибує (лише там, де немає острова)
      const n = Math.max( 2, Math.round( lvl.width / 650 ) );
      for ( let i = 0, tries = 0; i < n && tries < 40; tries++ )
      {
        const x = rnd.between( 160, lvl.width - 160 );
        if ( free( x, 20 ) && !onGroundBlock( x ) )
        {
          const kind = rnd.pick( home.water );
          this.spawn( kind, x, gy, kind === 'fish' ? 3.9 : 4.05, rnd );
          avoid.push( [ x - 60, x + 60 ] );
          i++;
        }
      }
    }
  }

  private spawn( kind: Kind, x: number, y: number, depth: number, rnd: Phaser.Math.RandomDataGenerator ): void
  {
    const info = KINDS[ kind ];
    if ( !this.scene.textures.exists( info.tex ) )
    {
      return;
    }
    const img = this.scene.add.image( x, y + info.sink, info.tex ).setOrigin( 0.5, 1 ).setDepth( depth );
    const k = info.h / img.height;
    img.setScale( k );
    const face = rnd.pick( [ 1, -1 ] );
    img.setFlipX( face < 0 );
    if ( info.way === 'leap' )
    {
      img.setVisible( false );
    }
    this.objects.push( img );
    this.list.push( { kind, info, img, x, y: y + info.sink, k, face, wait: rnd.realInRange( 0.5, 4 ), busy: false, away: false, seen: false } );
  }

  private look( c: Critter, dir: number ): void
  {
    if ( dir !== 0 && Math.sign( dir ) !== c.face )
    {
      c.face = Math.sign( dir );
      c.img.setFlipX( c.face < 0 );
    }
  }

  // Підскок на місці або з кроком убік; squash на приземленні
  private hop( c: Critter, height: number, dx = 0, ms = 260, then?: () => void ): void
  {
    c.busy = true;
    const tw = this.scene.tweens;
    const x0 = c.img.x;
    tw.add( {
      targets: c.img, y: c.y - height, duration: ms / 2, ease: 'Quad.out', yoyo: true,
      onComplete: () =>
      {
        tw.add( { targets: c.img, scaleY: c.k * 0.82, scaleX: c.k * 1.12, duration: 70, yoyo: true, onComplete: () =>
        {
          c.busy = false;
          then?.();
        } } );
      }
    } );
    if ( dx )
    {
      tw.add( { targets: c.img, x: x0 + dx, duration: ms, ease: 'Linear' } );
    }
  }

  private wobble( c: Critter, a: number, ms: number, times = 2 ): void
  {
    this.scene.tweens.add( { targets: c.img, angle: { from: -a, to: a }, duration: ms / ( times * 2 ), yoyo: true, repeat: times - 1, onComplete: () => c.img.setAngle( 0 ) } );
  }

  // Птах зривається й летить геть, змахуючи крилами; повернеться пізніше
  private flyAway( c: Critter, dir: number ): void
  {
    c.busy = true;
    c.away = true;
    const tw = this.scene.tweens;
    this.look( c, dir );
    let f = 0;
    const flap = this.scene.time.addEvent( { delay: 70, loop: true, callback: () =>
    {
      f++;
      c.img.setTexture( f % 2 ? 'a-sparrow-up' : 'a-sparrow-down' );
    } } );
    this.timers.push( flap );
    c.img.setTexture( 'a-sparrow-up' );
    tw.add( { targets: c.img, x: c.img.x + dir * 320, y: c.y - 260, duration: 1500, ease: 'Quad.in' } );
    tw.add( {
      targets: c.img, alpha: 0, delay: 1000, duration: 500,
      onComplete: () =>
      {
        flap.remove();
        c.img.setTexture( 'a-sparrow' ).setPosition( c.x, c.y ).setAlpha( 0 );
        c.busy = false;
      }
    } );
  }

  // Риба вистрибує дугою з води й пірнає назад з бризками
  private leap( c: Critter ): void
  {
    c.busy = true;
    const dir = c.face;
    const img = c.img;
    const h = 70 + Math.random() * 40;
    img.setVisible( true ).setPosition( c.x - dir * 40, c.y + 30 ).setAngle( -dir * 50 );
    this.splash( c.x - dir * 40, c.y );
    const tw = this.scene.tweens;
    tw.add( { targets: img, x: c.x + dir * 40, duration: 900, ease: 'Linear' } );
    tw.add( { targets: img, y: c.y - h, duration: 450, ease: 'Quad.out', yoyo: true } );
    tw.add( {
      targets: img, angle: dir * 60, duration: 900, ease: 'Sine.inOut',
      onComplete: () =>
      {
        this.splash( c.x + dir * 40, c.y );
        img.setVisible( false );
        c.face = -dir;
        img.setFlipX( c.face < 0 );
        c.busy = false;
      }
    } );
  }

  private splash( x: number, y: number ): void
  {
    const tex = this.scene.textures.exists( 'p-blob' ) ? 'p-blob' : 'dot';
    if ( !this.scene.textures.exists( tex ) )
    {
      return;
    }
    const k = 9 / ( this.scene.textures.get( tex ).getSourceImage().width || 9 );
    const em = this.scene.add.particles( x, y, tex, {
      speedX: { min: -60, max: 60 }, speedY: { min: -150, max: -60 }, gravityY: 400, lifespan: 600,
      scale: { start: k, end: k * 0.4 }, alpha: { start: 0.9, end: 0 }, tint: [ 0xd8eef4, 0xffffff ], emitting: false
    } ).setDepth( 4.1 );
    em.explode( 8 );
    this.scene.time.delayedCall( 700, () => em.destroy() );
  }

  // Власне життя, коли куля далеко
  private idle( c: Critter ): void
  {
    const rnd = Math.random();
    switch ( c.info.way )
    {
      case 'hop':
        this.hop( c, 6 + rnd * 6, rnd < 0.5 ? c.face * 14 : 0 );
        if ( rnd < 0.5 )
        {
          c.x += c.face * 14;
        }
        break;
      case 'graze':
        // Пасеться: хилиться до трави, іноді робить кілька кроків
        if ( rnd < 0.6 )
        {
          this.scene.tweens.add( { targets: c.img, angle: c.face * 6, duration: 500, yoyo: true, hold: 600, ease: 'Sine.inOut' } );
        }
        else
        {
          const dx = c.face * 22;
          c.x += dx;
          this.scene.tweens.add( { targets: c.img, x: c.x, duration: 1400, ease: 'Sine.inOut' } );
          this.scene.tweens.add( { targets: c.img, y: c.y - 2, duration: 175, yoyo: true, repeat: 3 } );
        }
        break;
      case 'bird':
        if ( !c.away )
        {
          this.hop( c, 5, 0, 180 );
          if ( rnd < 0.4 )
          {
            this.look( c, -c.face );
          }
        }
        break;
      case 'crab':
        // Боком туди-сюди
        c.x += ( rnd < 0.5 ? -1 : 1 ) * 18;
        this.scene.tweens.add( { targets: c.img, x: c.x, duration: 600, ease: 'Sine.inOut' } );
        this.scene.tweens.add( { targets: c.img, angle: { from: -6, to: 6 }, duration: 100, yoyo: true, repeat: 2, onComplete: () => c.img.setAngle( 0 ) } );
        break;
      case 'leap':
        this.leap( c );
        break;
      case 'watch':
        if ( rnd < 0.5 )
        {
          this.look( c, -c.face );
        }
        else
        {
          this.scene.tweens.add( { targets: c.img, angle: c.face * 8, duration: 400, yoyo: true, hold: 500, ease: 'Sine.inOut' } );
        }
        break;
    }
  }

  // Куля поруч: кожен вид по-своєму
  private notice( c: Critter, dx: number, close: boolean ): void
  {
    // dx — від тваринки до кулі; тікають у протилежний бік
    const away = dx > 0 ? -1 : 1;
    switch ( c.info.way )
    {
      case 'hop':
        if ( close )
        {
          this.look( c, away );
          c.x += away * 36;
          this.hop( c, 16, away * 36, 280, () =>
          {
            c.x += away * 30;
            this.hop( c, 12, away * 30, 240 );
          } );
        }
        else
        {
          this.look( c, dx );
          this.hop( c, 14 );
        }
        break;
      case 'graze':
        this.look( c, dx );
        this.hop( c, close ? 14 : 8, 0, 300 );
        this.wobble( c, 6, 500 );
        break;
      case 'bird':
        this.flyAway( c, away );
        break;
      case 'crab':
        // Здіймає клешні й тікає боком
        c.busy = true;
        c.x += away * 50;
        this.scene.tweens.add( { targets: c.img, scaleY: c.k * 1.15, duration: 120, yoyo: true } );
        this.scene.tweens.add( { targets: c.img, x: c.x, duration: 500, ease: 'Quad.out', onComplete: () => { c.busy = false; } } );
        this.wobble( c, 10, 500, 4 );
        break;
      case 'float':
        this.look( c, away );
        c.x += away * 40;
        c.busy = true;
        this.scene.tweens.add( { targets: c.img, x: c.x, duration: 900, ease: 'Sine.out', onComplete: () => { c.busy = false; } } );
        this.wobble( c, 8, 600, 3 );
        break;
      case 'leap':
        this.leap( c );
        break;
      case 'watch':
        this.look( c, dx );
        this.hop( c, close ? 12 : 6, 0, 260 );
        break;
    }
  }

  // Куля — позиція кошика (x, y) у світі; dt — секунди симуляції
  update( dt: number, bx: number, by: number, active: boolean ): void
  {
    const view = this.scene.cameras.main.worldView;
    for ( const c of this.list )
    {
      // Поза кадром нічого не робимо — і так не видно
      if ( c.x < view.x - 100 || c.x > view.right + 100 )
      {
        continue;
      }
      const dx = bx - c.x;
      const near = active && Math.abs( dx ) < NOTICE && c.y - by < SKY && c.y - by > -40;
      if ( c.away )
      {
        // Птах повертається на своє місце, коли куля вже далеко
        if ( !c.busy && Math.abs( dx ) > NOTICE * 2.5 )
        {
          c.away = false;
          c.seen = false;
          this.scene.tweens.add( { targets: c.img, alpha: 1, duration: 600 } );
        }
        continue;
      }
      if ( c.busy )
      {
        continue;
      }
      if ( near && !c.seen )
      {
        c.seen = true;
        this.notice( c, dx, Math.abs( dx ) < FLEE );
        c.wait = 1.5 + Math.random() * 2;
        continue;
      }
      if ( !near && Math.abs( dx ) > NOTICE * 1.5 )
      {
        c.seen = false;
      }
      if ( c.info.way === 'float' )
      {
        c.img.y = c.y + Math.sin( this.scene.time.now / 500 + c.x ) * 2;
      }
      c.wait -= dt;
      if ( c.wait <= 0 )
      {
        c.wait = c.info.way === 'leap' ? 3 + Math.random() * 5 : 1.8 + Math.random() * 3.5;
        this.idle( c );
      }
    }
  }

  // Доставка чи перемога: усі, кого видно, радісно підстрибують (птахи — коротким пурханням)
  cheer(): void
  {
    const view = this.scene.cameras.main.worldView;
    this.list.forEach( ( c, i ) =>
    {
      if ( c.busy || c.away || c.x < view.x - 50 || c.x > view.right + 50 || c.info.way === 'leap' )
      {
        return;
      }
      this.scene.time.delayedCall( i * 90 + Math.random() * 150, () =>
      {
        if ( !c.img.active || c.busy || c.away )
        {
          return;
        }
        this.hop( c, c.info.way === 'graze' ? 12 : 18, 0, 280, () =>
        {
          if ( !c.busy && !c.away )
          {
            this.hop( c, 10, 0, 220 );
          }
        } );
        if ( this.scene.textures.exists( 'p-heart' ) && i % 2 === 0 )
        {
          const k = 12 / this.scene.textures.get( 'p-heart' ).getSourceImage().width;
          const em = this.scene.add.particles( c.x, c.y - c.info.h, 'p-heart', {
            speedY: { min: -70, max: -40 }, speedX: { min: -20, max: 20 }, lifespan: 900,
            scale: { start: k, end: k * 0.5 }, alpha: { start: 1, end: 0 }, emitting: false
          } ).setDepth( 11 );
          em.explode( 2 );
          this.scene.time.delayedCall( 1000, () => em.destroy() );
        }
      } );
    } );
  }

  destroy(): void
  {
    this.timers.forEach( ( tm ) => tm.remove() );
    this.timers = [];
    for ( const c of this.list )
    {
      this.scene.tweens.killTweensOf( c.img );
    }
    for ( const o of this.objects )
    {
      o.destroy();
    }
    this.objects = [];
    this.list = [];
  }
}
