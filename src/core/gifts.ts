import { SKINS, type Skin } from './skins.ts';
import { save, persist, record } from './save.ts';
import { allLevels } from '../levels/index.ts';
import { track } from '../platform/analytics.ts';

// Посилки: 2–3 на світ. Пройшов рівень — на мапі й на екрані результату чекає скін у подарунок.
// Який скін за який рівень — поле gift у SKINS

export function giftAt( levelId: string ): Skin | undefined
{
  return SKINS.find( ( s ) => s.gift === levelId );
}

// Рівень пройдено, а посилку ще не розпаковано
export function giftReady( levelId: string ): boolean
{
  return !!giftAt( levelId ) && record( levelId ).done && !save().gifts.includes( levelId );
}

export function giftOpened( levelId: string ): boolean
{
  return save().gifts.includes( levelId );
}

// Найближча посилка попереду: перший непройдений рівень з подарунком
export function nextGift(): string | undefined
{
  return allLevels().find( ( l ) => giftAt( l.id ) && !record( l.id ).done )?.id;
}

// Розпакувати: скін стає твоїм; якщо його вже купили — повертаємо монетами за ціною
export function claimGift( levelId: string ): { skin: Skin; coins: number } | undefined
{
  const sk = giftAt( levelId );
  const sv = save();
  if ( !sk || sv.gifts.includes( levelId ) )
  {
    return undefined;
  }
  sv.gifts.push( levelId );
  let coins = 0;
  if ( sv.owned.includes( sk.id ) )
  {
    coins = sk.price;
    sv.coins += coins;
  }
  else
  {
    sv.owned.push( sk.id );
  }
  persist();
  track( 'gift_open', { level: levelId, skin: sk.id, slot: sk.slot, coins } );
  return { skin: sk, coins };
}
