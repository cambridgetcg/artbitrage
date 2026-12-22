/* Core content works without JavaScript; search reads the static museum catalogue. */
// The front wall: five pairs of works. The doors open one width per year, and the visitor can close them.
(() => {
  'use strict';
  const root = document.documentElement;
  const pair = document.getElementById('arrival');
  if (!pair) return;
  root.classList.add('js');
  const MET = 'The Metropolitan Museum of Art', CMA = 'Cleveland Museum of Art', AIC = 'Art Institute of Chicago';
  // years: between the two museum dates. Where a record gives a range, the middle of it is used and the gap says "about".
  const pairs = [
    { id: 'head', name: 'A head in a hand', years: 382, wall: '#e2b23d',
      shared: 'Nearly four centuries, and the same hand under the same heavy head. Look for the sea behind each of them.',
      a: { title: 'Melencolia I', maker: 'Albrecht Dürer, 1514', museum: MET, rights: 'CC0', source: 'https://www.metmuseum.org/art/collection/search/336228', image: 'melencolia', full: 'assets/feelings/melencolia.jpg', size: [792, 1000], alt: 'An engraving: a winged figure sits on a low step among scattered tools, her cheek resting on her fist, the sea behind her.' },
      b: { title: 'Evening, Melancholy I', maker: 'Edvard Munch, 1896', museum: CMA, rights: 'CC0', source: 'https://clevelandart.org/art/1959.82', image: 'evening-melancholy', full: 'assets/feelings/evening-melancholy.jpg', size: [1154, 1000], alt: 'A hand-coloured woodcut: a man in black sits on a dark shore, his chin in his hand, blue water curving away behind him.' } },
    { id: 'child', name: 'At a child’s height', years: 3, wall: '#eba593',
      shared: 'A man drops to one knee, a woman folds herself over a basin. Someone tall comes down to where the child is.',
      a: { title: 'First Steps, after Millet', maker: 'Vincent van Gogh, 1890', museum: MET, rights: 'CC0', source: 'https://www.metmuseum.org/art/collection/search/436526', image: 'first-steps', full: 'assets/welcome/first-steps.jpg', size: [843, 668], alt: 'In a green cottage garden a man kneels with both arms held out to a small child, who is steadied from behind by a woman.' },
      b: { title: 'The Child’s Bath', maker: 'Mary Cassatt, 1893', museum: AIC, rights: 'Public domain', source: 'https://www.artic.edu/artworks/111442', image: 'childs-bath', full: 'assets/noticing/cassatt-childs-bath.jpg', size: [659, 1000], alt: 'Seen from above, a woman in a striped dress holds a child on her lap and washes the child’s foot in a basin.' } },
    { id: 'wave', name: 'Water with fingers', years: 125, about: true, wall: '#e4684a',
      shared: 'In both, the sea stops being water at its edge. The foam grows fingers and reaches.',
      a: { title: 'Rough Waves', maker: 'Ogata Kōrin, about 1704–9', museum: MET, rights: 'CC0', source: 'https://www.metmuseum.org/art/collection/search/44918', image: 'rough-waves', full: 'assets/welcome/korin-waves.jpg', size: [843, 751], alt: 'A two-panel folding screen: waves in ink and dull gold curl over, their foam drawn as long clawing fingers.' },
      b: { title: 'The Great Wave', maker: 'Katsushika Hokusai, 1830–33', museum: AIC, rights: 'CC0', source: 'https://www.artic.edu/artworks/24645', image: 'great-wave', full: 'assets/visit/hokusai-great-wave.jpg', size: [843, 578], alt: 'A towering blue wave curls over long boats, its foam breaking into claws, with Mount Fuji small in the distance.' } },
    { id: 'boat', name: 'Two in a boat', years: 23, about: true, wall: '#8fb9d8',
      shared: 'Two figures, one small boat, and nobody says where it’s going. One goes into the night, the other into flowers.',
      a: { title: 'Island of the Dead', maker: 'Arnold Böcklin, 1880', museum: MET, rights: 'CC0', source: 'https://www.metmuseum.org/art/collection/search/435683', image: 'island-of-the-dead', full: 'assets/welcome/island-of-the-dead.jpg', size: [843, 509], alt: 'At night a small boat with a rower and a standing figure in white nears a rocky island crowded with tall dark cypresses.' },
      b: { title: 'Flower Clouds', maker: 'Odilon Redon, about 1903', museum: AIC, rights: 'CC0', source: 'https://www.artic.edu/artworks/76395', image: 'flower-clouds', full: 'assets/visit/redon-flower-clouds.jpg', size: [843, 699], alt: 'A small sailing boat with two figures floats beneath clouds of violet, orange, pink and blue.' } },
    { id: 'light', name: 'Light, twice', years: 260, about: true, wall: '#a9bb92',
      shared: 'In each room the light appears twice: the flame again in the mirror, the window again on the floor.',
      a: { title: 'The Penitent Magdalen', maker: 'Georges de La Tour, about 1640', museum: MET, rights: 'CC0', source: 'https://www.metmuseum.org/art/collection/search/436839', image: 'penitent-magdalen', full: 'assets/feelings/penitent-magdalen.jpg', size: [737, 1000], alt: 'A woman sits in the dark with her hands folded on a skull, facing a candle whose flame is doubled in a mirror.' },
      b: { title: 'Moonlight, Strandgade 30', maker: 'Vilhelm Hammershøi, 1900–1906', museum: MET, rights: 'CC0', source: 'https://www.metmuseum.org/art/collection/search/441933', image: 'moonlight', full: 'assets/welcome/hammershoi-moonlight.jpg', size: [843, 673], alt: 'An empty room at night. Moonlight comes through a tall window and lies on the floorboards as a pale grid.' } },
  ];
  const byId = id => document.getElementById(id);
  const src = work => `assets/welcome/pairs/${work.image}.jpg`;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const button = byId('closer'), years = byId('pair-years'), shared = byId('pair-shared');
  const chooser = byId('pair-chooser'), choices = chooser.querySelector('[role="group"]');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const figures = { a: pair.querySelector('[data-side="a"]'), b: pair.querySelector('[data-side="b"]') };
  const wait = ms => new Promise(resolve => setTimeout(resolve, still.matches ? 0 : ms));
  let current = pairs[0];
  let turn = 0;

  // The number always says how wide the doors are standing at this moment.
  let counting = 0;
  function count() {
    cancelAnimationFrame(counting);
    const began = performance.now();
    const step = now => {
      const open = Number(getComputedStyle(pair).getPropertyValue('--open'));
      const target = pair.dataset.state === 'open' ? 1 : 0;
      const settled = Math.abs(open - target) < .0005 || now - began > 3000;
      const value = settled ? (target ? current.years : 0) : Math.round(current.years * open);
      years.textContent = `${current.about && value ? 'about ' : ''}${value} ${value === 1 ? 'year' : 'years'}`;
      if (!settled) counting = requestAnimationFrame(step);
    };
    counting = requestAnimationFrame(step);
  }
  function setState(state) {
    pair.dataset.state = state;
    button.textContent = state === 'open' ? 'Bring them closer' : 'Let them go back';
    count();
  }
  function hang(next) {
    current = next;
    root.dataset.pair = pair.dataset.pair = next.id;
    pair.style.setProperty('--years', next.years);
    themeColor?.setAttribute('content', next.wall);
    for (const side of ['a', 'b']) {
      const work = next[side], figure = figures[side], image = figure.querySelector('img');
      figure.querySelector('a').href = work.full;
      image.width = work.size[0]; image.height = work.size[1];
      image.style.setProperty('--ar', (work.size[0] / work.size[1]).toFixed(3));
      image.alt = work.alt; image.src = src(work);
      figure.querySelector('cite').textContent = work.title;
      figure.querySelector('span').textContent = work.maker;
    }
    byId('pair-name').textContent = next.name;
    byId('pair-count').textContent = `${pairs.indexOf(next) + 1} of ${pairs.length}`;
    choices.querySelectorAll('button').forEach(choice => choice.setAttribute('aria-pressed', String(choice.dataset.choose === next.id)));
  }
  const ready = work => { const image = new Image(); image.src = src(work); return image.decode().catch(() => {}); };
  async function choose(next) {
    if (next === current) return;
    const mine = ++turn;
    const images = Promise.all([ready(next.a), ready(next.b)]);
    pair.classList.add('is-changing');
    setState('closed');
    await Promise.all([wait(640), Promise.race([images, wait(2500)])]);
    if (mine !== turn) return;
    hang(next);
    shared.textContent = next.shared;
    await wait(260);
    if (mine !== turn) return;
    pair.classList.remove('is-changing');
    setState('open');
  }
  for (const item of pairs) {
    const choice = document.createElement('button');
    choice.type = 'button'; choice.dataset.choose = item.id; choice.title = item.name;
    choice.setAttribute('aria-label', `${item.name}, ${item.about ? 'about ' : ''}${item.years} years apart`);
    choice.setAttribute('aria-pressed', String(item === current));
    choice.style.setProperty('--c', item.wall); choice.style.setProperty('--y', item.years);
    choice.addEventListener('click', () => choose(item));
    for (const hint of ['pointerenter', 'focus']) choice.addEventListener(hint, () => { ready(item.a); ready(item.b); }, { once: true });
    choices.append(choice);
  }
  chooser.hidden = false; button.hidden = false;
  button.addEventListener('click', () => { turn++; pair.classList.remove('is-changing'); setState(pair.dataset.state === 'open' ? 'closed' : 'open'); });

  // Arrival: the sentence is whole, then the doors open. Once, and never for anyone who asked for less motion.
  if (!still.matches && scrollY < 40 && !document.hidden) {
    pair.classList.add('is-changing', 'is-arriving');
    pair.dataset.state = 'closed'; years.textContent = '0 years';
    const mine = ++turn;
    const seen = Promise.all([...pair.querySelectorAll('.work img')].map(image => image.decode().catch(() => {})));
    Promise.race([seen, wait(1500)]).then(() => wait(700)).then(() => {
      pair.classList.remove('is-arriving');
      if (mine !== turn) return;
      pair.classList.remove('is-changing');
      setState('open');
    });
  }

  const viewer = byId('arrival-viewer');
  if (typeof viewer.showModal !== 'function') return;
  let opener;
  for (const side of ['a', 'b']) {
    const link = figures[side].querySelector('a');
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const work = current[side], image = byId('arrival-viewer-image'), source = byId('arrival-viewer-source');
      image.src = work.full; image.alt = work.alt;
      byId('arrival-viewer-title').textContent = work.title;
      byId('arrival-viewer-maker').textContent = work.maker;
      source.href = work.source; source.textContent = `${work.museum}, ${work.rights}`;
      opener = link;
      viewer.showModal();
    });
  }
  viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => opener?.focus({ preventScroll: true }));
})();

