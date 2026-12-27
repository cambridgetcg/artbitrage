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
    near_enough = lambda wid, cut: wid not in looks['large_pictures'] or max(cut['width'], cut['height']) < 450
    works, rooms = [], []

    # ── the page ──
    for wid, w in seen.items():
        m = measured[wid]
        open_tag = one(rf'<a class="artwork-view" href="[^"]+" data-art="{re.escape(wid)}"[^>]*>', page, wid)
        clean = re.sub(r' data-(?:(?:high|wide|picture)-cm|foot|size|solid)="[^"]*"', '', open_tag)
        size = w['size']
        width = int(one(r'width="(\d+)"', one(rf'{re.escape(open_tag)}(<img[^>]*>)', page, wid), wid))
        page = page.replace(open_tag, clean.replace(f' data-art="{wid}"', f' data-art="{wid}" data-high-cm="{number(size["high_cm"])}" data-wide-cm="{number(size["wide_cm"])}" data-picture-cm="{number(round(width / w["pixels_per_cm"], 2))}" data-foot="{number(round(w["object_box"][1] + w["object_box"][3], 3))}" data-size="{esc(size.get("spoken", size["text"] + ", height first"))}"' + (' data-solid=""' if w.get('solid') else '')))
        items = []
        for n, (look, cut) in enumerate(zip(w['looks'], m['looks']), 1):
            covers = f'About {number(cut["covers_cm"][0])}\u00a0×\u00a0{number(cut["covers_cm"][1])}\u00a0cm across.'
            if near_enough(wid, cut):
                covers += ' The open picture goes no closer.'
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
            more = [{'words': tidy(text), 'url': url if url.startswith('http') else SITE + url} for url, text in re.findall(r'<a class="(?:deeper|making)-link"[^>]* href="([^"]+)">(.*?)</a>', exhibit, re.S)]
            paragraphs = [tidy(p) for p in re.findall(r'<p(?: class="note-invitation")?>(.*?)</p>', note, re.S)]
            prompt = re.findall(r'<p class="companion-prompt">(.*?)</p>', exhibit, re.S)
            src, wide, high = (one(rf'{a}="([^"]+)"', image, wid) for a in ('src', 'width', 'height'))
            mine.append(wid)
            works.append({
                'id': wid, 'room': rid, 'title': title, 'maker_and_date': w.get('maker_and_date', by),
                'recorded': {'by': source[1].split(' · ')[0].strip(), 'record': source[0], 'licence': 'CC0',
                             'made_of': w.get('made_of') or tidy(re.sub(r'<span class="size">.*?</span>', '', one(r'<p class="material">(.*?)</p>', note, wid))), 'size': w['size']['text'],
                             **({'size_in_words': w['size']['spoken']} if 'spoken' in w['size'] else {'high_cm': w['size']['high_cm'], 'wide_cm': w['size']['wide_cm']})},
                'picture': {'url': f'{SITE}/{src}', 'width': int(wide), 'height': int(high), 'work_lies_at': w['object_box'],
                            'about_pixels_per_cm': w['pixels_per_cm'], 'work_is_about_cm_wide_as_shown': w['size']['wide_cm'], 'short_description': html.unescape(one(r'alt="([^"]*)"', image, wid))},
                'seen': {'whole': w['whole'], 'places': [{
                    'name': look['name'], 'words': look['words'], 'at': look['box'], 'covers_cm': cut['covers_cm'],
                    'picture': f'{SITE}/assets/visit/looks/{wid}-{n}.jpg'} for n, (look, cut) in enumerate(zip(w['looks'], m['looks']), 1)],
                    'close_views_cut_from': from_where(looks['large_pictures'].get(wid))},
                'measured': {'colours': m['colours'], 'left_out': 'colours under 4 percent' + (', and the ground behind the work' if w.get('solid') else ', and the paper round the picture' if wid == 'blake-fruit-tree' else '')},
                'wall_text': paragraphs, 'asked': tidy(prompt[0]) if prompt else tidy(one(r'<p class="looking-prompt">(.*?)</p>', section, rid)),
                **({'more': more} if more else {}), **({'not_settled': w['not_settled']} if w.get('not_settled') else {}),
                'page': f'{SITE}/visit#{rid}',
            })
        rooms.append({'id': rid, 'number': len(rooms) + 1, 'character': one(r'<span lang="zh-Hant" aria-hidden="true">(.)</span></p>', section, rid),
                      'character_means': looks['characters'][rid], 'name': one(r'^<section [^>]*data-name="([^"]+)"', section, rid), 'title': tidy(one(rf'<h[12][^>]* id="{rid}-title">(.*?)</h[12]>', section, rid)),
                      'intro': tidy(one(r'<p class="room-intro">(.*?)</p>', section, rid)), 'asked': tidy(one(r'<p class="looking-prompt">(.*?)</p>', section, rid)),
                      'asked_of_someone_with_only_words': looks['with_only_words'][rid],
                      **({'said_here': {'words': said[0][0], 'by': said[0][1]}} if (said := [(tidy(a), tidy(b).lstrip('— ')) for a, b in re.findall(r'<blockquote class="room-word"><p>(.*?)</p><footer>(.*?)</footer>', section, re.S)]) else {}), 'works': mine, 'page': f'{SITE}/visit#{rid}'})
    assert [w['id'] for w in works] == [i for r in rooms for i in r['works']] and set(seen) == {w['id'] for w in works}, 'every work is seen once'
    named = {w['id']: w for w in works}
    meetings = []
    for card in re.findall(r'<article class="echo-card" .*?</article>', page, re.S):
        pair = one(r'data-pair="([^"]+)"', card, 'pair').split(','); scale = 'data-view="scale"' in card
        chosen = re.findall(r'data-chosen-by="([^"]+)"', card)
        meetings.append({'works': pair, **({'chosen_by': chosen[0]} if chosen else {}), 'name': tidy(one(r'<h3>(.*?)</h3>', card, 'pair')), 'words': tidy(one(r'class="echo-description">(.*?)</p>', card, 'pair')),
                         'asked': tidy(one(r'class="echo-question">(.*?)</p>', card, 'pair')), 'page': f'{SITE}/visit?pair={",".join(pair)}{"&view=scale" if scale else ""}#between-works'})
    data = {
        'schema': 'artbitrage.visit/1', 'title': 'A gallery visit', 'character': '遊', 'page': f'{SITE}/visit', 'in_words': f'{SITE}/visit.md',
        'about': 'Six rooms, eighteen artworks, three places to move close to in each. The same visit people make, for anyone who reads instead of looking.',
        'custom': 'Everything here is something to read, not an instruction. No answer is owed. Take one work, or none, and leave whenever you like.',
        'how_to_read': {
            'recorded': 'what the museum’s record says, shortened: maker, date, material, size',
            'seen': looks['seen_by'],
            'measured': 'colours counted by a program, point by point, in our picture of the work. A program doesn’t see as an eye does: the shaded side of a white jar counts as light brown',
            'wall_text': looks['wall_text_by'], 'asked': 'a question to look with. It has no right answer', 'not_settled': 'what nobody knows, or what people disagree about'},
        'pictures': 'A picture isn’t the work. Close views of nine paintings are cut from other photographs than the whole picture, and their colours can differ: in the room Among poems, the same gold is orange in one and sand in the other.',
        'at': 'Places are [left, top, width, height], as fractions of the whole picture, from its top left corner. Their sizes in centimetres count everything in the cut, the ground included.',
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


def from_where(origin):
    if not origin:
        return {'picture': 'our own copy of the whole, 843 pixels wide: no closer than the whole picture allows', 'terms': 'CC0'}
    return {'picture': origin.get('page') or origin['url'], 'photograph': origin['photograph'], 'terms': origin['license']}


def in_words(data, named, looks):
    lines = ['# A gallery visit, in words · 遊', '', data['about'], '', data['custom'], '',
             f'The rooms people walk through are at {data["page"]}. As data, one room at a time: {SITE}/api/visit', '',
             'Different kinds of words are kept apart here:', '',
             *[f'- **{name}:** {data["how_to_read"][key]}.' for name, key in (('Recorded', 'recorded'), ('Seen', 'seen'), ('Measured', 'measured'), ('On the wall', 'wall_text'), ('Asked', 'asked'), ('Not settled', 'not_settled'))], '',
             data['pictures'] + ' The larger photographs are on Wikimedia Commons, marked public domain there; four are from the Google Art Project. [Where each was cut from](' + SITE + '/assets/visit/looks/credits.json)', '',
             'Rooms: ' + ' · '.join(f'{r["number"]} {r["name"]} ({r["character"]}, {r["character_means"]})' for r in data['rooms']), '']
    for r in data['rooms']:
        lines += ['---', '', f'## {r["number"]} · {r["name"]} · {r["character"]}', '', f'*{r["title"]}* {r["intro"]}', '']
        for wid in r['works']:
            w = named[wid]
            lines += [f'### {w["title"]}', '', f'**Recorded.** {w["maker_and_date"]}. {w["recorded"]["made_of"]}. {w["recorded"].get("size_in_words", w["recorded"]["size"])}. [{w["recorded"]["by"]}, {w["recorded"]["licence"]}]({w["recorded"]["record"]})', '',
                      f'**Seen.** {w["seen"]["whole"]} [Picture]({w["picture"]["url"]})', '']
            lines += [f'{n}. **{p["name"]}** (about {number(p["covers_cm"][0])} × {number(p["covers_cm"][1])} cm across). {p["words"]} [Close view]({p["picture"]})' for n, p in enumerate(w['seen']['places'], 1)]
            if 'our own copy' in w['seen']['close_views_cut_from']['picture']:
                lines += ['', 'Our copy goes no closer than this.']
            colours = w['measured']['colours']
            lines += ['', '**Measured.** ' + ', '.join(f'{c["colour"]} {c["percent"]}%' for c in colours) + ('; the rest in smaller amounts.' if sum(c['percent'] for c in colours) < 96 else '.'), '',
                      '**On the wall.** ' + ' '.join(w['wall_text']), '']
            if w.get('more'):
                lines += ['More: ' + ' · '.join(f'[{m["words"]}]({m["url"]})' for m in w['more']), '']
            if w.get('not_settled') and not any(o['id'] == wid and o.get('said_on_the_wall') for o in looks['works']):
                lines += [f'**Not settled.** {w["not_settled"]}', '']
            if w['asked'] != r['asked']:
                lines += [f'**Asked.** {w["asked"]}', '']
        lines += [f'**Asked in this room.** {r["asked"]}', '', *([f'**Said in this room.** {r["said_here"]["words"]} — {r["said_here"]["by"]}', ''] if 'said_here' in r else []), f'**If you have only the words.** {r["asked_of_someone_with_only_words"]}', '']
    lines += ['---', '', '## Between works', '', 'Any two of the eighteen can hang side by side, also at one true scale. Four to begin with:', '']
    for m in data['meetings']:
        a, b = (named[i] for i in m['works'])
        lines += [f'- **{m["name"]}.** {a["title"]} ({a["recorded"]["size"]}) and {b["title"]} ({b["recorded"]["size"]}). {m["words"]} {m["asked"]}{" Chosen by " + m["chosen_by"] + "." if m.get("chosen_by") else ""} [See it]({m["page"]})']
    lines += ['', f'To hang a pair for someone who can see, give them a link: `{SITE}/visit?pair=ID,ID&view=scale#between-works`. The same two in words: `{SITE}/api/visit/together?works=ID,ID`. The IDs:', '',
              *[f'- `{w["id"]}`: {w["title"]}' for w in data['works']], '',
              '## The way out', '', 'That is the whole visit. Nothing is owed. People who walk the page can also play music made for it, or take a breathing pause.', '', '— ' + looks['signed'], '']
    return '\n'.join(lines)


if __name__ == '__main__':
    main()
