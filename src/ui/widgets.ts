import Phaser from 'phaser';
import { audio } from '../core/audio.ts';
import { baseScale } from '../core/art.ts';
import { currentLang, isRtl, noSpaces } from '../core/i18n.ts';

// Шрифт гри покриває лише латиницю й кирилицю; японська, китайська, корейська, тайська й арабська
// беруться із системних шрифтів (у кожної ОС свій), щоб не вантажити кілька мегабайт гліфів
const FALLBACK = '"Segoe UI", "Hiragino Sans", "Yu Gothic UI", "PingFang SC", "Microsoft YaHei", "Malgun Gothic", "Apple SD Gothic Neo", "Leelawadee UI", "Thonburi", Tahoma, Arial, sans-serif';

export let FONT = `"Trebuchet MS", Verdana, ${ FALLBACK }`;

export function setFont( family: string ): void
{
  FONT = `"${ family }", "Trebuchet MS", ${ FALLBACK }`;
}

export const COLORS = {
  ink: 0x24304a,
  primary: 0xff8a2a,
  primaryDark: 0xc85a10,
  blue: 0x3a8ee8,
  blueDark: 0x22589e,
  green: 0x3fb56a,
  greenDark: 0x24804a,
  grey: 0x7a8098,
  greyDark: 0x4a5068,
  panel: 0xfff8ec,
  panelEdge: 0xe0c89a
};

export function hexOf( c: number ): string
{
  return '#' + c.toString( 16 ).padStart( 6, '0' );
}

export function inkHex(): string
{
  return hexOf( COLORS.ink );
}

// Той самий колір, темніший у k разів: обводка й тінь напису беруться з кольору кнопки під ним
export function shade( c: number, k: number ): number
{
  const r = Math.round( ( ( c >> 16 ) & 255 ) * k );
  const g = Math.round( ( ( c >> 8 ) & 255 ) * k );
  const b = Math.round( ( c & 255 ) * k );
  return ( r << 16 ) | ( g << 8 ) | b;
}

// Масштаб інтерфейсу: на дрібних екранах телефонів кнопки більші, щоб влучати пальцем
export function uiScale(): number
{
  const el = document.getElementById( 'game' );
  const short = Math.min( el?.clientWidth || window.innerWidth, el?.clientHeight || window.innerHeight );
  return Phaser.Math.Clamp( 620 / Math.max( 1, short ), 1, 1.75 );
}

// stroke: true — чорнильна обводка, число — обводка цього кольору, false — без обводки
export function label( scene: Phaser.Scene, x: number, y: number, str: string, size: number, color = '#ffffff', stroke: boolean | number = true ): Phaser.GameObjects.Text
{
  const tx = scene.add.text( x, y, str, {
    fontFamily: FONT,
    fontSize: Math.round( size ) + 'px',
    fontStyle: 'bold',
    color,
    align: 'center',
    rtl: isRtl()
  } );
  tx.setOrigin( 0.5 );
  if ( stroke !== false )
  {
    outline( tx, size, stroke === true ? COLORS.ink : stroke );
  }
  return tx;
}

// Обводка товщає разом зі шрифтом; тінь — темніший тон обводки трохи нижче, для глибини й читабельності
export function outline( tx: Phaser.GameObjects.Text, size: number, col: number ): void
{
  tx.setStroke( hexOf( col ), Math.max( 3, size * 0.16 ) );
  const d = shade( col, 0.55 );
  tx.setShadow( 0, Math.max( 1.5, size * 0.07 ), `rgba(${ ( d >> 16 ) & 255 },${ ( d >> 8 ) & 255 },${ d & 255 },0.5)`, Math.max( 2, size * 0.1 ), true, true );
}

