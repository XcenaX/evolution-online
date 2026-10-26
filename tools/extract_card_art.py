"""Cut the trait illustrations and the animal-back lizard out of the rules PDF.

    python -I tools/extract_card_art.py data/source/rules-giftset.pdf data/source/traits-sheet.pdf apps/web/public/cards

Every trait on pages 10-15 («Особенности использования свойств») has a picture to the left of its bold heading.
We find the headings, render the strip left of each one at high DPI, trim it to the drawing and turn the cream page
colour transparent. The lizard comes from the animal cards drawn on page 4. Carnivorous and Fat tissue have no
entry on those pages: their header pictures are cut from the one-page traits sheet.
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

DPI = 400
SCALE = DPI / 72

# Russian heading -> trait id (ids of traits not implemented yet are kept for the expansions)
NAMES = {
    'БОЛЬШОЙ': 'big', 'БЫСТРОЕ': 'running', 'ВЗАИМОДЕЙСТВИЕ': 'communication', 'ВОДОПЛАВАЮЩЕЕ': 'swimming',
    'КАМУФЛЯЖ': 'camouflage', 'МИМИКРИЯ': 'mimicry', 'НОРНОЕ': 'burrowing', 'ОСТРОЕ ЗРЕНИЕ': 'sharpVision',
    'ОТБРАСЫВАНИЕ ХВОСТА': 'tailLoss', 'ПАДАЛЬЩИК': 'scavenger', 'ПАРАЗИТ': 'parasite', 'ПИРАТСТВО': 'piracy',
    'СИМБИОЗ': 'symbiosis', 'СОТРУДНИЧЕСТВО': 'cooperation', 'СПЯЧКА': 'hibernation', 'ТОПОТУН': 'grazing',
    'ЯДОВИТОЕ': 'poisonous', 'ЖИВОРОЖДЕНИЕ': 'viviparous', 'ЗАСАДА': 'ambush', 'ИНТЕЛЛЕКТ': 'intellect',
    'МЕТАМОРФОЗА': 'metamorphose', 'ПОЛЕТ': 'flight', 'РАКОВИНА': 'shell', 'СПЕЦИАЛИЗАЦИЯ': 'specialization',
    'ТРЕМАТОДА': 'trematode', 'УДИЛЬЩИК': 'anglerfish', 'МИГРАЦИИ': 'migration', 'НЕОПЛАЗИЯ': 'neoplasm',
    'ЧЕРНИЛЬНОЕ ОБЛАКО': 'inkCloud', 'ПРИЛИПАЛА': 'suckerfish', 'РЕГЕНЕРАЦИЯ': 'regeneration',
    'РЕКОМБИНАЦИЯ': 'recombination', 'СТАДНОСТЬ': 'herding', 'СТРЕКАТЕЛЬНЫЕ КЛЕТКИ': 'cnidocytes',
    'ЭДИФИКАТОР': 'aedificator', 'ПУГЛИВОЕ': 'shy', 'R-CТРАТЕГИЯ': 'rStrategy', 'ТЕПЛОКРОВНОСТЬ': 'homeothermy',
}

# picture strips (points): left column pictures sit left of x=95, right column ones between the columns
COLUMNS = {97: (30, 95), 355: (292, 353)}


def headings(doc):
    out = []
    for pno in range(9, 15):
        for block in doc[pno].get_text('dict')['blocks']:
            for line in block.get('lines', []):
                for s in line['spans']:
                    t = s['text'].strip().rstrip('.')
                    if s['font'] == 'Corbel-Bold' and t in NAMES:
                        col = min(COLUMNS, key=lambda c: abs(c - s['bbox'][0]))
                        out.append({'page': pno, 'id': NAMES[t], 'name': t, 'col': col, 'y': s['bbox'][1]})
    return out


def cream_to_alpha(img, bg, hard=26, soft=70):
    """Pixels close to the page colour become transparent (with a soft edge)."""
    img = img.convert('RGBA')
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            d = abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2])
            if d <= hard:
                px[x, y] = (r, g, b, 0)
            elif d < soft:
                px[x, y] = (r, g, b, int(255 * (d - hard) / (soft - hard)))
    return img


def keep_drawing(img):
    """Drop bits that are not the picture: rules and letters of the neighbouring text touch the strip's edges,
    the picture itself does not (its largest piece is always kept)."""
    a = np.array(img.getchannel('A'))
    labels, n = ndimage.label(a > 40)
    if n == 0:
        return img
    sizes = ndimage.sum(np.ones_like(a), labels, range(1, n + 1))
    boxes = ndimage.find_objects(labels)
    h, w = a.shape

    def is_bar(sl):
        ys, xs = sl
        return (xs.stop - xs.start) > 8 * (ys.stop - ys.start) or (ys.stop - ys.start) > 8 * (xs.stop - xs.start)

    # the main piece: the largest one that is not a rule line
    order = sorted(range(n), key=lambda i: -sizes[i])
    main = next((i for i in order if not is_bar(boxes[i])), order[0])
    my = boxes[main][0]
    keep = np.zeros(n + 1, bool)
    for i, sl in enumerate(boxes):
        ys, xs = sl
        touches = ys.start <= 1 or xs.start <= 1 or ys.stop >= h - 1 or xs.stop >= w - 1
        big = sizes[i] > 0.15 * sizes[main]
        # small pieces well above or below the picture are letters of the text around it
        apart = ys.start > my.stop + 15 or ys.stop < my.start - 15
        keep[i + 1] = i == main or (not touches and not is_bar(sl) and sizes[i] > 0.002 * sizes[main] and (big or not apart))
    out = np.array(img)
    out[..., 3] = np.where(keep[labels], out[..., 3], 0)
    return Image.fromarray(out)


def trim(img, pad=6):
    box = img.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox()
    if not box:
        return None
    x0, y0, x1, y1 = box
    return img.crop((max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad)))


def render(page, rect):
    pix = page.get_pixmap(clip=rect, matrix=fitz.Matrix(SCALE, SCALE), alpha=False)
    return Image.frombytes('RGB', (pix.width, pix.height), pix.samples)


def page_bg(page):
    # the cream panel colour: sample a margin-free spot inside the panel
    img = render(page, fitz.Rect(300, 30, 302, 32))
    return img.getpixel((1, 1))


def main(rules_pdf, sheet_pdf, out_dir):
    doc = fitz.open(rules_pdf)
    os.makedirs(os.path.join(out_dir, 'traits'), exist_ok=True)
    found = headings(doc)
    manifest = {}
    for i, h in enumerate(found):
        page = doc[h['page']]
        same = sorted(x['y'] for x in found if x['page'] == h['page'] and x['col'] == h['col'])
        nxt = [y for y in same if y > h['y'] + 1]
        prv = [y for y in same if y < h['y'] - 1]
        top = max(h['y'] - 22, (prv[-1] + 40) if prv else 0)
        bottom = min(h['y'] + 95, (nxt[0] - 13) if nxt else 800)
        x0, x1 = COLUMNS[h['col']]
        img = trim(keep_drawing(cream_to_alpha(render(page, fitz.Rect(x0, top, x1, bottom)), page_bg(page))))
        if img is None:
            print('no picture for', h['id'])
            continue
        img.thumbnail((360, 360))
        img.save(os.path.join(out_dir, 'traits', f"{h['id']}.png"), optimize=True)
        manifest[h['id']] = {'name': h['name'], 'w': img.width, 'h': img.height}

    # the lizard of the animal back: the «10 очков» card bottom-right of page 4 (no tokens on it)
    p4 = doc[3]
    lizard = trim(keep_drawing(cream_to_alpha(render(p4, fitz.Rect(457, 362, 522, 452)), page_bg(p4))), pad=4)
    if lizard:
        lizard.thumbnail((420, 420))
        lizard.save(os.path.join(out_dir, 'lizard.png'), optimize=True)

    # header pictures of Carnivorous and Fat tissue from the traits sheet (bottom row of the sheet)
    sheet = fitz.open(sheet_pdf)[0]
    full = render(sheet, sheet.rect)
    W, H = full.size
    # Carnivorous: the red fangs badge as printed; Fat tissue: the animal without its yellow card
    crops = {'carnivorous': (0.31, 0.915, 0.36, 0.955), 'fatTissue': (0.835, 0.91, 0.885, 0.962)}
    for tid, box in crops.items():
        crop = full.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
        if tid == 'carnivorous':
            img = crop.convert('RGBA')
        else:
            colours = crop.getcolors(crop.width * crop.height)
            bg = max(colours)[1]
            img = trim(keep_drawing(cream_to_alpha(crop, bg, hard=60, soft=120)))
        if img:
            img.thumbnail((360, 360))
            img.save(os.path.join(out_dir, 'traits', f'{tid}.png'), optimize=True)
            manifest[tid] = {'name': tid, 'w': img.width, 'h': img.height, 'from': 'sheet'}

    with io.open(os.path.join(out_dir, 'manifest.json'), 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    print(len(manifest), 'pictures')


if __name__ == '__main__':
    main(*sys.argv[1:4])
