import Phaser from 'phaser';

// Отримувачі пошти: ліворуч від кожної скриньки стоїть тваринка й чекає листа.
// Поки куля летить саме до її скриньки — махає «сюди, сюди!», а коли куля близько, махає завзятіше й підстрибує.
// Лист долетів — обіймає конверт і радісно стрибає. Щоразу інша тваринка: попередні не повторюються

export const RECEIVERS = [ 'rabbit', 'squirrel', 'hedgehog', 'badger', 'mouse', 'bear', 'pig', 'goose' ];

// Кадри на одному полотні, низ лап на тому самому місці: 0 — лапа вгору, 1 — лапа вбік, 2 — обіймає лист
export const receiverTex = ( kind: string, f: number ): string => `r-${ kind }-${ f }`;

// Висота полотна кадру в одиницях рівня (сама тваринка трохи нижча: над головою місце для піднятої лапи)
const H = 76;
// Тривалість кадру махання, с: звичайне і завзяте (куля ближче за EAGER)
const WAVE = 0.26;
const WAVE_FAST = 0.14;
const EAGER = 420;

// Хто стояв біля скриньок минулого разу: наступного разу беремо інших
let last: string[] = [];

type State = 'wait' | 'wave' | 'got' | 'happy';

interface Receiver
{
  img: Phaser.GameObjects.Image;
  kind: string;
  y: number;
  k: number;
  state: State;
  // Таймер кадру махання і пауз між хвилями
  t: number;
  f: number;
  // До наступного підскоку, с
  hop: number;
  busy: boolean;
}

export class Receivers
{
  private scene: Phaser.Scene;
  private list: Receiver[] = [];

  constructor( scene: Phaser.Scene, mailboxes: Phaser.GameObjects.Image[], depth: number )
  {
    this.scene = scene;
    const pool = RECEIVERS.filter( ( k ) => [ 0, 1, 2 ].every( ( f ) => scene.textures.exists( receiverTex( k, f ) ) ) );
    if ( !pool.length )
    {
      return;
    }
    const used: string[] = [];
    for ( const mb of mailboxes )
    {
      let options = pool.filter( ( k ) => !last.includes( k ) && !used.includes( k ) );
      if ( !options.length )
      {
        options = pool.filter( ( k ) => !used.includes( k ) );
      }
      const kind = Phaser.Utils.Array.GetRandom( options.length ? options : pool ) as string;
      used.push( kind );
      const img = scene.add.image( 0, mb.y, receiverTex( kind, 1 ) ).setOrigin( 0.5, 1 ).setDepth( depth );
      const k = H / img.height;
      img.setScale( k );
      // Впритул ліворуч від скриньки, ледь заходить перед її край
      img.x = mb.x - mb.displayWidth * 0.5 - img.displayWidth * 0.28;
      this.list.push( { img, kind, y: mb.y, k, state: 'wait', t: Math.random(), f: 1, hop: 1 + Math.random() * 2, busy: false } );
    }
    last = used;
  }

  // Куди летить лист: в обійми тваринці (середина тулуба)
  chest( i: number ): { x: number; y: number } | undefined
  {
    const r = this.list[ i ];
    return r ? { x: r.img.x, y: r.y - r.img.displayHeight * 0.35 } : undefined;
  }

  // Активна скринька: її тваринка махає. Ті, кому вже доставили, — щасливі (instant — без свята, напр. з чекпойнта)
  setActive( idx: number, instant = false ): void
  {
    this.list.forEach( ( r, i ) =>
    {
      if ( i < idx )
      {
        if ( r.state !== 'happy' )
        {
          if ( instant )
          {
            r.state = 'happy';
            r.img.setTexture( receiverTex( r.kind, 2 ) );
          }
          else
          {
            // Лист уже летить: тваринка тягнеться до нього, свято — коли долетить (deliver)
            r.state = 'got';
            r.img.setTexture( receiverTex( r.kind, 0 ) );
          }
        }
      }
      else
      {
        r.state = i === idx ? 'wave' : 'wait';
      }
    } );
  }