// Переносить рядки за шириною. Японська, китайська й тайська пишуться без пробілів, тож там ділимо
// за словами з Intl.Segmenter (а без нього — за символами), інакше рядок просто вилізе за панель
export function wrapText( tx: Phaser.GameObjects.Text, width: number ): void
{
  if ( !noSpaces() )
  {
    tx.setWordWrapWidth( width );
    return;
  }
  const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter( currentLang(), { granularity: 'word' } ) : null;
  tx.setWordWrapCallback( ( text: string ) =>
  {
    const ctx = tx.context;
    tx.style.syncFont( tx.canvas, ctx );
    const out: string[] = [];
    for ( const para of text.split( '\n' ) )
    {
      const parts = seg ? Array.from( seg.segment( para ), ( s ) => s.segment ) : Array.from( para );
      let line = '';
      for ( const p of parts )
      {
        if ( line && ctx.measureText( line + p ).width > width )
        {
          out.push( line );
          line = p.trimStart();
        }
        else
        {
          line += p;
        }
      }
      out.push( line );
    }
    return out;
  } );
}

// Зменшує шрифт, доки напис не влізе в рамку (не дрібніше minK від початкового); не влазить і так — обрізає з «…»
export function fitText( tx: Phaser.GameObjects.Text, maxW: number, maxH = Infinity, minK = 0.62 ): Phaser.GameObjects.Text
{
  const base = parseFloat( String( tx.style.fontSize ) );
  const strokeK = tx.style.strokeThickness / base;
  const k = Math.min( 1, maxW / Math.max( 1, tx.width ), maxH / Math.max( 1, tx.height ) );
  if ( k < 1 )
  {
    const px = base * Math.max( minK, k * 0.98 );
    tx.setFontSize( Math.round( px ) + 'px' );
    if ( strokeK > 0 )
    {
      tx.setStroke( tx.style.stroke as string, Math.max( 3, px * strokeK ) );
    }
  }
  const full = tx.text;
  if ( tx.width > maxW && full.length > 1 )
  {
    let n = full.length - 1;
    while ( n > 1 && tx.setText( full.slice( 0, n ).trimEnd() + '…' ).width > maxW )
    {
      n--;
    }
  }
  return tx;
}

// Плавна поява: сцени, модальні вікна й картки виринають, а не з'являються стрибком
export function popIn( scene: Phaser.Scene, target: Phaser.GameObjects.Container, from = 0.92, duration = 240 ): void
{
  const s = target.scale;
  target.setAlpha( 0 ).setScale( s * from );
  scene.tweens.add( { targets: target, alpha: 1, scale: s, duration, ease: 'Back.out' } );
}

export function fadeIn( scene: Phaser.Scene, target: Phaser.GameObjects.GameObject & { setAlpha( a: number ): unknown }, duration = 220, to = 1 ): void
{
  target.setAlpha( 0 );
  scene.tweens.add( { targets: target, alpha: to, duration, ease: 'Sine.out' } );
}

export interface ButtonOpts
{
  w: number;
  h: number;
  text?: string;
  icon?: string;
  iconScale?: number;
  // Дзеркалити іконку (стрілка «вперед» — та сама, що «назад», перевернута)
  flipIcon?: boolean;
  color?: number;
  dark?: number;
  size?: number;
  onClick: () => void;
}

const HOVER = 1.05;
const PRESS = 0.95;

export class Button extends Phaser.GameObjects.Container
{
  private bg: Phaser.GameObjects.Graphics;
  // Акварельна кнопка: знебарвлений мазок, тонований кольором кнопки; нижня копія темніша — товщина
  private face?: Phaser.GameObjects.NineSlice;
  private edge?: Phaser.GameObjects.NineSlice;
  private opts: ButtonOpts;
  // Квадратна кнопка з самою іконкою: намальована іконка вже на паперовому диску, тож диск і є кнопкою
  private disc = false;
  private discShadow?: Phaser.GameObjects.Image;
  // 0 — кнопка вгорі, 1 — натиснута; тягнеться твіном, щоб натиск ішов плавно
  private press = 0;
  private hover = false;
  private down = false;
  private scaleTw?: Phaser.Tweens.Tween;
  private pressTw?: Phaser.Tweens.Tween;
  private fullText = '';
  txt?: Phaser.GameObjects.Text;
  ico?: Phaser.GameObjects.Image;
  enabled = true;

