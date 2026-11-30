import { platform } from '../platform/platform.ts';
import { LOCALES } from './locales/index.ts';

const en = {
  title: 'Sky Post',
  hold: 'Hold to heat',
  holdHint: 'Hold mouse, finger or SPACE to heat the balloon.\nRelease to cool down and descend.',
  tip_hold: 'Hold to heat and rise. Release to cool and sink.\nThe wind carries you — land on the mailbox!',
  tip_layers: 'Each height has its own wind.\nCheck the wind panel on the left!',
  tip_calm: 'The air near the ground is calm —\nperfect for a soft landing.',
  tip_stars: 'Save gas for ★★ and grab the stamp for ★★★',
  tip_birds: 'Watch out for birds!',
  tip_order: 'Two letters! Deliver them in order.',
  tip_islands: 'Land only on islands — water ruins the mail!',
  tip_gusts: 'Gusts! The wind here keeps changing strength.',
  tip_fuel: 'Limited gas tank — plan your route!',
  tip_updraft: 'Warm updrafts lift you up for free.',
  tip_pass: 'Narrow passes ahead. Easy on the burner!',
  tut_hold: 'Press and hold — the burner heats the balloon and it lifts off',
  tut_release: 'Now let go — the air cools down and the balloon sinks',
  tut_stamp: 'Fly through the stamp — that is the third star ★',
  tut_land: 'Ease down onto the mailbox to deliver the mail',
  condDeliver: 'Deliver the mail',
  condDeliverN: 'Deliver {0} letters in order',
  condGas: 'Use at most {0} gas',
  condStamp: 'Grab the stamp',
  hardLevel: 'Hard level',
  superLevel: 'Super hard level',
  tank: 'Gas tank: {0}',
  showRoute: 'Show route',
  plusGas: '+50% gas',
  freeAfter: 'Free after\n{0} tries',
  free: 'Free',
  noAd: 'No ad available right now,\nso no bonus this time',
  routeOn: 'Route shown',
  delivered: 'Delivered!',
  popped: 'Popped!',
  splash: 'Splash!',
  outOfGas: 'Out of gas!',
  retry: 'Retry',
  cpContinue: 'Continue',
  cpRestart: 'Restart',
  cpNote: 'From the last mailbox ({0}/{1})',
  cpResume: 'Back at the last mailbox. Hold to take off!',
  failAlmost: 'So close! {0}% of the way done',
  failProgress: '{0}% of the way done',
  next: 'Next',
  map: 'Map',
  shop: 'Shop',
  back: 'Back',
  paused: 'Paused',
  resume: 'Resume',
  restart: 'Restart',
  world: 'World {0}',
  worldOpen: 'World {0} unlocked!',
  newBalloon: 'New balloon: {0}',
  giftTitle: 'A parcel for you!',
  giftTap: 'Tap to open',
  giftNew: 'New: {0}',
  giftCoins: 'Already yours, so +{0} coins',
  giftNext: 'Next parcel: level {0}',
  giftFrom: 'Parcel: level {0}',
  tasks: 'Tasks',
  tasksTitle: 'Postman tasks',
  tasksChest: 'Every {0} tasks — a parcel',
  tasksDone: 'Tasks done: {0}',
  taskNear: 'Almost there: {0}',
  task_letters: 'Deliver letters',
  task_levels: 'Complete levels',
  task_stamps: 'Grab stamps',
  task_gasStar: 'Earn the ★ for gas',
  task_three: 'Get ★★★ in one flight',
  task_firstTry: 'Clear levels on the first try',
  task_improve: 'Earn new stars on cleared levels',
  task_newLevel: 'Clear new levels',
  chestTitle: 'Postman parcel!',
  chestCoins: 'Coins +{0}',
  chestOpen: 'Open',
  later: 'Later',
  tip_shop: 'Enough coins! Pick something new in the Shop',
  needStars: 'Collect {0} ★ to unlock',
  soon: 'Coming soon',
  gas: 'Gas',
  owned: 'Owned',
  equip: 'Equip',
  equipped: 'Equipped',
  special: '★★★ all levels of world {0}',
  specialShort: '★★★ in world {0}',
  finalTitle: 'All mail delivered!',
  finalStars: 'Stars collected: {0} / {1}',
  finalThanks: 'Thanks for flying with Sky Post!',
  finalSoon: 'New worlds are on their way',
  coinsFirst: 'Delivery +{0}',
  coinsReplay: 'Replay +{0}',
  coinsStars: 'New stars +{0}',
  coinsAd: 'Ad bonus ×2',
  coinsTotal: 'Total +{0}',
  envelope: 'Balloons',
  basket: 'Baskets',
  trail: 'Trails',
  pilot: 'Pilots',
  wallet: 'Coins',
  allDone: 'All worlds complete! More coming soon.',
  noAds: 'Ads unavailable',
  editorHelp: 'EDITOR: 1 block 2 target 3 stamp 4 start 5 bird 6 updraft 7 layer  Del remove  Wheel wind  S save  P play  [ ] level'
};

