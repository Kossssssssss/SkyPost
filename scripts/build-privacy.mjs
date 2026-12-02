// Збирає спільну політику конфіденційності всіх ігор Kosmo Games (Sky Post, Clean the Ocean) з HTML-експорту Termly
// (безкоштовний план дає лише HTML; експорт зроблено для Sky Post, тож назви ігор і опис статистики правимо тут).
// Обидві гри збирають те саме: жодних id гравця, пристрою чи сесії; нова гра — додати її в GAMES і перевірити, що це так.
// Після нового експорту: зберегти його в legal/termly-export.html, зібрати й викласти на Cloudflare Pages:
//   node scripts/build-privacy.mjs   (дата оновлення — UPDATED нижче)
//   npx wrangler pages deploy <абсолютний шлях до legal/site> --project-name kosmogames --branch main
// Деплоїти з порожньої теки: у корені проєкту wrangler 4.16x сам переналаштовує його під Workers і викладає всю гру
// Правки нижче прибирають шаблонні фрази Termly, які не відповідають грі.
// Якщо Termly змінить текст, скрипт упаде й назве фразу, яку не знайшов.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve( import.meta.dirname, '..' );
const src = path.join( root, 'legal', 'termly-export.html' );
// Тека legal/site — це весь сайт на Pages: сторінка буде за адресою /privacy;
// стара адреса /sky-post/privacy (зашита в Sky Post) веде туди через _redirects
const site = path.join( root, 'legal', 'site' );
const out = path.join( site, 'privacy.html' );
const UPDATED = 'December 2, 2026';

const MAIL = 'kosmogames.privacy@gmail.com';
const MAIL_LINK = `<a target="_blank" data-custom-class="link" href="mailto:${ MAIL }">${ MAIL }</a>`;
const BLUE = '<span style="color: rgb(0, 58, 250);"><bdt class="question noTranslate">';

let html = fs.readFileSync( src, 'utf8' );

function fix( from, to, count = 1 )
{
  const n = html.split( from ).length - 1;
  if ( n !== count )
  {
    throw new Error( `Очікував ${ count }×, знайшов ${ n }×: ${ from.slice( 0, 90 ) }` );
  }
  html = html.split( from ).join( to );
}

// Окремої Cookie Notice немає: рекламою й cookies на порталі керує CrazyGames
fix(
  'Specific information about how we use such technologies and how you can refuse certain cookies is set out in our Cookie Notice',
  'The game itself does not set cookies. Advertising on CrazyGames, the related cookies and your choices about them are managed by CrazyGames as described in its <a target="_blank" data-custom-class="link" href="https://www.crazygames.com/privacy-policy">privacy policy</a>'
);

// Групи компаній немає
fix( 'between our group companies and between us', 'between us' );

// Акаунтів у грі немає
fix( 'You may review, change, or terminate your account at any time, depending on your country, province, or state of residence.', '' );

// Вулиці в адресі немає, тож поштою не пишемо — лише email і хто відповідає за дані
fix( `${ MAIL_LINK } or&nbsp;`, `${ MAIL_LINK }.&nbsp;` );
fix( 'contact us by post at:', 'The controller responsible for your personal information is:' );

// «visiting mailto:…» → «emailing …»; у розділі США email і так названо одразу далі
fix( `you can contact us <bdt class="block-component"></bdt>by visiting ${ BLUE }mailto:${ MAIL_LINK }</bdt></span>, `, 'you can contact us <bdt class="block-component"></bdt>' );
fix( `visiting ${ BLUE }mailto:`, `emailing ${ BLUE }` );
fix( `visit: ${ BLUE }mailto:`, `email: ${ BLUE }` );

// ---------- Одна політика на всі ігри ----------

fix( '<h1>SKY POST PRIVACY POLICY</h1>', '<h1>KOSMO GAMES PRIVACY POLICY</h1>' );
fix( 'Last updated <bdt class="question">November 26, 2026</bdt>', `Last updated <bdt class="question">${ UPDATED }</bdt>` );
fix(
  'Use <bdt class="question noTranslate">Sky Post</bdt>. <bdt class="question">A free casual browser game in which you pilot a hot-air balloon to deliver mail. It is available on CrazyGames and can be played without creating an account.</bdt>',
  'Play our games: <bdt class="question noTranslate">Sky Post</bdt>, a free casual browser game in which you pilot a hot-air balloon to deliver mail, and <bdt class="question noTranslate">Clean the Ocean</bdt>, a free casual 3D browser game in which you dive to collect underwater trash and bring sea life back. They are available on CrazyGames and can be played without creating an account.'
);
// Статистика обох ігор: рівні (Sky Post) і моря, сміття, покупки (Clean the Ocean); країну визначає Cloudflare, IP не зберігаємо
fix(
  'Aggregated game events such as level started, completed or failed, time spent on a level, coins collected, game version, language and platform.',
  'Aggregated game events such as a level or sea started, completed or failed, items collected, purchases made with in-game coins, time spent playing, coins collected, loading time, game version, language, platform, device type, screen size and country (determined by Cloudflare from the connection; the IP address itself is not stored).'
);
fix( 'Cloudflare Workers Analytics Engine</bdt>', 'Cloudflare (Workers Analytics Engine and D1)</bdt>' );
fix( '<strong>To find and fix errors in the game</strong>', '<strong>To find and fix errors in our games</strong>' );
fix( 'keep the game stable and working correctly', 'keep the games stable and working correctly' );
fix( '14. PLAYING SKY POST ON CRAZYGAMES', '14. PLAYING OUR GAMES ON CRAZYGAMES', 2 );
fix( 'Sky Post is distributed through CrazyGames (crazygames.com). When you play the game there,', 'Our games are distributed through CrazyGames (crazygames.com). When you play them there,' );
fix( 'The game saves your progress and language setting', 'Each game saves your progress and settings' );
fix( '(such as the number of levels completed)', '(such as the number of levels completed or seas reached)' );
fix( 'The game is suitable for all ages.', 'Our games are suitable for all ages.' );
fix( 'internal operations of the game,', 'internal operations of our games,' );

// Власний розділ 14: Termly не перетворює порожні рядки на абзаци
const a = html.indexOf( '<div id="clausea"' );
const b = html.indexOf( '<div id="policyupdates"' );
if ( a < 0 || b < a )
{
  throw new Error( 'Не знайшов розділ 14 (clausea)' );
}
html = html.slice( 0, a ) + html.slice( a, b ).replace( /\r?\n\r?\n/g, '<br><br>' ) + html.slice( b );

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kosmo Games Privacy Policy</title>
<style>
  body { margin: 0; background: #fff; }
  main { max-width: 820px; margin: 0 auto; padding: 32px 20px 48px; }
  table { border-collapse: collapse; }
  td, th { padding: 4px 8px; vertical-align: top; }
</style>
</head>
<body>
<main>
${ html }
</main>
</body>
</html>
`;

fs.mkdirSync( site, { recursive: true } );
fs.writeFileSync( out, page );
// Старі адреси окремих ігор → спільна сторінка (Pages віддає 301)
fs.writeFileSync( path.join( site, '_redirects' ), [ '/sky-post/privacy /privacy 301', '/sky-post/privacy.html /privacy 301', '' ].join( '\n' ) );
fs.rmSync( path.join( site, 'sky-post' ), { recursive: true, force: true } );
console.log( `OK → ${ path.relative( root, out ) } (${ page.length } bytes)` );
