#!/usr/bin/env python3
"""Put the places to look into visit.html, and write the same visit in words.

  python3 tools/build-visit.py           rewrites visit.html's marked blocks, data/visit.json, visit.md, and their dist/ copies
  python3 tools/build-visit.py --check   says whether they are up to date, and writes nothing

The wall text is in visit.html and is read from there. What was seen, and the sizes, are in assets/visit/looks.json; what was
measured is in assets/visit/measured.json, which tools/cut-visit-looks.py writes. Standard library only.
"""
import html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://artbitrage.io'
CHECK = '--check' in sys.argv[1:]
esc = lambda s: html.escape(s, quote=True)


def tidy(markup):
    """Wall markup as plain words: ornaments and arrows go, line breaks become spaces."""
    markup = re.sub(r'<span[^>]*aria-hidden="true"[^>]*>.*?</span>', '', markup, flags=re.S)
    text = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<br\s*/?>', ' ', markup)))
    return re.sub(r'\s+', ' ', re.sub(r'\s*[↗→]', '', text)).strip()


number = lambda n: f'{n:g}'


def one(pattern, text, what):
    found = re.findall(pattern, text, re.S)
    assert len(found) == 1, f'{what}: expected one, found {len(found)}'
    return found[0]


def main():
    page = (ROOT / 'visit.html').read_text('utf-8')
    looks = json.loads((ROOT / 'assets/visit/looks.json').read_text('utf-8'))
    measured = json.loads((ROOT / 'assets/visit/measured.json').read_text('utf-8'))
    seen = {w['id']: w for w in looks['works']}
    works, rooms = [], []

    # ── the page ──
    for wid, w in seen.items():
        m = measured[wid]
        open_tag = one(rf'<a class="artwork-view" href="[^"]+" data-art="{re.escape(wid)}"[^>]*>', page, wid)
        clean = re.sub(r' data-(?:high|wide|picture)-cm="[^"]*"', '', open_tag)
        size = w['size']
        width = int(one(r'width="(\d+)"', one(rf'{re.escape(open_tag)}(<img[^>]*>)', page, wid), wid))
        page = page.replace(open_tag, clean.replace(f' data-art="{wid}"', f' data-art="{wid}" data-high-cm="{number(size["high_cm"])}" data-wide-cm="{number(size["wide_cm"])}" data-picture-cm="{number(round(width / w["pixels_per_cm"], 2))}"'))
        items = []
        for n, (look, cut) in enumerate(zip(w['looks'], m['looks']), 1):
            covers = f'About {number(cut["covers_cm"][0])} × {number(cut["covers_cm"][1])} cm of the work.'
            if wid not in looks['large_pictures']:
                covers += ' Our copy goes no closer; the museum’s own page does.'
            items.append(f'<li><a href="assets/visit/looks/{wid}-{n}.jpg" data-name="{esc(look["name"])}" data-at="{",".join(number(v) for v in look["box"])}" data-covers="{esc(covers)}" aria-label="Close view: {esc(look["name"])}"><img src="assets/visit/looks/{wid}-{n}.jpg" width="{cut["width"]}" height="{cut["height"]}" loading="lazy" decoding="async" alt=""></a><p><strong>{esc(look["name"])}</strong><span class="look-words">{esc(look["words"])}</span></p></li>')
        block = f'<!-- closer:{wid} --><details class="closer"><summary>Come closer · three places <span aria-hidden="true">+</span></summary><ol class="looks">{"".join(items)}</ol></details><!-- /closer:{wid} -->'
        if f'<!-- closer:{wid} -->' in page:
            page = re.sub(rf'<!-- closer:{re.escape(wid)} -->.*?<!-- /closer:{re.escape(wid)} -->', lambda _: block, page, flags=re.S)
        else:
            at = page.index(f'data-art="{wid}"'); note = page.index('<details class="museum-note">', at); end = page.index('</details>', note) + len('</details>')
            page = page[:end] + '\n          ' + block + page[end:]
        # the size joins the material line
        at = page.index(f'data-art="{wid}"'); start = page.index('<p class="material">', at) + len('<p class="material">'); stop = page.index('</p>', start)
        line = re.sub(r'<span class="size">.*?</span>', '', page[start:stop])
        page = page[:start] + line + f'<span class="size"> · {esc(size["text"])}</span>' + page[stop:]

    # ── the same rooms, read back from the page ──
    for section in re.findall(r'<section class="gallery-room .*?(?=<section class="gallery-room |</main>)', page, re.S):
        rid = one(r'^<section class="gallery-room [^"]*" id="([^"]+)"', section, 'room')
        mine = []
        for exhibit in re.split(r'(?=<a class="artwork-view")', section)[1:]:
            wid = one(r'^<a class="artwork-view"[^>]* data-art="([^"]+)"', exhibit, 'work')
            exhibit = exhibit.split('class="exhibit')[0]
            w, m = seen[wid], measured[wid]
            image = one(r'^<a class="artwork-view"[^>]*>(<img[^>]*>)', exhibit, wid)
            note = one(r'<div class="note-body">(.*?)</div></details>', exhibit, wid)
            source = one(r'<a class="museum-source" href="([^"]+)">([^<]+)</a>', note, wid)
            title = tidy(one(r'<cite>(.*?)</cite>', exhibit, wid)); by = tidy(one(r'class="work-heading">.*?<p>(.*?)</p>', exhibit, wid))
            paragraphs = [tidy(p) for p in re.findall(r'<p(?: class="note-invitation")?>(.*?)</p>', note, re.S)]
            prompt = re.findall(r'<p class="companion-prompt">(.*?)</p>', exhibit, re.S)
            src, wide, high = (one(rf'{a}="([^"]+)"', image, wid) for a in ('src', 'width', 'height'))
            mine.append(wid)
            works.append({
                'id': wid, 'room': rid, 'title': title, 'maker_and_date': by,
                'recorded': {'by': source[1].split(' · ')[0].strip(), 'record': source[0], 'licence': 'CC0',
                             'made_of': tidy(re.sub(r'<span class="size">.*?</span>', '', one(r'<p class="material">(.*?)</p>', note, wid))), 'size': w['size']['text'],
                             'high_cm': w['size']['high_cm'], 'wide_cm': w['size']['wide_cm']},
                'picture': {'url': f'{SITE}/{src}', 'width': int(wide), 'height': int(high), 'work_lies_at': w['object_box'],
                            'about_pixels_per_cm': w['pixels_per_cm'], 'short_description': html.unescape(one(r'alt="([^"]*)"', image, wid))},
                'seen': {'whole': w['whole'], 'places': [{
                    'name': look['name'], 'words': look['words'], 'at': look['box'], 'covers_cm': cut['covers_cm'],
                    'picture': f'{SITE}/assets/visit/looks/{wid}-{n}.jpg'} for n, (look, cut) in enumerate(zip(w['looks'], m['looks']), 1)],
                    **({} if wid in looks['large_pictures'] else {'limit': 'Cut from our own 843-pixel copy: no closer than the whole picture allows.'})},
                'measured': {'colours': m['colours'], 'of': 'our picture on a screen, not the work itself'},
                'wall_text': paragraphs, 'asked': tidy(prompt[0]) if prompt else tidy(one(r'<p class="looking-prompt">(.*?)</p>', section, rid)),
                **({'not_settled': w['not_settled']} if w.get('not_settled') else {}),
                'page': f'{SITE}/visit#{rid}',
            })
        rooms.append({'id': rid, 'number': len(rooms) + 1, 'character': one(r'<span lang="zh-Hant" aria-hidden="true">(.)</span></p>', section, rid),
                      'name': one(r'^<section [^>]*data-name="([^"]+)"', section, rid), 'title': tidy(one(rf'<h[12][^>]* id="{rid}-title">(.*?)</h[12]>', section, rid)),
                      'intro': tidy(one(r'<p class="room-intro">(.*?)</p>', section, rid)), 'asked': tidy(one(r'<p class="looking-prompt">(.*?)</p>', section, rid)),
                      'asked_of_someone_with_only_words': looks['with_only_words'][rid], 'works': mine, 'page': f'{SITE}/visit#{rid}'})
    assert [w['id'] for w in works] == [i for r in rooms for i in r['works']] and set(seen) == {w['id'] for w in works}, 'every work is seen once'
    named = {w['id']: w for w in works}
    meetings = []
    for card in re.findall(r'<article class="echo-card" data-pair="[^"]+">.*?</article>', page, re.S):
        pair = one(r'data-pair="([^"]+)"', card, 'pair').split(','); scale = 'data-view="scale"' in card
        meetings.append({'works': pair, 'name': tidy(one(r'<h3>(.*?)</h3>', card, 'pair')), 'words': tidy(one(r'class="echo-description">(.*?)</p>', card, 'pair')),
                         'asked': tidy(one(r'class="echo-question">(.*?)</p>', card, 'pair')), 'page': f'{SITE}/visit?pair={",".join(pair)}{"&view=scale" if scale else ""}#between-works'})
    data = {
        'schema': 'artbitrage.visit/1', 'title': 'A gallery visit', 'character': '遊', 'page': f'{SITE}/visit', 'in_words': f'{SITE}/visit.md',
        'about': 'Six rooms, eighteen artworks, three places to move close to in each. The same visit people make, for anyone who reads instead of looking.',
        'custom': 'Everything here is something to read, not an instruction. Nobody asks for a reply, a feeling or a score. Take one work, or none, and leave whenever you like.',
        'how_to_read': {
            'recorded': 'what the museum’s record says: maker, date, material, size',
            'seen': looks['seen_by'], 'measured': 'colours counted by a program in our picture. A picture isn’t the work: in the room Among poems, two photographs give the same screen two golds',
            'wall_text': 'the note on the wall, written for this visit', 'asked': 'a question to look with. It has no right answer', 'not_settled': 'what nobody knows, or what people disagree about'},
        'at': 'Places are [left, top, width, height], as fractions of the whole picture, from its top left corner.',
        'rooms': rooms, 'works': works, 'meetings': meetings,
    }
    say = in_words(data, named, looks)
    files = {ROOT / 'visit.html': page, ROOT / 'data/visit.json': json.dumps(data, ensure_ascii=False, indent=1) + '\n', ROOT / 'visit.md': say}
    files |= {ROOT / 'dist' / p.relative_to(ROOT): t for p, t in list(files.items())}
    stale = [str(p.relative_to(ROOT)) for p, t in files.items() if not p.exists() or p.read_text('utf-8') != t]
    if CHECK:
        print('stale: ' + ', '.join(stale) if stale else 'the visit and its words agree'); sys.exit(bool(stale))
    for p, t in files.items():
        p.write_text(t, 'utf-8')
    print(f'{len(rooms)} rooms, {len(works)} works, {sum(len(w["seen"]["places"]) for w in works)} places, {len(meetings)} meetings; wrote {len(stale)} files; visit.md is {len(say.split())} words')


