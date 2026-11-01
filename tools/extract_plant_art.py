"""Cut the art of the «Растения» expansion out of its rulebook.

    python -I tools/extract_plant_art.py data/source/evo-plant_rus.pdf apps/web/public/cards/plants

Unlike tools/extract_card_art.py this tool does not crop page pixels. The cards in the rulebook are vector drawings
painted one over another, with tokens and arrows on top, and every top-level q..Q object of a page content stream is
one placed item. So each picture is rendered from a copy of the page holding only the objects it needs: covered cards
come back whole (page 12 hides their text under other cards), tokens disappear, and without the page panel the
background is really transparent.

Object numbers below are for this exact PDF (the file in data/source, InDesign export of 2016-11-14). `check_pdf`
fails if the page structure differs.
"""
import io
import json
import os
import re
import sys

import fitz  # PyMuPDF
import numpy as np
from PIL import Image
from scipy import ndimage

# ---------------------------------------------------------------------------------------------
# Content stream surgery

TOKEN = re.compile(rb"\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]*>|<<|>>|\[|\]|/[^\s/\[\]()<>]+|[+-]?[\d.]+|[A-Za-z'\"*]+[A-Za-z0-9*]*|%[^\n]*")
TEXT_BLOCK = re.compile(rb"\bBT\b.*?\bET\b", re.S)
SHOW_TEXT = re.compile(rb"(\((?:\\.|[^\\()])*\)|\[[^\]]*\])\s*T[jJ]")
SKIP = (b'(', b'<', b'[', b']', b'/', b'%')


def objects(c):
    """Top-level pieces of a content stream as (start, end)."""
    depth, start, out = 0, 0, []
    for m in TOKEN.finditer(c):
        t = m.group(0)
        if t[:1] in SKIP:
            continue
        if t == b'q':
            if depth == 0:
                if c[start:m.start()].strip():
                    out.append((start, m.start()))
                start = m.start()
            depth += 1
        elif t == b'Q':
            depth -= 1
            if depth == 0:
                out.append((start, m.end()))
                start = m.end()
    if c[start:].strip():
        out.append((start, len(c)))
    return out


def children(c, a, b):
    """Depth-1 q..Q pieces of a top-level object as (start, end)."""
    depth, start, out = 0, None, []
    for m in TOKEN.finditer(c, a, b):
        t = m.group(0)
        if t[:1] in SKIP:
            continue
        if t == b'q':
            depth += 1
            if depth == 2:
                start = m.start()
        elif t == b'Q':
            if depth == 2:
                out.append((start, m.end()))
            depth -= 1
    return out


def ranges(spec):
    """'3,5-7' -> {3, 5, 6, 7}"""
    out = set()
    for item in filter(None, spec.split(',')):
        lo, _, hi = item.partition('-')
        out.update(range(int(lo), int(hi or lo) + 1))
    return out


def keep_only(c, keep, parts=None):
    """The stream with only the objects in `keep`; `parts` maps an object to the children of it to keep."""
    out = []
    for i, (a, b) in enumerate(objects(c)):
        if i not in keep:
            # text blocks at the top level set the font and colour for the ones after them: keep that, drop the glyphs
            if c[a:b].lstrip().startswith(b'BT'):
                out.append(SHOW_TEXT.sub(b'', c[a:b]))
            continue
        if parts and i in parts:
            pos = a
            for j, (x, y) in enumerate(children(c, a, b)):
                if j not in parts[i]:
                    out.append(c[pos:x])
                    pos = y
            out.append(c[pos:b])
        else:
            out.append(c[a:b])
    return b'\n'.join(out)


def render(doc, page, clip, keep=None, parts=None, width=640, no_text=False, trim=True):
    """An RGBA picture of `clip` (points) on a page reduced to the given objects, cropped to what was painted."""
    p = doc[page - 1]
    xref = p.get_contents()[0]
    original = p.read_contents()
    body = keep_only(original, keep, parts)
    if no_text:
        body = TEXT_BLOCK.sub(b'', body)
    doc.update_stream(xref, body)
    rect = fitz.Rect(*clip)
    scale = width / rect.width
    pix = doc[page - 1].get_pixmap(matrix=fitz.Matrix(scale, scale), clip=rect, alpha=True)
    img = Image.frombytes('RGBA', (pix.width, pix.height), pix.samples)
    doc.update_stream(xref, original)
    if not trim:
        return img
    box = img.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    return img.crop(box) if box else None


def every_object_but(doc, page, *drop):
    n = len(objects(doc[page - 1].read_contents()))
    gone = set().union(*[ranges(d) for d in drop])
    return set(range(n)) - gone