// Anna Vishenskaya's door is an eye. Stillness opens it; moving about lets it close again until it has opened once.
// Seven of her paintings have an eye in them. x and y say where it is, so the door always opens from the painting's own.
(() => {
  'use strict';
  const night = document.getElementById('anna');
  const lids = night?.querySelector('.lids'), image = lids?.querySelector('img');
  const line = document.getElementById('anna-line'), open = document.getElementById('anna-open'), blink = document.getElementById('anna-blink');
  if (!lids || !('IntersectionObserver' in window)) return;
  const paintings = [
    { file: 'poignant-wonder', title: 'Poignant Wonder', year: 2026, shape: .8065, x: .485, y: .437, alt: image.alt },
    { file: 'mothers-milk', title: 'Mother’s Milk', year: 2025, shape: .79, x: .508, y: .417, alt: 'A grey-blue star of many points floats in a clouded sky. At its centre is a single shining eye, and a white stream runs from it down into a pale pool.' },
    { file: 'becoming-human', title: 'Becoming Human', year: 2026, shape: .773, x: .482, y: .329, alt: 'A figure made of branching red threads stands on a chequered floor beside a broken column. In place of a face it has one open eye.' },
    { file: 'hello-darkness', title: 'Hello, Darkness', year: 2026, shape: .8455, x: .503, y: .303, alt: 'In a black frame, a dark eye hangs in a black sky. A thread of light falls from it to the horizon and becomes a pale stone path winding toward us.' },
    { file: 'rivers-of-time', title: 'Rivers of Time', year: 2026, shape: .831, x: .495, y: .203, alt: 'A hooded figure seen from behind stands before a gold, many-pointed star with an eye in it, looking over grey rivers and jagged rock.' },
    { file: 'the-father', title: 'The Father', year: 2025, shape: .629, x: .73, y: .177, alt: 'A cracked stone tower stands alone on an orange desert under a deep blue sky, where a pale eyeball hangs like a moon.' },
    { file: 'custodia', title: 'Custodia', year: 2026, shape: .857, x: .8, y: .09, alt: 'A weeping willow leans over a shining lake, and human eyes float in the pale sky around it, keeping watch.' },
  ];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const question = line.textContent;
  const OPEN_MS = 6000, SETTLE_MS = 500;
  let at = 0, lid = 0, near = false, done = false, blinking = false, lastInput = 0, last = 0, frame = 0, pointer = null;
  const src = painting => `assets/vishenskaya/${painting.file}-t.jpg`;
  const ready = painting => { const next = new Image(); next.src = src(painting); return next.decode().catch(() => {}); };
  // An eye is where two circles overlap. It starts as a slit inside the picture and ends wider than its farthest corner.
  const set = value => {
    lid = value;
    if (still.matches && lid > 0 && lid < 1) return;
    const { offsetWidth: width, offsetHeight: height } = image;
    const { x, y } = paintings[at];
    const slit = width * Math.min(.27, x, 1 - x), wide = width * Math.max(x, 1 - x) * 2.2, tall = height * Math.max(y, 1 - y) * 1.4;
    const across = slit * (1 + lid) + (wide - 2 * slit) * lid ** 4, half = height * .006 + tall * lid ** 1.9;
    lids.style.setProperty('--lid', lid.toFixed(4));
    lids.style.setProperty('--half', `${half.toFixed(2)}px`);
    lids.style.setProperty('--round', `${((across ** 2 + half ** 2) / (2 * half)).toFixed(2)}px`);
  };
  const finish = () => {
    done = true; set(1);
    night.dataset.lids = 'open'; open.hidden = true; blink.hidden = false; line.textContent = question;
    ready(paintings[(at + 1) % paintings.length]);
  };
  const tick = now => {
    frame = 0;
    if (done || !near) return;
    const passed = Math.min(now - last, 100); last = now;
    if (now - lastInput > SETTLE_MS && !document.hidden) { if (image.complete && image.naturalWidth) set(Math.min(1, lid + passed / OPEN_MS)); }
    else set(Math.max(0, lid - passed / 2500));
    if (lid >= 1) { finish(); return; }
    frame = requestAnimationFrame(tick);
  };
  const wake = () => { if (near && !done && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const moved = () => { lastInput = performance.now(); };
  // A blink: the lid comes down on one painting and goes up on the next.
  const move = (to, ms) => new Promise(resolve => {
    if (still.matches) { set(to); resolve(); return; }
    const from = lid, began = performance.now();
    const run = now => {
      const t = Math.min(1, (now - began) / ms);
      set(from + (to - from) * (1 - (1 - t) ** 2));
      if (t < 1) requestAnimationFrame(run); else resolve();
    };
    requestAnimationFrame(run);
  });
  async function another() {
    if (blinking) return;
    blinking = true;
    const next = paintings[(at + 1) % paintings.length], loaded = ready(next);
    night.dataset.lids = 'blinking';
    await move(0, 380); await loaded;
    at = paintings.indexOf(next);
    for (const [name, value] of [['--shape', next.shape], ['--x', next.x], ['--y', next.y]]) lids.style.setProperty(name, value);
    image.src = src(next); image.alt = next.alt;
    lids.querySelector('cite').textContent = next.title; lids.querySelector('figcaption span').textContent = next.year;
    await image.decode().catch(() => {});
    set(0);
    await move(1, 1700);
    finish(); blinking = false;
  }
  night.dataset.lids = 'closed'; set(0);
  line.textContent = 'This door opens when you hold still.';
  open.hidden = false;
  open.addEventListener('click', () => { finish(); night.querySelector('a').focus({ preventScroll: true }); });
  blink.addEventListener('click', another);
  addEventListener('pointermove', event => {
    if (pointer && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6) return;
    pointer = { x: event.clientX, y: event.clientY }; moved();
  }, { passive: true });
  addEventListener('resize', () => { if (!done) set(lid); });
  for (const type of ['scroll', 'wheel', 'touchmove', 'keydown']) addEventListener(type, moved, { passive: true });
  new IntersectionObserver(([entry]) => { near = entry.isIntersecting; moved(); wake(); }, { threshold: .6 }).observe(lids);
})();

// One work, one minute: nothing on the wall but the painting, and light crossing the floor.
(() => {
  'use strict';
  const open = document.getElementById('minute-open');
  const room = document.getElementById('minute');
  if (!open || typeof room.showModal !== 'function') return;
  const line = document.getElementById('minute-line');
  const invitation = line.textContent;
  let timer;
  open.hidden = false;
  open.addEventListener('click', () => {
    line.textContent = invitation;
    room.showModal();
    void room.offsetWidth;
    room.classList.add('is-running');
    timer = setTimeout(() => { line.textContent = 'That was a minute. Did you find both people?'; }, 60000);
  });
  room.querySelector('.viewer-close').addEventListener('click', () => room.close());
  room.addEventListener('close', () => { clearTimeout(timer); room.classList.remove('is-running'); open.focus({ preventScroll: true }); });
})();

(() => {
  'use strict';
  const form = document.getElementById('search-form');
  const input = document.getElementById('q');
  const status = document.getElementById('search-status');
  const results = document.getElementById('results');
  const more = document.getElementById('search-more');
  const room = document.getElementById('found');
  let catalogue;
  let requestId = 0;
  let matches = [];
  let shown = 0;
  let activeQuery = '';
  const pageSize = 12;
  const normalize = text => String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  function https(value) {
    try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; }
    catch { return ''; }
  }
  function imageURL(value) {
    const url = https(value);
    return /^https:\/\/artbitrage\.io\/(?:art|assets)\//.test(url) ? url.slice('https://artbitrage.io'.length) : url;
  }
  function node(tag, text) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    return element;
  }
  async function load() {
    if (!catalogue) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      catalogue = fetch('catalog/all.json', { signal: controller.signal }).then(response => {
        if (!response.ok) throw new Error('catalogue unavailable');
        return response.json();
      }).then(data => {
        if (!Array.isArray(data.artworks)) throw new Error('invalid catalogue');
        return data.artworks;
      }).catch(error => { catalogue = undefined; throw error; }).finally(() => clearTimeout(timeout));
    }
    return catalogue;
  }
  function renderMore() {
    const batch = matches.slice(shown, shown + pageSize);
    for (const work of batch) {
      const article = node('article'); article.className = 'result';
      const imageUrl = imageURL(work.thumbnail || work.image);
      if (imageUrl) {
        const image = node('img'); image.src = imageUrl;
        image.alt = work.title || 'Artwork'; image.loading = 'lazy';
        image.width = 400; image.height = 300;
        image.addEventListener('error', () => image.remove(), { once: true });
        article.append(image);
      }
      article.append(node('h3', work.title || 'Untitled'));
      article.append(node('p', [work.artist, work.date].filter(Boolean).join(' · ')));
      article.append(node('p', work.source_name || 'Museum collection'));
      const rightsText = work.license || 'unverified — check the source before reuse';
      article.append(node('p', 'Source rights · ' + rightsText + '. Check the museum record before reuse.'));
      const source = https(work.url);
      if (source) { const link = node('a', 'View at the museum ↗'); link.href = source; article.append(link); }
      results.append(article);
    }
    shown += batch.length;
    more.hidden = shown >= matches.length;
    status.textContent = matches.length ? `Showing ${shown} of ${matches.length} ${matches.length === 1 ? 'work' : 'works'} for “${activeQuery}”.` : `No works found for “${activeQuery}”. Try an artist, a title, or another word.`;
  }
  async function search(event) {
    event?.preventDefault();
    const query = input.value.trim();
    const thisRequest = ++requestId;
    activeQuery = query;
    room.hidden = false;
    results.replaceChildren(); more.hidden = true; matches = []; shown = 0;
    if (!query) { status.textContent = 'Enter a word, an artist, or a title to begin.'; return; }
    status.textContent = 'Looking through the collection…';
    try {
      const works = await load();
      if (thisRequest !== requestId) return;
      const terms = normalize(query).split(/\s+/);
      matches = works.filter(work => {
        const text = normalize([work.title, work.artist, work.medium, work.wing, work.note, work.source_name].join(' '));
        return terms.every(term => text.includes(term));
      });
      renderMore();
    } catch {
      if (thisRequest !== requestId) return;
      status.textContent = 'The catalogue could not load just now. Try again, or walk into the River.';
    }
  }
  form.addEventListener('submit', search);
  more.addEventListener('click', renderMore);
  document.querySelectorAll('[data-query]').forEach(button => {
    button.addEventListener('click', () => { input.value = button.dataset.query; search(); });
  });
})();
