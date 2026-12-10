"""Thêm chữ tiếng Việt thẳng vào Excalifont, theo đúng cách tác giả font đặt dấu.

Chạy: uv run --with fonttools --with brotli --with skia-pathops scripts/vietnamese-font.py
Ra: public/vi/excalifont.woff2 (font Latin gốc + chữ Việt, cùng một file để kerning chạy liền mạch)

- Dấu sắc, huyền, ngã, mũ, trăng và chỗ đặt: lấy từ chính các chữ á à ã â ă... tác giả đã vẽ.
- Dấu hỏi và móc: font không có, vẽ bằng đúng độ dày nét.
- Chữ ghép được kern y như chữ gốc của nó.
- Dấu nào chạm phần còn lại thì đẩy ra; còn chồng lấn là script báo lỗi.
"""

import copy
import glob
import sys
import unicodedata

import pathops
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

FONTS = "node_modules/@excalidraw/excalidraw/dist/prod/fonts/Excalifont"
MAIN = f"{FONTS}/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2"
OUT = "public/vi/excalifont.woff2"
STROKE = 72  # độ dày nét (đơn vị font, 1000 = 1em)
GAP = 22  # khoảng hở tối thiểu

GRAVE, ACUTE, HAT, TILDE, BREVE, HOOK, HORN, DOT = (
    "̀", "́", "̂", "̃", "̆", "̉", "̛", "̣"
)

glyphs = {}  # ký tự -> (đường nét, độ rộng)
for source in sorted(glob.glob(f"{FONTS}/*.woff2"), key=lambda p: p == MAIN):
    font = TTFont(source)
    glyph_set = font.getGlyphSet()
    for codepoint, name in font.getBestCmap().items():
        path = pathops.Path()
        glyph_set[name].draw(path.getPen(glyphSet=glyph_set))
        glyphs[chr(codepoint)] = (path, glyph_set[name].width)


def moved(path, sx=1.0, sy=1.0, dx=0.0, dy=0.0):
    out = pathops.Path()
    path.draw(TransformPen(out.getPen(), (sx, 0, 0, sy, dx, dy)))
    return out


def union(a, b):
    return pathops.op(a, b, pathops.PathOp.UNION)