  private jump( r: Receiver, h: number, ms: number, then?: () => void ): void
  {
    r.busy = true;
    const tw = this.scene.tweens;
    tw.add( {
      targets: r.img, y: r.y - h, duration: ms / 2, ease: 'Quad.out', yoyo: true,
      onComplete: () =>
      {
        tw.add( { targets: r.img, scaleY: r.k * 0.85, scaleX: r.k * 1.1, duration: 70, yoyo: true, onComplete: () =>
        {
          r.busy = false;
          then?.();
        } } );
      }
    } );
  }

  // Лист у руках: обіймає конверт, тричі підстрибує, летять серця
  deliver( i: number ): void
  {
    const r = this.list[ i ];
    if ( !r )
    {
      return;
    }
    r.state = 'happy';
    r.img.setTexture( receiverTex( r.kind, 2 ) );
    r.hop = 2.5;
    this.scene.tweens.killTweensOf( r.img );
    r.img.setPosition( r.img.x, r.y ).setScale( r.k ).setAngle( 0 );
    let n = 0;
    const again = () =>
    {
      if ( ++n < 3 && r.img.active )
      {
        this.jump( r, 18, 300, again );
      }
    };
    this.jump( r, 22, 320, again );
    this.scene.tweens.add( { targets: r.img, angle: { from: -8, to: 8 }, duration: 160, yoyo: true, repeat: 3, onComplete: () => r.img.setAngle( 0 ) } );
    if ( this.scene.textures.exists( 'p-heart' ) )
    {
      const k = 14 / this.scene.textures.get( 'p-heart' ).getSourceImage().width;
      const em = this.scene.add.particles( r.img.x, r.y - r.img.displayHeight * 0.7, 'p-heart', {
        speedY: { min: -110, max: -50 }, speedX: { min: -45, max: 45 }, gravityY: 40, lifespan: 1100,
        scale: { start: k, end: k * 0.5 }, alpha: { start: 1, end: 0 }, emitting: false
      } ).setDepth( r.img.depth + 1 );
      em.explode( 6 );
      this.scene.time.delayedCall( 1200, () => em.destroy() );
    }
  }

  // dt — секунди симуляції; bx, by — кошик кулі
  update( dt: number, bx: number ): void
  {
    for ( const r of this.list )
    {
      const dx = bx - r.img.x;
      switch ( r.state )
      {
        case 'wave':
        {
          // Махає без упину; куля близько — швидше, з підскоками й нахилом до неї
          const eager = Math.abs( dx ) < EAGER;
          r.t += dt;
          if ( r.t >= ( eager ? WAVE_FAST : WAVE ) )
          {
            r.t = 0;
            r.f = 1 - r.f;
            r.img.setTexture( receiverTex( r.kind, r.f ) );
          }
          if ( !r.busy )
          {
            r.img.setAngle( Phaser.Math.Clamp( dx / EAGER, -1, 1 ) * -6 );
          }
          r.hop -= dt;
          if ( eager && r.hop <= 0 && !r.busy )
          {
            r.hop = 0.7 + Math.random() * 0.5;
            this.jump( r, 10, 240 );
          }
          break;
        }
        case 'wait':
          // Чекає своєї черги: зрідка помахає кілька разів і знову стоїть
          r.t += dt;
          if ( r.t > 3 )
          {
            r.t = -1.2;
          }
          if ( r.t < 0 )
          {
            const f = Math.floor( -r.t / 0.3 ) % 2;
            r.img.setTexture( receiverTex( r.kind, f ) );
          }
          else if ( r.img.texture.key !== receiverTex( r.kind, 1 ) )
          {
            r.img.setTexture( receiverTex( r.kind, 1 ) );
          }
          break;
        case 'happy':
          // Тримає лист і час від часу радісно підскакує
          r.hop -= dt;
          if ( r.hop <= 0 && !r.busy )
          {
            r.hop = 1.6 + Math.random() * 1.6;
            this.jump( r, 9, 260 );
          }
          break;
        case 'got':
          break;
      }
    }
  }

  destroy(): void
  {
    for ( const r of this.list )
    {
      this.scene.tweens.killTweensOf( r.img );
      r.img.destroy();
    }
    this.list = [];
  }
}