PANEL = (233, 241, 225)  # the light page panel
WINDOW = (20, 83, 40)  # the dark food window of a plant card


def strip_panel(img, colour=PANEL, tolerance=60):
    """Remove the halo and backing squares of this colour: pixels joined to the edge of the picture."""
    a = np.array(img)
    near = (np.abs(a[..., :3].astype(int) - np.array(colour)).sum(axis=2) <= tolerance) | (a[..., 3] < 8)
    labels, _ = ndimage.label(near)
    edge = set(labels[0]) | set(labels[-1]) | set(labels[:, 0]) | set(labels[:, -1])
    edge.discard(0)
    a[..., 3] = np.where(np.isin(labels, list(edge)), 0, a[..., 3])
    # one pixel off the outline takes the antialiased rim of the old background with it
    a[..., 3] = ndimage.minimum_filter(a[..., 3], size=3)
    out = Image.fromarray(a)
    box = out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    return out.crop(box) if box else out


def drop_hairlines(img):
    """Remove long thin leftovers of a frame: pieces that fill almost nothing of their wide bounding box."""
    a = np.array(img)
    labels, n = ndimage.label(a[..., 3] > 8, structure=np.ones((3, 3)))
    for i, sl in enumerate(ndimage.find_objects(labels)):
        ys, xs = sl
        h, w = ys.stop - ys.start, xs.stop - xs.start
        area = (labels[sl] == i + 1).sum()
        if max(w, h) > img.width / 3 and area < 0.04 * w * h:
            a[..., 3][labels == i + 1] = 0
    out = Image.fromarray(a)
    return out.crop(out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())


# ---------------------------------------------------------------------------------------------
# What to cut. Clips are in points. Object 0 of every page is the page panel: leaving it out gives transparency.

# plant cards, from the illustrations without tokens on them where possible
PLANT_CARDS = {
    # id: (page, clip, dropped objects)
    'ephemeral': (6, (61, 318, 178, 372.2), '0'),
    'perennial': (6, (178.8, 318, 295.5, 372.2), '0'),
    'fruits': (6, (61, 373, 178, 427.2), '0'),
    'carnivorous': (6, (178.8, 373, 295.5, 427.2), '0'),
    'succulent': (7, (52, 174, 160.5, 226), '0,63-94'),
    'legume': (7, (198, 246, 306, 297), '0,63-94'),
    'grass': (2, (153, 334, 206.5, 360), '0,26-207'),
    'fungi': (2, (211, 306, 264.5, 331.6), '0,26-207'),
}

# where the plant's own drawing sits on a plant card (fractions of the card): right of the name, inside the frame
CARD_PICTURES = {
    'grass': (0.745, 0.57, 0.955, 0.925),
    'perennial': (0.795, 0.53, 0.955, 0.925),
    'succulent': (0.775, 0.59, 0.955, 0.925),
    'fruits': (0.82, 0.57, 0.955, 0.925),
    'legume': (0.78, 0.57, 0.955, 0.925),
}

# drawings printed next to the rule texts
PLANT_ART = {
    'fungi': (8, (52, 264, 110, 307)),
    'liana': (8, (62, 374, 96, 415)),
    'carnivorous': (9, (52, 56, 107, 97)),
    'ephemeral': (10, (58, 140, 114, 180)),
}
TRAIT_ART = {
    'aquatic': (10, (50, 199, 106, 254)),
    'tree': (10, (50, 258, 106, 313)),
    'spiky': (10, (50, 316, 106, 372)),
    'rootVegetable': (10, (50, 375, 106, 431)),
    'officinalis': (11, (49, 50, 106, 106)),
    'honey': (11, (49, 153, 106, 210)),
    'mycorrhiza': (11, (49, 233, 104, 289)),
    'proteinRich': (12, (51, 148, 104.5, 202)),
    'parasitic': (12, (51, 207, 105, 260)),
}

# the whole trait cards of illustration 6 on page 12 (the rotated ones lie upside down there);
# the three cards under the parasites are children of object 29
TRAIT_CARDS = {
    # id: (clip, kept objects, children of object 29 to keep, rotate)
    'aquatic': ((69, 276, 125, 358), '52-53,54', None, False),
    'honey': ((200, 257, 257, 339), '27-29', '0-144', False),
    'rootVegetable': ((177, 266, 234, 349), '29-43', '340-358', False),
    'officinalis': ((248, 340, 305, 422), '29', '145-339', True),
    'parasitic': ((218, 332, 275, 414), '48-51', None, True),
}

SYMBOLS = {
    # id: (page, clip, kept objects, children, width)
    'cover': (2, (180, 200, 194.7, 215.6), '6', None, 200),
    'mutation': (16, (51, 168, 66, 182), '10', None, 160),
    'glyph-animal': (12, (220.5, 304.8, 225.2, 309.2), '29', {29: '142'}, 96),
    'glyph-plant': (12, (213.8, 308.7, 217.2, 312.4), '29', {29: '144'}, 96),
}