def stroked(path, width):
    out = moved(path)
    out.stroke(width, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    out.convertConicsToQuads()
    return out


def pen_stroke(start, *curves, width=STROKE):
    path = pathops.Path()
    pen = path.getPen()
    pen.moveTo(start)
    for curve in curves:
        pen.curveTo(*curve)
    pen.endPath()
    path.stroke(width, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    path.convertConicsToQuads()
    return path


def center(path):
    x0, _, x1, _ = path.bounds
    return (x0 + x1) / 2


def placed(path, x, y):
    """Đặt đáy-giữa của đường nét vào (x, y)."""
    return moved(path, dx=x - center(path), dy=y - path.bounds[1])


def sized(path, scale):
    """Thu nhỏ nhưng giữ độ dày nét."""
    if scale >= 1:
        return path
    x, y = center(path), path.bounds[1]
    small = moved(path, scale, scale, x * (1 - scale), y * (1 - scale))
    return union(small, stroked(small, STROKE * (1 - scale) * 0.85))


def collides(mark, ink, gap=GAP):
    near = union(mark, stroked(mark, gap * 2))
    return abs(pathops.op(near, ink, pathops.PathOp.INTERSECTION).area) > 1


def push(mark, ink, dx, dy, gap=GAP):
    for _ in range(120):
        if not collides(mark, ink, gap):
            return mark
        mark = moved(mark, dx=dx, dy=dy)
    raise ValueError("không tách được dấu")


def accent_of(char):
    """Phần dấu trong một chữ có sẵn, ví dụ dấu sắc trong á (đúng hình, đúng chỗ)."""
    base = unicodedata.normalize("NFD", char)[0]
    base_top = glyphs["ı" if base == "i" else base][0].bounds[3]
    accent = pathops.Path()
    for contour in glyphs[char][0].contours:
        if contour.bounds[1] > base_top - 45:
            contour.draw(accent.getPen())
    if not list(accent.contours):
        raise ValueError(f"không tách được dấu của {char}")
    return accent


def designed(base, mark):
    """Chữ tác giả đã vẽ sẵn cho base + mark, nếu có."""
    char = unicodedata.normalize("NFC", base + mark)
    return char if len(char) == 1 and char in glyphs else None


# Dáng chuẩn của từng dấu, lấy từ chữ a / A.
LOWER = {ACUTE: accent_of("á"), GRAVE: accent_of("à"), TILDE: accent_of("ã"), HAT: accent_of("â"), BREVE: accent_of("ă")}
UPPER = {ACUTE: accent_of("Á"), GRAVE: accent_of("À"), TILDE: accent_of("Ã"), HAT: accent_of("Â"), BREVE: accent_of("Ă")}

# Dấu hỏi: móc câu viết tay, hơi nghiêng như dấu sắc của font.
hook = pen_stroke(
    (-46, 118),
    ((-30, 168), (58, 176), (56, 122)),
    ((54, 84), (4, 80), (-4, 22)),
    width=STROKE * 0.96,
)
LOWER[HOOK] = hook
UPPER[HOOK] = moved(hook, 0.95, 0.95)


def anchor(base, mark):
    """Chỗ tác giả đặt một dấu thanh trên chữ này: (giữa, đáy)."""
    capital = base.isupper()
    for reference in (mark, ACUTE, GRAVE, HAT):
        char = designed(base, reference)
        if char:
            accent = accent_of(char)
            x = center(accent)
            # sắc lệch phải, huyền lệch trái: đưa về giữa cho dấu khác
            if reference != mark:
                x += {ACUTE: -35, GRAVE: 35, HAT: 0}[reference]
            return x, accent.bounds[1]
    ink = glyphs["ı" if base == "i" else base][0]
    return center(ink), ink.bounds[3] + (50 if capital else 65)


def add_horn(ink, base):
    """Móc của ơ, ư: một nét hất nhỏ mọc ra từ vai phải của chữ."""
    x0, y0, x1, y1 = ink.bounds
    height = y1 - y0
    # tìm mép phải của nét chữ ở vùng vai
    shoulder = y1 - height * (0.11 if base.lower() == "o" else 0.05)
    band = pathops.Path()
    pen = band.getPen()
    pen.moveTo((x0, shoulder - 12))
    pen.lineTo((x1 + 10, shoulder - 12))
    pen.lineTo((x1 + 10, shoulder + 12))
    pen.lineTo((x0, shoulder + 12))
    pen.closePath()
    right = pathops.op(ink, band, pathops.PathOp.INTERSECTION).bounds[2]
    x, y = right - STROKE / 2, shoulder
    k = 1.15 if base.isupper() else 1.0
    horn = pen_stroke(
        (x, y),
        ((x + 50 * k, y + 4 * k), (x + 104 * k, y + 62 * k), (x + 80 * k, y + 160 * k)),
        width=STROKE * 0.92,
    )
    return union(ink, horn)


def compose(char):
    parts = unicodedata.normalize("NFD", char)
    base, marks = parts[0], list(parts[1:])
    capital = base.isupper()
    shapes = UPPER if capital else LOWER
    shape = next((m for m in marks if m in (HAT, BREVE)), None)
    tone = next((m for m in marks if m in (GRAVE, ACUTE, TILDE, HOOK)), None)
    body = "ı" if base == "i" and (shape or tone) else base
    width = glyphs[body][1]
    added = []

    def add(ink, mark):
        added.append((mark, ink))
        return union(ink, mark)

    if shape:
        ready = designed(base, shape)
        if ready:  # dùng nguyên â ê ô ă của tác giả
            ink, width = glyphs[ready]
            shape_path = accent_of(ready)
        else:
            ink = glyphs[body][0]
            x, y = anchor(base, shape)
            shape_path = push(placed(shapes[shape], x, y), ink, 0, 6)
            ink = add(ink, shape_path)
    else:
        ink = glyphs[body][0]

    if HORN in marks:
        ink = add_horn(ink, base)
        width += 40

    if tone and shape:
        sx0, sy0, sx1, sy1 = shape_path.bounds
        if tone == TILDE or shape == BREVE:
            # xếp chồng lên trên, thấp và gọn
            small = sized(shapes[tone], 0.7 if capital else 0.76)
            mark = push(placed(small, center(shape_path) + 8, sy1 - 5), ink, 0, 6)
        else:
            # kiểu viết tay: sắc, huyền, hỏi tựa bên phải mũ
            scale = 0.84 if tone == HOOK else 0.7
            small = sized(shapes[tone], scale * (0.92 if capital else 1))
            mark = placed(small, sx1 - 32, sy0 + (sy1 - sy0) * 0.42)
            mark = push(mark, ink, 4, 4, gap=14)
        ink = add(ink, mark)
    elif tone:
        ready = designed(base, tone)
        if ready:
            if HORN in marks:  # né cái móc
                ink = add(ink, push(accent_of(ready), ink, -4, 4))
            else:
                ink = glyphs[ready][0]
        else:
            x, y = anchor(base, tone)
            mark = push(placed(shapes[tone], x, y), ink, 0, 6)
            ink = add(ink, mark)

    if DOT in marks:
        dot = moved(glyphs["."][0], 0.74, 0.74)
        x = center(glyphs[body][0])
        if base.lower() == "y":
            x += 95  # né đuôi chữ y
        bottom = min(glyphs[body][0].bounds[1], 0)
        height = dot.bounds[3] - dot.bounds[1]
        dot = placed(dot, x, bottom - GAP - 30 - height)
        if base.lower() == "y":
            dot = placed(dot, x, -height - 40)
            dot = push(dot, ink, 6, 0)
        else:
            dot = push(dot, ink, 0, -6)
        ink = add(ink, dot)

    return ink, width, added


wanted = [chr(c) for c in range(0x1EA0, 0x1EFA)] + list("ĂăĐđĨĩŨũƠơƯư")
main = TTFont(MAIN)
main.ensureDecompiled()
cmap = main.getBestCmap()
new = {}  # ký tự -> (đường nét, độ rộng, chữ gốc để kern)
overlapping = []
for char in wanted:
    if ord(char) in cmap:
        continue
    base = {"Đ": "D", "đ": "d"}.get(char, unicodedata.normalize("NFD", char)[0])
    if char in glyphs:  # có sẵn ở file con khác: chép sang để cùng kerning
        new[char] = (*glyphs[char], base)
        continue
    ink, width, added = compose(char)
    if any(collides(mark, rest, 10) for mark, rest in added):
        overlapping.append(char)
    new[char] = (ink, width, base)
if overlapping:
    sys.exit(f"Còn chồng lấn: {' '.join(overlapping)}")

# ---- thêm glyph vào font gốc ----
order = list(main.getGlyphOrder())
names = {char: f"vn{ord(char):04X}" for char in new}
order += list(names.values())
main.setGlyphOrder(order)
main["glyf"].glyphOrder = order
for char, (ink, width, _) in new.items():
    pen = TTGlyphPen(None)
    ink.draw(Cu2QuPen(pen, 1.0, reverse_direction=False))
    glyph = pen.glyph()
    glyph.recalcBounds(main["glyf"])
    main["glyf"].glyphs[names[char]] = glyph
    main["hmtx"][names[char]] = (round(width), getattr(glyph, "xMin", 0))
    for table in main["cmap"].tables:
        if table.isUnicode():
            table.cmap[ord(char)] = names[char]

# ---- kerning: chữ mới kern như chữ gốc ----
twins = {}  # tên glyph gốc -> các glyph mới
for char, (_, _, base) in new.items():
    if ord(base) in cmap:
        twins.setdefault(cmap[ord(base)], []).append((names[char], unicodedata.normalize("NFD", char)))
index = {name: i for i, name in enumerate(order)}


def extend_pairs(table):
    covered = list(table.Coverage.glyphs)
    if table.Format == 1:
        for pair_set in table.PairSet:
            records = list(pair_set.PairValueRecord)
            for record in list(records):
                for twin, _ in twins.get(record.SecondGlyph, []):
                    clone = copy.deepcopy(record)
                    clone.SecondGlyph = twin
                    records.append(clone)
            pair_set.PairValueRecord = sorted(records, key=lambda r: index[r.SecondGlyph])
            pair_set.PairValueCount = len(records)
        for original, pair_set in list(zip(covered, table.PairSet)):
            for twin, parts in twins.get(original, []):
                if HORN not in parts:  # móc chiếm chỗ bên phải, không kéo sát
                    table.Coverage.glyphs.append(twin)
                    table.PairSet.append(copy.deepcopy(pair_set))
        pairs = sorted(zip(table.Coverage.glyphs, table.PairSet), key=lambda p: index[p[0]])
        table.Coverage.glyphs = [glyph for glyph, _ in pairs]
        table.PairSet = [pair_set for _, pair_set in pairs]
        table.PairSetCount = len(table.PairSet)
    else:
        first, second = table.ClassDef1.classDefs, table.ClassDef2.classDefs
        for original, items in twins.items():
            for twin, parts in items:
                if original in second:
                    second[twin] = second[original]
                if original in covered and HORN not in parts:
                    table.Coverage.glyphs.append(twin)
                    if original in first:
                        first[twin] = first[original]
        table.Coverage.glyphs.sort(key=index.__getitem__)


gpos = main["GPOS"].table
kern_lookups = {i for f in gpos.FeatureList.FeatureRecord if f.FeatureTag == "kern" for i in f.Feature.LookupListIndex}
for i in kern_lookups:
    lookup = gpos.LookupList.Lookup[i]
    for subtable in lookup.SubTable:
        if lookup.LookupType == 9:
            subtable = subtable.ExtSubTable
        if subtable.LookupType == 2:
            extend_pairs(subtable)

main.flavor = "woff2"
main.save(OUT)
print(f"thêm {len(new)} chữ, không chồng lấn → {OUT}")
