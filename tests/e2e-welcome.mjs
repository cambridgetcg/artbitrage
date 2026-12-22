import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { withBrowser, until } from './helpers/browser.mjs';
const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root));
const text = async path => (await read(path)).toString();
const html = await text('index.html'), css = await text('welcome.css'), script = await text('welcome.js');
const credits = JSON.parse(await text('assets/welcome/pairs/credits.json'));

// The pairs, as the page's own script declares them.
const literal = script.slice(script.indexOf('const pairs = [') + 14, script.indexOf('\n  ];', script.indexOf('const pairs = [')) + 4);
const pairs = Function('MET', 'CMA', 'AIC', `return ${literal}`)('The Metropolitan Museum of Art', 'Cleveland Museum of Art', 'Art Institute of Chicago');

for (const file of ['index.html', 'welcome.css', 'welcome.js', 'explore.html', 'assets/fonts/spline-sans-var.woff2', 'assets/fonts/SplineSans-OFL.txt', 'assets/welcome/pairs/credits.json']) {
  assert.deepEqual(await read(file), await read('dist/' + file), file + ' deploy mirror');
}
for (const match of html.matchAll(/(?:href|src)="([^"#?]+)(?:[#?][^"]*)?"/g)) {
  const path = match[1];
  // A root-relative path (the shared icon links: /favicon.svg, /site.webmanifest …) is a file at the site root, i.e. the repo root.
  if (!/^(https?:|data:)/.test(path)) await access(new URL(path.replace(/^\/(?!\/)/, ''), root));
}
for (const match of html.matchAll(/href="([a-z-]+\.html)#([a-z-]+)"/g)) {
  const page = await text(match[1]);
  if (match[1] !== 'feelings.html') assert.ok(page.includes(`id="${match[2]}"`), `${match[0]} has a real fragment`); // the Feelings build their rooms from data
}
assert.match(html, /id="why"/);
assert.match(html, /feel more deeply, understand more fully, and connect/);
assert.equal((html.match(/<h1\b/g) || []).length, 1);
assert.doesNotMatch(html, /<(?:audio|video)\b/i);
assert.doesNotMatch(script, /\b(?:AudioContext|webkitAudioContext|Audio|createOscillator)\b/);
assert.match(html, /chosen and described by Claude, an AI/, 'the page says who chose and wrote the pairs');
assert.match(html, /Anna Vishenskaya, <cite>Poignant Wonder<\/cite>, <span>2026<\/span> © the artist/, 'her picture is never shown here without her name');

// The floor plan holds the whole building: every room in map.json has a door on the front page.
const linked = new Set([...html.matchAll(/<a\b[^>]*href="([^"#]+)(?:#[^"]*)?"/g)].map(match => match[1].replace(/\.html$/, '')));
for (const room of JSON.parse(await text('map.json')).groups.flatMap(group => group.rooms)) {
  if (room.path !== '/') assert.ok(linked.has(room.external ? room.path : room.path.slice(1)), `${room.path} has a door on the floor plan`);
}
const feelings = JSON.parse(await text('data/feelings.json')).vocabulary.map(item => item.id).sort();
assert.deepEqual([...html.matchAll(/href="feelings\.html#([a-z]+)"/g)].map(match => match[1]).sort(), feelings, 'every feeling has its own door');

// What the wall claims: years between the museum's dates, whole images, and credits that match the files.
assert.equal(pairs.length, 5);
const middle = ([from, to]) => (from + to) / 2;
for (const pair of pairs) {
  const [a, b] = [pair.a, pair.b].map(work => {
    const record = credits.works.find(item => item.file === `assets/welcome/pairs/${work.image}.jpg`);
    assert.ok(record, `${work.title} is in the credits`);
    assert.equal(work.source, record.url); assert.equal(work.museum, record.museum); assert.equal(work.rights, record.license);
    assert.equal(work.full, record.from); assert.deepEqual(work.size, record.px); assert.ok(work.alt);
    return record;
  });
  const exact = middle(b.date_range) - middle(a.date_range);
  const loose = [a, b].some(record => /^c|–|\//.test(record.date));
  assert.equal(Boolean(pair.about), loose, `${pair.id}: “about” exactly when a museum date is a range or approximate`);
  assert.ok(Math.abs(exact - pair.years) <= (loose ? 3 : 0), `${pair.id}: ${pair.years} years against ${exact} from the records`);
}
for (const record of credits.works) {
  const bytes = await read(record.file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256, `${record.file} hash`);
  assert.equal(createHash('sha256').update(await read(record.from)).digest('hex'), record.from_sha256, `${record.from} hash`);
  assert.deepEqual(await read('dist/' + record.file), bytes, `${record.file} deploy mirror`);
}
// Every wall can be read: ink and soft ink on moonlight, ink on the wall, moonlight on ink.
const luminance = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (x, y) => { const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p); return (hi + .05) / (lo + .05); };
const light = css.match(/--light: (#\w{6});/)[1];
for (const pair of pairs) {
  const rule = pair.id === 'head' ? css.slice(css.indexOf(':root {')) : css.slice(css.indexOf(`:root[data-pair="${pair.id}"]`));
  const [wall, ink, soft] = ['wall', 'ink', 'soft'].map(name => rule.match(new RegExp(`--${name}: (#\\w{6});`))[1]);
  assert.equal(wall, pair.wall, `${pair.id}: script and stylesheet agree on the wall`);
  for (const [name, x, y] of [['ink on wall', ink, wall], ['ink on light', ink, light], ['soft on light', soft, light]]) {
    assert.ok(contrast(x, y) >= 4.5, `${pair.id}: ${name} is ${contrast(x, y).toFixed(2)}`);
  }
}
assert.ok(process.argv.slice(2).every(arg => arg === '--browser'));
console.log('welcome static checks passed');
if (!process.argv.includes('--browser')) process.exit(0);

const works = JSON.parse(await text('catalog/all.json'));
const TYPES = { css: 'text/css', js: 'text/javascript', jpg: 'image/jpeg', woff2: 'font/woff2' };
const route = async url => {
  if (url.pathname === '/catalog/all.json') return { type: 'application/json', body: JSON.stringify(works) };
  const match = url.pathname.match(/^\/((?:welcome|assets\/[a-z/-]+)[a-z-]*\.(css|js|jpg|woff2))$/);
  return match ? { type: TYPES[match[2]], body: await read(match[1]) } : null;
};
const init = `window.__audioStarts = 0; window.AudioContext = window.webkitAudioContext = class { constructor(){ window.__audioStarts++; throw new Error('The homepage must not start audio'); } };`;
await withBrowser('welcome', async browser => {
  const { load, viewport, evaluate, click, media, send, shot, requests } = browser;
  const settle = open => until(() => evaluate(`Math.abs(Number(getComputedStyle(document.querySelector('#arrival')).getPropertyValue('--open')) - ${open}) < .001 && !document.querySelector('#arrival').classList.contains('is-changing')`), open ? 'the doors stand open' : 'the doors are closed');
  // The opening as drawn: from the inner edge of one leaf to the inner edge of the other.
  const opening = () => evaluate(`(() => { const a = document.querySelector('.leaf-a').getBoundingClientRect(), b = document.querySelector('.leaf-b').getBoundingClientRect(); return innerWidth > 700 ? b.left - a.right : b.top - a.bottom; })()`);
  const wide = () => evaluate(`(() => { const a = document.querySelector('[data-side="a"] img').getBoundingClientRect(), b = document.querySelector('[data-side="b"] img').getBoundingClientRect(); return innerWidth > 700 ? b.left - a.right : b.top - a.bottom; })()`);
  const said = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent`);
  const shown = selector => evaluate(`(() => { const style = getComputedStyle(document.querySelector(${JSON.stringify(selector)})); return style.display !== 'none' && style.visibility === 'visible' && Number(style.opacity) > .99; })()`);
  const layout = async label => {
    // A room's name is stretched over the whole room, so the room is its target.
    const state = await evaluate(`({width:innerWidth, contentWidth:document.documentElement.scrollWidth, small:[...document.querySelectorAll('a,button,input')].filter(el=>el.getClientRects().length && getComputedStyle(el).visibility!=='hidden').map(el=>[el,(el.matches('.sign h3 a') ? el.closest('.room') : el).getBoundingClientRect()]).filter(([el,r])=>r.height<43.9 && !el.matches('.skip-link')).map(([el,r])=>el.textContent.trim().slice(0,50)+' '+r.height)})`);
    assert.ok(state.contentWidth <= state.width + 1, `${label}: no overflow at ${state.width}px (${state.contentWidth})`);
    assert.deepEqual(state.small, [], `${label}: every control is at least 44px high`);
  };
  await media([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await load({ html, path: '/index.html', route, init });
  assert.equal(await evaluate(`document.querySelector('#arrival').dataset.state`), 'closed', 'on arrival the sentence is whole');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.plan img, .one-work img')].filter(img => { const r = img.getBoundingClientRect(); return r.height < 60 || Math.abs(r.width / r.height - img.getAttribute('width') / img.getAttribute('height')) > .03; }).map(img => img.getAttribute('src'))`), [], 'every hung image holds its place, whole, before it loads');
  await settle(1);
  await until(async () => await said('#pair-years') === '382 years', 'the count reaches 382');
  await shot('desktop-open');
  const scale = [];
  for (const pair of pairs) {
    if (pair !== pairs[0]) await click(`[data-choose="${pair.id}"]`);
    await until(() => evaluate(`document.querySelector('#arrival').dataset.pair === '${pair.id}'`), `${pair.id} is hung`);
    await settle(1);
    const label = `${pair.about ? 'about ' : ''}${pair.years} years`;
    await until(async () => await said('#pair-years') === label, label);
    const gap = await opening(); scale.push(gap / pair.years);
    assert.equal(await said('[data-side="a"] cite'), pair.a.title); assert.equal(await said('[data-side="b"] cite'), pair.b.title);
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('[data-choose][aria-pressed="true"]')].map(item => item.dataset.choose)`), [pair.id]);
    assert.equal(await evaluate(`document.querySelector('meta[name="theme-color"]').content`), pair.wall);
    assert.ok(await evaluate(`[...document.querySelectorAll('.work img')].every(image => image.naturalWidth > 0 && Math.abs(image.width / image.height - image.naturalWidth / image.naturalHeight) < .02)`), `${pair.id}: both works hang whole`);
    assert.equal(await shown('#pair-shared'), false);
    assert.ok(Math.abs(await wide() - gap - 16) <= 1.5, `${pair.id}: both works stand at the edge of the gap`);
    const apart = await wide();
    await click('#closer'); await settle(0);
    await until(() => shown('#pair-shared'), 'what they share is said');
    assert.equal(await said('#pair-shared'), pair.shared);
    await until(async () => !(await shown('.measure')), 'closed doors make no claim about the years');
    assert.ok(Math.abs(await opening()) <= 1.5, `${pair.id}: the leaves meet`);
    assert.ok(Math.abs((apart - await wide()) - gap) <= 2, `${pair.id}: the works come closer by exactly the gap`);
    await shot(`desktop-${pair.id}-closed`);
    await click('#closer'); await settle(1);
  }
  const perYear = scale[0];
  assert.ok(perYear > .5 && scale.every((value, i) => Math.abs(value - perYear) * pairs[i].years < .5), `the opening is drawn to scale, within half a pixel (px per year: ${scale.map(value => value.toFixed(3))})`);
  for (const side of ['a', 'b']) {
    await click(`[data-side="${side}"] a`);
    await until(() => evaluate(`document.querySelector('#arrival-viewer').open && document.querySelector('#arrival-viewer-image').naturalWidth > 0`), 'viewer opens');
    const work = pairs.at(-1)[side];
    assert.equal(await said('#arrival-viewer-title'), work.title);
    assert.equal(await evaluate(`document.querySelector('#arrival-viewer-source').getAttribute('href')`), work.source);
    assert.equal(await said('#arrival-viewer-source'), `${work.museum}, ${work.rights}`);
    if (side === 'a') {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    } else await click('#arrival-viewer .viewer-close');
    await until(() => evaluate(`!document.querySelector('#arrival-viewer').open && document.activeElement === document.querySelector('[data-side="${side}"] a')`), 'viewer closes and gives focus back');
  }
  await click('#minute-open');
  assert.ok(await evaluate(`document.querySelector('#minute').open && document.querySelector('#minute').classList.contains('is-running')`));
  await shot('desktop-minute');
  await click('#minute .viewer-close');
  await until(() => evaluate(`!document.querySelector('#minute').open && document.activeElement === document.querySelector('#minute-open')`), 'the minute can be left at any time');
  await evaluate('[...document.querySelectorAll("img")].forEach(img => img.loading = "eager")');
  await until(() => evaluate('[...document.images].filter(img => img.getAttribute("src")).every(img => img.naturalWidth > 0)'), 'all local artwork loads');
  await shot('desktop-full', 'body');
  // Anna Vishenskaya's door: stillness opens it, movement lowers the lid, and open means the whole picture.
  const lid = () => evaluate(`Number(getComputedStyle(document.querySelector('#anna .lids')).getPropertyValue('--lid'))`);
  assert.equal(await evaluate(`document.querySelector('#anna').dataset.lids`), 'closed');
  await evaluate(`document.documentElement.style.scrollBehavior = 'auto'; document.querySelector('#anna').scrollIntoView()`);
  await until(async () => await lid() > .3, 'the eye begins to open');
  await shot('desktop-anna-opening');
  const before = await lid();
  await evaluate(`new Promise(done => { let n = 0; const move = () => { dispatchEvent(new PointerEvent('pointermove', { clientX: 100 + n * 20, clientY: 200 })); ++n < 30 ? requestAnimationFrame(move) : done(); }; move(); })`);
  assert.ok(await lid() < before, 'moving about lowers the lid');
  await until(() => evaluate(`document.querySelector('#anna').dataset.lids === 'open'`), 'held still, the eye opens', 9000);
  assert.deepEqual(await evaluate(`(() => { const style = getComputedStyle(document.querySelector('#anna img')); return [style.maskImage, style.clipPath, style.opacity, document.querySelector('#anna-open').hidden]; })()`), ['none', 'none', '1', true], 'open, nothing is laid over her picture');
  assert.equal(await said('#anna-line'), 'What does a painting see, once you come close enough?');
  await shot('desktop-anna-open');
  // It blinks through seven of her paintings and comes home; each opens on its own eye, whole, and carries her name.
  const hung = [];
  for (let n = 0; n < 7; n++) {
    hung.push(await said('#anna cite'));
    await click('#anna-blink');
    await until(async () => await lid() > .25 && await lid() < .8 && await evaluate(`document.querySelector('#anna').dataset.lids`) === 'blinking' && await said('#anna cite') !== hung.at(-1), 'the lid goes up on another painting');
    const eye = await evaluate(`(() => { const lids = document.querySelector('#anna .lids').style, img = document.querySelector('#anna img'); return { half: parseFloat(lids.getPropertyValue('--half')), round: parseFloat(lids.getPropertyValue('--round')), fits: Math.abs(img.width / img.height - img.naturalWidth / img.naturalHeight), alt: img.alt.length }; })()`);
    assert.ok(eye.half > 0 && eye.round >= eye.half && eye.fits < .01 && eye.alt > 60, JSON.stringify(eye));
    await until(() => evaluate(`document.querySelector('#anna').dataset.lids === 'open'`), 'open again');
    assert.match(await said('#anna figcaption'), /^Anna Vishenskaya, .+, 20\d\d © the artist$/);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('#anna img')).maskImage`), 'none');
  }
  assert.equal(new Set(hung).size, 7); assert.equal(await said('#anna cite'), hung[0]);
  // An impatient visitor: the last choice wins.
  await evaluate(`for (const id of ['child', 'wave', 'boat']) document.querySelector('[data-choose="' + id + '"]').click()`);
  await until(() => evaluate(`document.querySelector('#arrival').dataset.pair === 'boat'`), 'the last pair chosen is hung'); await settle(1);
  await media([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  for (const width of [320, 390, 700, 768, 1024, 1440, 1920]) {
    await viewport(width, width < 700 ? 780 : 900, width < 700);
    for (const pair of pairs) {
      await click(`[data-choose="${pair.id}"]`);
      await until(() => evaluate(`document.querySelector('#arrival').dataset.pair === '${pair.id}' && document.querySelector('#arrival').dataset.state === 'open'`), pair.id);
      await layout(`${pair.id} at ${width}px`);
    }
  }
  // A phone on its side: the pair and its button share the screen, and so do her painting and its door.
  await viewport(844, 390, true);
  await evaluate('scrollTo(0, 0)');
  assert.ok(await evaluate(`document.querySelector('#closer').getBoundingClientRect().bottom <= innerHeight`), 'sideways, the button is on the first screen');
  assert.ok(await evaluate(`(() => { document.documentElement.style.scrollBehavior = 'auto'; const night = document.querySelector('#anna'); night.scrollIntoView(); const a = document.querySelector('.lids').getBoundingClientRect(), b = document.querySelector('.night-ways').getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight && b.bottom <= innerHeight && a.height > innerHeight * .7; })()`), 'sideways, her painting and its door share one screen');
  await layout('sideways'); await shot('sideways-anna');
  await viewport(390, 780, true);
  await load({ html, path: '/index.html', route, init });
  assert.equal(await evaluate(`document.querySelector('#arrival').dataset.state`), 'open', 'reduced motion: the doors simply stand open');
  assert.ok(await evaluate(`document.querySelector('#closer').getBoundingClientRect().bottom <= innerHeight`), 'on a phone both works and the button fit on one screen');
  await click('#anna-open');
  assert.equal(await evaluate(`document.querySelector('#anna').dataset.lids`), 'open', 'nobody has to hold still');
  assert.equal(await evaluate(`document.activeElement.getAttribute('href')`), 'vishenskaya.html#sitting');
  await evaluate('scrollTo(0, 0)');
  await click('#closer');
  assert.ok(Math.abs(await opening()) <= 1.5, 'reduced motion: the leaves meet at once');
  assert.ok(await evaluate(`document.getAnimations().every(animation => animation.playState !== 'running')`));
  await shot('mobile-closed'); await shot('mobile-full', 'body');
  assert.equal(await evaluate('window.__audioStarts'), 0, 'homepage interaction never starts audio');

  await viewport(1440);
  assert.equal(await evaluate(`document.querySelector('#found').hidden`), true);
  await click('[data-query="sea"]');
  await until(() => evaluate('document.querySelectorAll(".result").length > 0'), 'museum search');
  assert.match(await said('#search-status'), /Showing 12 of \d+ works for “sea”/);
  await click('#search-more');
  assert.match(await said('#search-status'), /Showing 24 of/);
  await evaluate('document.querySelector("#q").value="Monet"; document.querySelector("#search-form").requestSubmit()');
  await until(() => evaluate('document.querySelector("#search-status").textContent.includes("“Monet”")'), 'second search');
  assert.equal(requests.filter(r => r.url.endsWith('/catalog/all.json')).length, 1, 'catalogue fetched once');
  await evaluate('document.querySelector("#q").value="no-such-work-zzzz"; document.querySelector("#search-form").requestSubmit()');
  await until(() => evaluate('document.querySelector("#search-status").textContent.startsWith("No works found")'), 'empty results');
  assert.equal(await evaluate('document.querySelectorAll(".result").length'), 0);
  assert.equal(await evaluate('document.querySelector("#search-more").hidden'), true);
  await load({ html, path: '/index.html', init, route: async url => url.pathname === '/catalog/all.json' ? { status: 503, type: 'application/json', body: '{}' } : route(url) });
  await click('[data-query="moon"]');
  await until(() => evaluate('document.querySelector("#search-status").textContent.includes("could not load")'), 'failed fetch explanation');
  const unsafe = { artworks: [{ title: '<img src=x onerror=alert(1)>', artist: 'Moon', url: 'javascript:alert(1)', image: 'javascript:alert(1)' }] };
  await load({ html, path: '/index.html', init, route: async url => url.pathname === '/catalog/all.json' ? { type: 'application/json', body: JSON.stringify(unsafe) } : route(url) });
  await click('[data-query="moon"]');
  await until(() => evaluate('document.querySelectorAll(".result").length === 1'), 'untrusted catalogue fixture');
  assert.equal(await said('.result h3'), unsafe.artworks[0].title);
  assert.equal(await evaluate('document.querySelectorAll(".result img,.result a,.result script").length'), 0);
  assert.match(await said('.result'), /unverified/);

  await send('Emulation.setScriptExecutionDisabled', { value: true });
  await load({ html, path: '/index.html', route });
  assert.match(await evaluate('document.querySelector("h1").textContent'), /^Art brings us\s+closer\.$/);
  assert.ok(await shown('#pair-shared'), 'without JavaScript the shared line is simply there');
  assert.equal(await evaluate('document.querySelector("#closer").hidden && document.querySelector("#pair-chooser").hidden && document.querySelector("#minute-open").hidden'), true);
  assert.equal(await evaluate(`document.querySelector('#anna').dataset.lids === 'open' && getComputedStyle(document.querySelector('#anna img')).maskImage === 'none' && document.querySelector('#anna-open').hidden`), true, 'without JavaScript her door stands open');
  assert.equal(await evaluate('document.querySelectorAll(".front-door-paths a").length'), 4);
  assert.ok(await evaluate('document.querySelector("noscript").textContent.includes("browse the collection")'));
  await click('[data-side="a"] a');
  await until(() => evaluate(`location.pathname === '/assets/feelings/melencolia.jpg' && document.querySelector('img')?.naturalWidth > 0`), 'no-JavaScript direct artwork link works');
  await send('Emulation.setScriptExecutionDisabled', { value: false });
  console.log('welcome browser passed: five pairs drawn to scale, closing and reopening, last choice wins, viewer and minute with focus return, reduced motion, 320–1920px, phone fold, search paging/error/unsafe data, no audio, no-JavaScript');
});