def check_pdf(doc):
    if len(doc) != 16 or len(objects(doc[11].read_contents())) != 87:
        raise SystemExit('this is not the PDF the object numbers were taken from')


def save(img, path, manifest, key, name=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)
    manifest[key] = {'w': img.width, 'h': img.height, **({'name': name} if name else {})}


def cream_to_alpha(img, hard=26, soft=70, bg=None):
    """The cream card panel around a drawing becomes transparent (with a soft edge)."""
    img = img.copy()
    bg = bg or img.getpixel((2, 2))[:3]
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            d = abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2])
            if d <= hard:
                px[x, y] = (r, g, b, 0)
            elif d < soft:
                px[x, y] = (r, g, b, min(a, int(255 * (d - hard) / (soft - hard))))
    return img


def main(pdf, out):
    doc = fitz.open(pdf)
    check_pdf(doc)
    manifest = {}

    cards = {}
    for pid, (page, clip, drop) in PLANT_CARDS.items():
        img = strip_panel(render(doc, page, clip, every_object_but(doc, page, drop), width=720))
        cards[pid] = img
        save(img, os.path.join(out, 'cards', f'{pid}.png'), manifest, f'cards/{pid}')

    for pid, (x0, y0, x1, y1) in CARD_PICTURES.items():
        c = cards[pid]
        crop = c.crop((int(x0 * c.width), int(y0 * c.height), int(x1 * c.width), int(y1 * c.height)))
        pic = cream_to_alpha(crop)
        box = pic.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
        save(pic.crop(box), os.path.join(out, 'art', f'{pid}.png'), manifest, f'art/{pid}')

    for pid, (page, clip) in PLANT_ART.items():
        img = strip_panel(render(doc, page, clip, every_object_but(doc, page, '0'), width=420, no_text=True))
        if pid == 'ephemeral':
            img = drop_hairlines(img)
        if pid == 'liana':
            # the panel shows through the loops of the stem
            img = cream_to_alpha(img, bg=PANEL)
        save(img, os.path.join(out, 'art', f'{pid}.png'), manifest, f'art/{pid}')

    for tid, (page, clip) in TRAIT_ART.items():
        img = strip_panel(render(doc, page, clip, every_object_but(doc, page, '0'), width=360, no_text=True))
        save(img, os.path.join(out, 'traits', f'{tid}.png'), manifest, f'traits/{tid}')

    for tid, (clip, keep, kids, rotate) in TRAIT_CARDS.items():
        parts = {29: ranges(kids)} if kids else None
        if tid == 'aquatic':
            parts = {54: ranges('0-92')}
        img = render(doc, 12, clip, ranges(keep), parts, width=520)
        if rotate:
            img = img.rotate(180)
        save(img, os.path.join(out, 'traitcards', f'{tid}.png'), manifest, f'traitcards/{tid}')

    for sid, (page, clip, keep, kids, width) in SYMBOLS.items():
        parts = {k: ranges(v) for k, v in kids.items()} if kids else None
        img = render(doc, page, clip, ranges(keep), parts, width=width)
        save(img, os.path.join(out, 'symbols', f'{sid}.png'), manifest, f'symbols/{sid}')

    # the apple of predators' food: its bite is the dark food window showing through the drawing. Take the whole
    # drawing, then cut out what is window-coloured on the card, below the (just as dark) leaf and stem.
    clip = (67, 379, 80, 393)
    whole = np.array(render(doc, 6, clip, ranges('71-72'), width=200, trim=False))
    card = np.array(render(doc, 6, clip, every_object_but(doc, 6, '0'), width=200, trim=False))
    bite = np.abs(card[..., :3].astype(int) - np.array(WINDOW)).sum(axis=2) <= 90
    bite[: int(card.shape[0] * 0.3)] = False
    whole[..., 3] = np.where(bite, 0, whole[..., 3])
    apple = Image.fromarray(whole)
    apple = apple.crop(apple.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
    save(apple, os.path.join(out, 'symbols', 'apple.png'), manifest, 'symbols/apple')

    # the back of the plant deck: the front of the deck drawn on page 2
    back = render(doc, 2, (272, 262, 306, 322), every_object_but(doc, 2, '0'), width=360, no_text=True)
    save(back, os.path.join(out, 'symbols', 'plant-deck.png'), manifest, 'symbols/plant-deck')

    with io.open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    print(len(manifest), 'pictures')


if __name__ == '__main__':
    main(*sys.argv[1:3])