  constructor( scene: Phaser.Scene, x: number, y: number, opts: ButtonOpts )
  {
    super( scene, x, y );
    this.opts = opts;
    this.bg = scene.add.graphics();
    this.add( this.bg );
    this.disc = scene.textures.exists( 'pk-btn' ) && !opts.text && !!opts.icon?.startsWith( 'i-' ) && Math.abs( opts.w / opts.h - 1 ) < 0.25;
    if ( this.disc )
    {
      // Тінь — той самий диск, затемнений, як у паперової панелі
      this.discShadow = scene.add.image( 3, 7, opts.icon! ).setTint( 0x000000 ).setAlpha( 0.18 );
      this.discShadow.setScale( Math.min( opts.w, opts.h ) / this.discShadow.width ).setFlipX( !!opts.flipIcon );
      this.add( this.discShadow );
    }
    else if ( scene.textures.exists( 'pk-btn' ) )
    {
      this.edge = painted( scene, opts.w, opts.h );
      this.face = painted( scene, opts.w, opts.h );
      this.add( [ this.edge, this.face ] );
    }
    if ( opts.icon )
    {
      this.ico = scene.add.image( 0, 0, opts.icon ).setFlipX( !!opts.flipIcon );
      // Намальовані іконки 48 px, згенеровані більші: зводимо до того самого екранного розміру
      const base = opts.icon.startsWith( 'i-' ) ? 48 / this.ico.width : baseScale( this.ico );
      this.ico.setScale( this.disc ? Math.min( opts.h, opts.w ) / this.ico.width : base * ( opts.iconScale ?? 1 ) * Math.min( opts.h, opts.w ) / 72 );
      this.add( this.ico );
    }
    if ( opts.text )
    {
      this.fullText = opts.text;
      this.txt = label( scene, 0, 0, opts.text, 10, '#ffffff', false );
      this.add( this.txt );
    }
    this.arrange();
    this.draw();
    // Дотик ловить уся площа кнопки, а не лише мазок чи напис на ній
    this.setSize( opts.w, opts.h );
    this.setInteractive( { useHandCursor: true } );
    this.on( 'pointerover', () =>
    {
      this.hover = true;
      this.zoom();
    } );
    this.on( 'pointerout', () =>
    {
      this.hover = false;
      this.down = false;
      this.zoom();
      this.pressTo( 0 );
    } );
    this.on( 'pointerdown', () =>
    {
      if ( this.enabled )
      {
        this.down = true;
        this.zoom();
        this.pressTo( 1 );
      }
    } );
    this.on( 'pointerup', ( p: Phaser.Input.Pointer ) =>
    {
      this.down = false;
      // На дотиковому екрані наведення немає: після відпускання кнопка повертається до звичайного розміру
      if ( p.wasTouch )
      {
        this.hover = false;
      }
      this.zoom();
      this.pressTo( 0 );
      if ( this.enabled )
      {
        audio.click();
        opts.onClick();
      }
    } );
    this.once( 'destroy', () =>
    {
      this.scaleTw?.remove();
      this.pressTw?.remove();
    } );
    scene.add.existing( this );
  }

  private zoom(): void
  {
    const to = !this.enabled ? 1 : this.down ? PRESS : this.hover ? HOVER : 1;
    this.scaleTw?.remove();
    if ( this.scene )
    {
      this.scaleTw = this.scene.tweens.add( { targets: this, scale: to, duration: this.down ? 90 : 160, ease: 'Sine.out' } );
    }
  }

  private pressTo( v: number ): void
  {
    this.pressTw?.remove();
    if ( !this.scene )
    {
      return;
    }
    this.pressTw = this.scene.tweens.addCounter( {
      from: this.press, to: v, duration: v > this.press ? 70 : 150, ease: 'Sine.out',
      onUpdate: ( tw ) =>
      {
        this.press = tw.getValue() ?? v;
        this.draw();
      }
    } );
  }

  setText( s: string ): this
  {
    this.fullText = s;
    this.arrange();
    return this;
  }

