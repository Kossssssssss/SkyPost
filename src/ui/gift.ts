import Phaser from 'phaser';
import { t, tn } from '../core/i18n.ts';
import { claimGift, giftAt } from '../core/gifts.ts';
import { claimChest } from '../core/tasks.ts';
import { save, persist } from '../core/save.ts';
import { trailLook, type Skin } from '../core/skins.ts';
import { audio } from '../core/audio.ts';
import { skinFit } from './balloonView.ts';
import { button, label, panel, uiScale, fitText, fadeIn, popIn, COLORS, inkHex } from './widgets.ts';

// Посилка розкривається з першого натискання (кілька натискань гравці сприймали як баг)
const TAPS = 1;

// Картинка скіна: оболонка, кошик чи пілот — одним малюнком, шлейф — дугою з частинок. size — найбільший бік
export function skinIcon( scene: Phaser.Scene, sk: Skin, size: number ): Phaser.GameObjects.Container
{
  const c = scene.add.container( 0, 0 );
  if ( sk.slot === 'trail' )
  {
    const look = trailLook( scene, sk );
    if ( look )
    {
      for ( let k = 0; k < 5; k++ )
      {
        const img = scene.add.image( -size * 0.4 + k * size * 0.2, Math.sin( k ) * size * 0.08, look.tex );
        img.setScale( ( 0.5 + k * 0.12 ) * ( size / 150 ) * look.k * ( look.painted ? 2.2 : 1.3 ) );
        if ( look.tint )
        {
          const col = look.tint[ k % look.tint.length ];
          img.setTint( col === 0xffffff ? 0xa8bcd8 : col );
        }
        c.add( img );
      }
    }
    return c;
  }
  const key = ( sk.slot === 'envelope' ? 'env:' : sk.slot === 'basket' ? 'bas:' : 'plt:' ) + sk.id;
  const img = scene.add.image( 0, 0, key );
  const f = sk.slot === 'envelope' ? { x: 1, y: 1 } : skinFit( scene, key );
  const k = size / Math.max( img.width, img.height );
  img.setScale( k * f.x, k * f.y );
  c.add( img );
  return c;
}

// Що з'являється з розкритої коробки: малює вміст у вікні c (cw × ch) і повертає те, що має вискочити по черзі
type Fill = ( c: Phaser.GameObjects.Container, root: Phaser.GameObjects.Container, cw: number, ch: number, close: ( equipped: boolean ) => void ) => Phaser.GameObjects.GameObject[];