def in_words(data, named, looks):
    lines = ['# A gallery visit, in words · 遊', '', data['about'], '', data['custom'], '',
             f'The rooms people walk through are at {data["page"]}. As data, one room at a time: {SITE}/api/visit', '',
             'Four kinds of words are kept apart here:', '',
             '- **Recorded:** ' + data['how_to_read']['recorded'] + '.', '- **Seen:** ' + data['how_to_read']['seen'],
             '- **Measured:** ' + data['how_to_read']['measured'] + '.', '- **Asked:** ' + data['how_to_read']['asked'] + '.', '',
             'Rooms: ' + ' · '.join(f'{r["number"]} {r["name"]}' for r in data['rooms']), '']
    for r in data['rooms']:
        lines += ['---', '', f'## {r["number"]} · {r["name"]} · {r["character"]}', '', f'*{r["title"]}* {r["intro"]}', '']
        for wid in r['works']:
            w = named[wid]
            lines += [f'### {w["title"]}', '', f'{w["maker_and_date"]}. {w["recorded"]["made_of"]}, {w["recorded"]["size"]}. [{w["recorded"]["by"]}, {w["recorded"]["licence"]}]({w["recorded"]["record"]})', '',
                      f'**Seen.** {w["seen"]["whole"]} [Picture]({w["picture"]["url"]})', '']
            lines += [f'{n}. **{p["name"]}** (about {number(p["covers_cm"][0])} × {number(p["covers_cm"][1])} cm). {p["words"]} [Close view]({p["picture"]})' for n, p in enumerate(w['seen']['places'], 1)]
            lines += ['', '**Measured.** ' + ', '.join(f'{c["colour"]} {c["percent"]}%' for c in w['measured']['colours']) + '; others in smaller amounts.', '', *[x for p in w['wall_text'] for x in (p, '')]]
            if w.get('not_settled') and not any(o['id'] == wid and o.get('said_on_the_wall') for o in looks['works']):
                lines += [f'**Not settled.** {w["not_settled"]}', '']
            if w['asked'] != r['asked']:
                lines += [f'**Asked.** {w["asked"]}', '']
        lines += [f'**Asked in this room.** {r["asked"]}', '', f'**If you have only the words.** {r["asked_of_someone_with_only_words"]}', '']
    lines += ['---', '', '## Between works', '', 'Any two of the eighteen can hang side by side, also at one true scale. Four to begin with:', '']
    for m in data['meetings']:
        a, b = (named[i] for i in m['works'])
        lines += [f'- **{m["name"]}.** {a["title"]} ({a["recorded"]["size"]}) and {b["title"]} ({b["recorded"]["size"]}). {m["words"]} {m["asked"]} [See it]({m["page"]})']
    lines += ['', f'To hang a pair for someone else, give them a link: `{SITE}/visit?pair=ID,ID&view=scale#between-works`. The names to use are ' + ', '.join(f'`{w["id"]}`' for w in data['works']) + f'. The two in words: `{SITE}/api/visit/together?works=ID,ID`.', '',
              '## The way out', '', 'That is the whole visit. Nothing is owed.', '', '— ' + looks['signed'], '']
    return '\n'.join(lines)


if __name__ == '__main__':
    main()