  // Іконка й напис стоять однією групою по центру кнопки з невеликим проміжком; напис підганяється під кнопку
  private arrange(): void
  {
    const { w, h } = this.opts;
    const both = !!this.ico && !!this.txt;
    const gap = both ? h * 0.1 : 0;
    const iw = both ? this.ico!.displayWidth : 0;
    if ( this.txt )
    {
      const size = Math.min( this.opts.size ?? h * 0.42, h * 0.48 );
      this.txt.setText( this.fullText ).setFontSize( Math.round( size ) + 'px' );
      // Обводка — темний тон самої кнопки, а не чорнило: напис наче намальований тією ж фарбою
      outline( this.txt, size, shade( this.opts.dark ?? COLORS.primaryDark, 0.8 ) );
      // Мальований мазок має рвані краї, тож бічні поля ширші
      const padX = this.face ? h * 0.32 : h * 0.24;
      fitText( this.txt, w - padX * 2 - iw - gap, h * 0.72 );
    }
    if ( !both )
    {
      return;
    }
    const tw = this.txt!.width;
    const total = iw + gap + tw;
    this.ico!.x = -total / 2 + iw / 2;
    this.txt!.x = -total / 2 + iw + gap + tw / 2;
  }

  setEnabled( on: boolean ): this
  {
    this.enabled = on;
    this.setAlpha( on ? 1 : 0.55 );
    if ( this.input )
    {
      this.input.cursor = on ? 'pointer' : 'default';
    }
    return this;
  }

  setColor( color: number, dark: number ): this
  {
    this.opts.color = color;
    this.opts.dark = dark;
    this.arrange();
    this.draw();
    return this;
  }

  private draw(): void
  {
    const { w, h } = this.opts;
    const c = this.opts.color ?? COLORS.primary;
    const d = this.opts.dark ?? COLORS.primaryDark;
    const r = Math.min( h / 2, 22 );
    const g = this.bg;
    g.clear();
    const off = this.press * 4;
    if ( this.disc )
    {
      this.ico?.setY( off );
      return;
    }
    // Вміст трохи вище геометричного центру: нижня товщина кнопки зсуває її видиму середину вгору
    const cy = off - h * 0.04;
    if ( this.face && this.edge )
    {
      const fw = this.face.displayWidth;
      const fh = this.face.displayHeight;
      g.fillStyle( 0x000000, 0.14 );
      g.fillRoundedRect( -fw / 2 + 4, -fh / 2 + 10, fw - 8, fh - 4, ( fh - 4 ) / 2 );
      this.edge.setTint( d ).setY( 5 );
      this.face.setTint( c ).setY( off );
      this.txt?.setY( cy );
      this.ico?.setY( cy );
      return;
    }
    g.fillStyle( 0x000000, 0.18 );
    g.fillRoundedRect( -w / 2, -h / 2 + 8, w, h, r );
    g.fillStyle( d, 1 );
    g.fillRoundedRect( -w / 2, -h / 2 + 6, w, h - 2, r );
    g.fillStyle( c, 1 );
    g.fillRoundedRect( -w / 2, -h / 2 + off, w, h - 6, r );
    g.fillStyle( 0xffffff, 0.22 );
    g.fillRoundedRect( -w / 2 + 6, -h / 2 + off + 4, w - 12, ( h - 6 ) * 0.38, Math.min( r, ( h - 6 ) * 0.19 ) );
    this.txt?.setY( cy - 2 );
    this.ico?.setY( cy - 2 );
  }
}

// Мазок кнопки має товсті краї, тож будуємо його в масштабі текстури й зменшуємо однаково по обох осях:
// вузька кнопка стає меншим кругом, а не сплюснутим овалом
export function painted( scene: Phaser.Scene, w: number, h: number ): Phaser.GameObjects.NineSlice
{
  const src = scene.textures.get( 'pk-btn' ).getSourceImage();
  // Рваний край паперу тонкий, тож вузький торець: у квадратній кнопці між торцями лишається середина, без шва
  const cap = Math.min( src.width * 0.3, src.height * 0.3 );
  const k = Math.min( h / src.height, w / ( cap * 2 + 2 ) );
  const ns = scene.add.nineslice( 0, 0, 'pk-btn', undefined, Math.max( cap * 2 + 2, w / k ), src.height, cap, cap, 0, 0 );
  ns.setScale( k );
  return ns;
}

export function button( scene: Phaser.Scene, x: number, y: number, opts: ButtonOpts ): Button
{
  return new Button( scene, x, y, opts );
}