// Вікно посилки поверх будь-якої сцени: коробка падає, гравець натискає — вона розкривається, і з'являється вміст
function parcelWindow( scene: Phaser.Scene, title: string, fill: Fill, onClose: ( equipped: boolean ) => void ): void
{
  const u = uiScale();
  const w = scene.scale.width;
  const h = scene.scale.height;
  const root = scene.add.container( 0, 0 ).setDepth( 5000 );
  const dim = scene.add.rectangle( 0, 0, w, h, 0x101830, 0.6 ).setOrigin( 0 ).setInteractive();
  root.add( dim );
  fadeIn( scene, dim );
  const cw = 640 * u;
  const ch = 640 * u;
  const c = scene.add.container( w / 2, h / 2 );
  root.add( c );
  c.add( panel( scene, cw, ch ) );
  popIn( scene, c );
  c.add( fitText( label( scene, 0, -ch / 2 + 62 * u, title, 52 * u, inkHex(), false ), cw - 120 * u ) );

  const boxY = -10 * u;
  const box = scene.add.image( 0, boxY, scene.textures.exists( 'parcel' ) ? 'parcel' : 'letter' );
  const bk = ( 240 * u ) / Math.max( box.width, box.height );
  box.setScale( bk );
  c.add( box );
  box.y = -ch * 0.6;
  scene.tweens.add( { targets: box, y: boxY, duration: 560, delay: 120, ease: 'Bounce.out' } );
  const tap = label( scene, 0, ch / 2 - 110 * u, t( 'giftTap' ), 34 * u, inkHex(), false );
  c.add( tap );
  scene.tweens.add( { targets: tap, scale: 1.08, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut' } );

  const shake = ( a: number ) =>
  {
    scene.tweens.add( { targets: box, angle: { from: -a, to: a }, duration: 60, yoyo: true, repeat: 2, onComplete: () => box.setAngle( 0 ) } );
  };
  // Коробка сама час від часу ворушиться: всередині щось є
  const idle = scene.time.addEvent( { delay: 1500, startAt: 300, loop: true, callback: () => shake( 5 ) } );

  const sparks = ( n: number, spread: number ) =>
  {
    if ( !scene.textures.exists( 'p-star' ) )
    {
      return;
    }
    const k = ( 22 * u ) / scene.textures.get( 'p-star' ).getSourceImage().width;
    const em = scene.add.particles( w / 2, h / 2 + boxY, 'p-star', {
      speed: { min: spread * 0.4, max: spread }, lifespan: 800, gravityY: 300 * u, rotate: { min: 0, max: 360 },
      scale: { start: k, end: k * 0.3 }, alpha: { start: 1, end: 0 }, tint: [ 0xffe07a, 0xffffff, 0xf0b84a ], emitting: false
    } );
    root.add( em );
    em.explode( n );
    scene.time.delayedCall( 1000, () => em.destroy() );
  };

  let taps = 0;
  let opened = false;
  let closing = false;

  const close = ( equipped: boolean ) =>
  {
    if ( closing )
    {
      return;
    }
    closing = true;
    audio.click();
    scene.tweens.add( {
      targets: root, alpha: 0, duration: 200,
      onComplete: () =>
      {
        root.destroy();
        onClose( equipped );
      }
    } );
  };

  const reveal = () =>
  {
    opened = true;
    idle.remove();
    tap.destroy();
    audio.stamp();
    scene.time.delayedCall( 150, () => audio.win() );
    scene.tweens.add( { targets: box, scale: bk * 1.6, alpha: 0, duration: 200, ease: 'Quad.out', onComplete: () => box.destroy() } );
    sparks( 26, 420 * u );
    if ( scene.textures.exists( 'p-letter' ) )
    {
      const k = ( 30 * u ) / scene.textures.get( 'p-letter' ).getSourceImage().width;
      const em = scene.add.particles( w / 2, h / 2 + boxY, 'p-letter', {
        speed: { min: 160 * u, max: 420 * u }, angle: { min: 200, max: 340 }, lifespan: 1400, gravityY: 420 * u,
        rotate: { min: -180, max: 180 }, scale: { start: k, end: k * 0.7 }, alpha: { start: 1, end: 0 }, emitting: false
      } );
      root.add( em );
      em.explode( 10 );
      scene.time.delayedCall( 1500, () => em.destroy() );
    }
    const late = fill( c, root, cw, ch, close );
    late.forEach( ( o, i ) =>
    {
      const tr = o as unknown as Phaser.GameObjects.Components.Transform;
      tr.setScale( 0 );
      scene.tweens.add( { targets: o, scale: 1, duration: 300, delay: 350 + i * 120, ease: 'Back.out' } );
    } );
  };

  dim.on( 'pointerdown', () =>
  {
    if ( opened )
    {
      return;
    }
    taps++;
    audio.click();
    scene.tweens.add( { targets: box, scaleX: bk * 1.14, scaleY: bk * 0.86, duration: 80, yoyo: true, ease: 'Quad.out' } );
    shake( 6 + taps * 4 );
    sparks( 4 + taps * 3, 200 * u );
    if ( taps >= TAPS )
    {
      scene.time.delayedCall( 160, reveal );
    }
  } );
}

// Довкола нової речі тихо мерехтять зірочки
function glitter( scene: Phaser.Scene, root: Phaser.GameObjects.Container, u: number ): void
{
  if ( !scene.textures.exists( 'p-star' ) )
  {
    return;
  }
  const k = ( 18 * u ) / scene.textures.get( 'p-star' ).getSourceImage().width;
  const glit = scene.add.particles( scene.scale.width / 2, scene.scale.height / 2 - 20 * u, 'p-star', {
    x: { min: -150 * u, max: 150 * u }, y: { min: -130 * u, max: 110 * u }, lifespan: 900, frequency: 140,
    scale: { start: 0, end: k, ease: 'Sine.out' }, alpha: { start: 1, end: 0 }, tint: [ 0xffe07a, 0xffffff ]
  } );
  root.add( glit );
}

// Посилка за рівень: вилітає скін, і його можна одразу вдягнути. Посилка вважається відкритою лише після розкриття,
// тож якщо вікно закрилось раніше (зміна сцени), вона чекатиме на мапі
export function openGift( scene: Phaser.Scene, levelId: string, onClose: ( equipped: boolean ) => void ): void
{
  const sk = giftAt( levelId );
  if ( !sk )
  {
    onClose( false );
    return;
  }
  parcelWindow( scene, t( 'giftTitle' ), ( c, root, cw, ch, close ) =>
  {
    const u = uiScale();
    const res = claimGift( levelId );
    const icon = skinIcon( scene, sk, 230 * u );
    icon.y = -20 * u;
    icon.setScale( 0 );
    c.add( icon );
    scene.tweens.add( {
      targets: icon, scale: 1, duration: 480, ease: 'Back.out',
      onComplete: () => scene.tweens.add( { targets: icon, y: icon.y - 10 * u, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' } )
    } );
    glitter( scene, root, u );
    const nameY = ch / 2 - 185 * u;
    const name = fitText( label( scene, 0, nameY, t( 'giftNew', tn( sk.name ) ), 38 * u, '#b05ad8', false ), cw - 100 * u );
    c.add( name );
    const late: Phaser.GameObjects.GameObject[] = [ name ];
    if ( res && res.coins > 0 )
    {
      const ct = fitText( label( scene, 0, nameY + 40 * u, t( 'giftCoins', res.coins ), 26 * u, inkHex(), false ), cw - 100 * u );
      c.add( ct );
      late.push( ct );
    }
    const by = ch / 2 - 92 * u;
    const equipped = save().equip[ sk.slot ] === sk.id;
    if ( !equipped )
    {
      late.push( c.add( button( scene, -140 * u, by, {
        w: 200 * u, h: 76 * u, text: t( 'later' ), size: 30 * u, color: COLORS.blue, dark: COLORS.blueDark,
        onClick: () => close( false )
      } ) ).last! );
      late.push( c.add( button( scene, 115 * u, by, {
        w: 270 * u, h: 76 * u, text: t( 'equip' ), size: 32 * u, color: COLORS.green, dark: COLORS.greenDark,
        onClick: () =>
        {
          save().equip[ sk.slot ] = sk.id;
          persist();
          close( true );
        }
      } ) ).last! );
    }
    else
    {
      late.push( c.add( button( scene, 0, by, {
        w: 260 * u, h: 76 * u, text: 'OK', size: 32 * u, color: COLORS.green, dark: COLORS.greenDark,
        onClick: () => close( false )
      } ) ).last! );
    }
    return late;
  }, onClose );
}

// Посилка листоноші за кожні кілька виконаних завдань: з коробки висипаються монети
export function openChest( scene: Phaser.Scene, onClose: () => void ): void
{
  parcelWindow( scene, t( 'chestTitle' ), ( c, root, cw, ch, close ) =>
  {
    const u = uiScale();
    const coins = claimChest();
    const coin = scene.add.image( 0, -30 * u, 'coin' );
    coin.setScale( 0 );
    c.add( coin );
    const ck = ( 190 * u ) / coin.height;
    scene.tweens.add( {
      targets: coin, scale: ck, duration: 480, ease: 'Back.out',
      onComplete: () => scene.tweens.add( { targets: coin, y: coin.y - 10 * u, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' } )
    } );
    glitter( scene, root, u );
    const amount = fitText( label( scene, 0, ch / 2 - 175 * u, t( 'chestCoins', coins ), 44 * u, '#8a5a2a', false ), cw - 100 * u );
    c.add( amount );
    const ok = c.add( button( scene, 0, ch / 2 - 92 * u, {
      w: 260 * u, h: 76 * u, text: 'OK', size: 32 * u, color: COLORS.green, dark: COLORS.greenDark,
      onClick: () => close( false )
    } ) ).last!;
    return [ amount, ok ];
  }, () => onClose() );
}