type Dict = typeof en;

export type TextKey = keyof Dict;

// Переклад однієї мови. Чого бракує — береться з англійської; назви рівнів, світів і скінів лежать у даних
// англійською, тож перекладаємо їх за самою назвою (невідома назва лишається як є)
export interface Locale
{
  text: Partial<Dict>;
  names: Record<string, string>;
  tips: string[];
  // Письмо справа наліво (арабська)
  rtl?: boolean;
}

const EN: Locale = {
  text: en,
  names: {},
  tips: [ 'Unfolding the map…', 'Lighting the burner…', 'Sorting the letters…', 'Catching a tailwind…', 'Let’s fly!' ]
};

export type Lang = keyof typeof LOCALES | 'en';

// Мови без пробілів між словами: рядки переносимо за символами
const NO_SPACES = new Set<string>( [ 'ja', 'zh', 'zh-TW', 'th' ] );

// Мова гри — лише та, що каже портал (вимога CrazyGames), деінде — браузер; немає перекладу — англійська.
// Вибору мови в грі немає
function guessLang(): Lang
{
  const n = ( platform.locale() || navigator.language || 'en' ).toLowerCase().replace( '_', '-' );
  const [ main ] = n.split( '-' );
  if ( main === 'zh' )
  {
    return /-(tw|hk|mo|hant)/.test( n ) ? 'zh-TW' : 'zh';
  }
  const alias: Record<string, string> = { be: 'ru', kk: 'ru', tl: 'fil', in: 'id', nb: 'en' };
  const code = alias[ main ] ?? main;
  return code in LOCALES ? code as Lang : 'en';
}

let lang: Lang = guessLang();
let loc: Locale = lang === 'en' ? EN : LOCALES[ lang ];

// Перераховуємо після initPlatform: тоді портал уже знає мову гравця
export function loadLang(): void
{
  setLang( guessLang() );
}

export function currentLang(): Lang
{
  return lang;
}

// Лише для запису відео в редакторі (тимчасово англійська); нікуди не зберігається
export function setLang( l: Lang ): void
{
  lang = l;
  loc = l === 'en' ? EN : LOCALES[ l ];
  document.documentElement.lang = l;
  document.documentElement.dir = loc.rtl ? 'rtl' : 'ltr';
}

export function t( key: TextKey, ...args: ( string | number )[] ): string
{
  let s = loc.text[ key ] ?? en[ key ] ?? key;
  args.forEach( ( a, i ) => { s = s.replace( '{' + i + '}', String( a ) ); } );
  return s;
}

export function tn( name: string ): string
{
  return loc.names[ name ] ?? name;
}

export function loadTips(): string[]
{
  return loc.tips.length ? loc.tips : EN.tips;
}

export function isRtl(): boolean
{
  return !!loc.rtl;
}

export function noSpaces(): boolean
{
  return NO_SPACES.has( lang );
}

export function hasText( key: string ): key is TextKey
{
  return key in en;
}