// Напівпрозорий пергамент для підказок, щоб крізь нього було видно світ; тінь прибираємо, бо вона просвічувала б смугою
export function hintPanel( scene: Phaser.Scene, w: number, h: number ): Phaser.GameObjects.GameObject
{
  const p = panel( scene, w, h ) as Phaser.GameObjects.Container | Phaser.GameObjects.Graphics;
  if ( p instanceof Phaser.GameObjects.Container )
  {
    ( p.list[ 0 ] as Phaser.GameObjects.NineSlice ).setVisible( false );
  }
  return p.setAlpha( 0.8 );
}

export function panel( scene: Phaser.Scene, w: number, h: number, color = COLORS.panel, edge = COLORS.panelEdge ): Phaser.GameObjects.GameObject
{
  if ( scene.textures.exists( 'pk-panel' ) )
  {
    // Пергамент з акварельною рамкою; кути лишаються в рідному розмірі, тягнеться лише середина
    const src = scene.textures.get( 'pk-panel' ).getSourceImage();
    const cut = Math.min( 90, src.width / 3, src.height / 3, w / 2.2, h / 2.2 );
    const c = scene.add.container( 0, 0 );
    const sh = scene.add.nineslice( 4, 12, 'pk-panel', undefined, w, h, cut, cut, cut, cut ).setTint( 0x000000 ).setAlpha( 0.16 );
    const p = scene.add.nineslice( 0, 0, 'pk-panel', undefined, w, h, cut, cut, cut, cut );
    c.add( [ sh, p ] );
    return c;
  }
  const g = scene.add.graphics();
  g.fillStyle( 0x000000, 0.22 );
  g.fillRoundedRect( -w / 2, -h / 2 + 10, w, h, 34 );
  g.fillStyle( edge, 1 );
  g.fillRoundedRect( -w / 2, -h / 2, w, h, 34 );
  g.fillStyle( color, 1 );
  g.fillRoundedRect( -w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 28 );
  return g;
}

// Паперова шкала, як смуга газу в HUD: смужка з рваними торцями і мазок заливки, обрізаний на частку k (0..1).
// w × h — розмір заливки, центр у (x, y); set( k ) міняє заливку (для анімації)
export interface Gauge
{
  box: Phaser.GameObjects.Container;
  set( k: number ): void;
}

export function gauge( scene: Phaser.Scene, x: number, y: number, w: number, h: number, color: number ): Gauge
{
  const box = scene.add.container( x, y );
  if ( !scene.textures.exists( 'gauge' ) || !scene.textures.exists( 'gaugefill-w' ) )
  {
    return { box, set: () => undefined };
  }
  // Смужка — 3-slice (тягнеться лише вшир, висота = висота текстури), тож висоту задаємо масштабом;
  // пропорції як у смуги газу: смужка вдвічі вища за заливку
  const src = scene.textures.get( 'gauge' ).getSourceImage();
  const k = ( h * 2 ) / src.height;
  const cap = Math.min( 40, src.width / 4 );
  box.add( scene.add.nineslice( 0, 0, 'gauge', undefined, Math.max( cap * 2 + 2, ( w + h * 0.9 ) / k ), src.height, cap, cap, 0, 0 ).setScale( k ) );
  const fill = scene.add.image( -w / 2, 0, 'gaugefill-w' ).setOrigin( 0, 0.5 ).setDisplaySize( w, h * 1.15 ).setTint( color );
  box.add( fill );
  const set = ( k: number ) =>
  {
    const f = fill.frame;
    const kk = Math.min( 1, Math.max( 0, k ) );
    fill.setCrop( 0, 0, f.width * kk, f.height ).setVisible( kk > 0 );
  };
  set( 0 );
  return { box, set };
}

export function starsRow( scene: Phaser.Scene, x: number, y: number, n: number, size: number, gap = 1.1 ): Phaser.GameObjects.Image[]
{
  const out: Phaser.GameObjects.Image[] = [];
  for ( let i = 0; i < 3; i++ )
  {
    const img = scene.add.image( x + ( i - 1 ) * size * gap, y - ( i === 1 ? size * 0.12 : 0 ), i < n ? 'star' : 'starEmpty' );
    img.setDisplaySize( size, size );
    out.push( img );
  }
  return out;
}
