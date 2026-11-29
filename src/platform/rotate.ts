import Phaser from 'phaser';

// На вертикальному телефоні index.html повертає #root (а з ним і гру) на 90°, щоб не просити гравця вмикати автоповорот.
// Phaser міряє батька й полотно через getBoundingClientRect, а для повернутого елемента це вже повернута рамка
// (ширина й висота навпаки). Тому в повороті беремо розміри без трансформацій (offset*), а дотик переводимо
// з координат екрана в координати #root: точка екрана (x, y) — це (y, ширина екрана − x), як у index.html

interface ScaleInternals
{
  parent: HTMLElement;
  canvas: HTMLCanvasElement;
  parentSize: { width: number; height: number; setSize( w: number, h: number ): void };
  canvasBounds: Phaser.Geom.Rectangle;
  autoCenter: number;
  getParentBounds(): boolean;
  updateBounds(): void;
  updateCenter(): void;
}

interface InputInternals
{
  transformPointer( pointer: Phaser.Input.Pointer, pageX: number, pageY: number, wasMove: boolean ): void;
}

const root = document.getElementById( 'root' );

function rotated(): boolean
{
  return root?.getAttribute( 'data-rot' ) === '1';
}

// Викликати до new Phaser.Game: гра міряє розміри вже в конструкторі, тож міняємо методи в прототипах
export function supportRotation(): void
{
  if ( !root )
  {
    return;
  }
  const scale = Phaser.Scale.ScaleManager.prototype as unknown as ScaleInternals;
  const parentBounds = scale.getParentBounds;
  const canvasBounds = scale.updateBounds;
  scale.getParentBounds = function (): boolean
  {
    if ( !rotated() )
    {
      return parentBounds.call( this );
    }
    const w = this.parent.offsetWidth;
    const h = this.parent.offsetHeight;
    if ( w === this.parentSize.width && h === this.parentSize.height )
    {
      return false;
    }
    this.parentSize.setSize( w, h );
    return true;
  };
  scale.updateBounds = function (): void
  {
    if ( !rotated() )
    {
      canvasBounds.call( this );
      return;
    }
    // Полотно лежить у #game, а #game займає весь #root, тож offset* — це вже координати #root
    const c = this.canvas;
    this.canvasBounds.setTo( c.offsetLeft, c.offsetTop, c.offsetWidth, c.offsetHeight );
  };
  const center = scale.updateCenter;
  scale.updateCenter = function (): void
  {
    if ( !rotated() || this.autoCenter === Phaser.Scale.Center.NO_CENTER )
    {
      center.call( this );
      return;
    }
    const c = this.canvas;
    const x = this.autoCenter === Phaser.Scale.Center.CENTER_VERTICALLY ? 0 : Math.floor( ( this.parentSize.width - c.offsetWidth ) / 2 );
    const y = this.autoCenter === Phaser.Scale.Center.CENTER_HORIZONTALLY ? 0 : Math.floor( ( this.parentSize.height - c.offsetHeight ) / 2 );
    c.style.marginLeft = x + 'px';
    c.style.marginTop = y + 'px';
  };

  const input = Phaser.Input.InputManager.prototype as unknown as InputInternals;
  const transform = input.transformPointer;
  input.transformPointer = function ( pointer, pageX, pageY, wasMove ): void
  {
    if ( rotated() )
    {
      // Висота повернутого #root — це ширина екрана, на яку його зсунуто вправо
      transform.call( this, pointer, pageY, root.offsetHeight - pageX, wasMove );
      return;
    }
    transform.call( this, pointer, pageX, pageY, wasMove );
  };
}
