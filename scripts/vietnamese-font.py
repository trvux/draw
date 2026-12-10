"""Ghép các chữ tiếng Việt mà Excalifont thiếu, từ chính nét của Excalifont.

Chạy: uv run --with fonttools --with brotli --with skia-pathops scripts/vietnamese-font.py
Ra: public/vi/excalifont-vi.woff2 và src/vietnamese-font.css

Mỗi dấu được đẩy ra cho tới khi cách phần còn lại của chữ ít nhất GAP đơn vị,
và script báo lỗi nếu còn dấu nào chồng lấn.
"""

import glob
import sys
import unicodedata

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

STROKE = 72  # độ dày nét của Excalifont (đơn vị font, 1000 = 1em)
GAP = 28  # khoảng hở tối thiểu giữa dấu và chữ, giữa dấu và dấu

SOURCES = glob.glob("node_modules/@excalidraw/excalidraw/dist/prod/fonts/Excalifont/*.woff2")
glyphs = {}  # codepoint -> (đường nét, độ rộng)
for source in SOURCES:
    font = TTFont(source)
    glyph_set = font.getGlyphSet()
    for codepoint, name in font.getBestCmap().items():
        path = pathops.Path()
        glyph_set[name].draw(path.getPen(glyphSet=glyph_set))
        glyphs[codepoint] = (path, glyph_set[name].width)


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


def pen_stroke(start, *curves):
    """Một nét bút tròn đầu, dày như nét chữ."""
    path = pathops.Path()
    pen = path.getPen()
    pen.moveTo(start)
    for curve in curves:
        pen.curveTo(*curve)
    pen.endPath()
    path.stroke(STROKE, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    path.convertConicsToQuads()
    return path


def collides(mark, ink):
    near = union(mark, stroked(mark, GAP * 2))
    return abs(pathops.op(near, ink, pathops.PathOp.INTERSECTION).area) > 1


# Dấu hỏi và móc không có sẵn nên vẽ bằng đúng độ dày nét chữ.
HOOK = pen_stroke(
    (-58, 150),
    ((-36, 212), (70, 214), (66, 144)),
    ((63, 96), (2, 92), (5, 20)),
)
MARKS = {
    "̀": glyphs[0x300][0],
    "́": glyphs[0x301][0],
    "̂": glyphs[0x302][0],
    "̃": glyphs[0x303][0],
    "̆": glyphs[0x306][0],
    "̉": HOOK,
}
SHAPES = {"̂", "̆"}  # mũ, trăng: nằm sát chữ; thanh điệu nằm trên hoặc cạnh


def sized(mark, scale):
    """Thu nhỏ dấu nhưng giữ độ dày nét."""
    small = moved(MARKS[mark], scale, scale)
    return union(small, stroked(small, STROKE * (1 - scale))) if scale < 1 else small


def placed(path, x, y):
    """Đặt đáy-giữa của đường nét vào (x, y)."""
    x0, y0, x1, _ = path.bounds
    return moved(path, dx=x - (x0 + x1) / 2, dy=y - y0)


def push(mark, ink, dx, dy):
    """Dịch dấu theo hướng (dx, dy) cho tới khi hết chồng lấn."""
    for _ in range(80):
        if not collides(mark, ink):
            return mark
        mark = moved(mark, dx=dx, dy=dy)
    raise ValueError("không tách được dấu")


def compose(char):
    parts = unicodedata.normalize("NFD", char)
    base, marks = parts[0], list(parts[1:])
    horn = "̛" in marks
    dot_below = "̣" in marks
    above = sorted((m for m in marks if m not in ("̛", "̣")), key=lambda m: m not in SHAPES)
    capital = base.isupper()
    if base == "i" and above:
        base = "ı"  # i không chấm
    ink, width = glyphs[ord(base)]
    x0, y0, x1, y1 = ink.bounds
    center = (x0 + x1) / 2
    added = []  # (dấu, phần chữ đã có trước khi thêm dấu) để kiểm tra lại

    if horn:
        # Móc cố ý dính vào vai chữ, nên không đẩy ra.
        hx = x1 - 30
        hy = y1 - 55
        ink = union(ink, pen_stroke((hx, hy), ((hx + 90, hy + 8), (hx + 122, hy + 95), (hx + 72, hy + 175))))
        width += 85

    shape = None
    for mark in above:
        stacked = len(above) > 1
        scale = 0.72 if capital else 0.86 if stacked else 1.0 if mark == "\u0309" else 0.95
        if mark in SHAPES:
            scale = 0.7 if capital else 0.82 if stacked else 0.95
        glyph = sized(mark, scale)
        if shape is not None and mark != "̃":
            # thanh điệu đi cùng mũ/trăng: nhỏ hơn, tựa bên phải
            glyph = sized(mark, 0.62 if capital else 0.8 if mark == "\u0309" else 0.7)
            sx0, sy0, sx1, sy1 = shape.bounds
            glyph = placed(glyph, sx1 - 25, sy0 + (sy1 - sy0) * 0.45)
            glyph = push(glyph, ink, 8, 6)
        else:
            top = ink.bounds[3] if shape is None else shape.bounds[3]
            if horn and shape is None:
                top = y1
            glyph = push(placed(glyph, center, top + GAP - 20), ink, 0, 6)
        added.append((glyph, ink))
        ink = union(ink, glyph)
        if mark in SHAPES:
            shape = glyph

    if dot_below:
        dot = moved(glyphs[ord(".")][0], 0.78, 0.78)
        dx0, dy0, dx1, dy1 = dot.bounds
        dot = placed(dot, center, min(y0, 0) - GAP - (dy1 - dy0))
        dot = push(dot, ink, 0, -6)
        added.append((dot, ink))
        ink = union(ink, dot)

    return ink, round(max(width, ink.bounds[2] - 30)), added


wanted = [chr(c) for c in range(0x1EA0, 0x1EFA)] + list("ơƠưƯ")
missing = sorted({c for c in wanted if ord(c) not in glyphs})
built = {c: compose(c) for c in missing}

overlapping = [c for c, (_, _, added) in built.items() if any(collides(m, rest) for m, rest in added)]
if overlapping:
    sys.exit(f"Còn chồng lấn: {' '.join(overlapping)}")


def tt_glyph(path):
    pen = TTGlyphPen(None)
    path.draw(Cu2QuPen(pen, 1.0))
    return pen.glyph()


names = {c: f"uni{ord(c):04X}" for c in missing}
order = [".notdef", *names.values()]
table = {".notdef": TTGlyphPen(None).glyph(), **{names[c]: tt_glyph(built[c][0]) for c in missing}}
builder = FontBuilder(1000, isTTF=True)
builder.setupGlyphOrder(order)
builder.setupCharacterMap({ord(c): n for c, n in names.items()})
builder.setupGlyf(table)
widths = {".notdef": 500, **{names[c]: built[c][1] for c in missing}}
builder.setupHorizontalMetrics(
    {n: (widths[n], getattr(builder.font["glyf"][n], "xMin", 0)) for n in order}
)
main = TTFont(max(SOURCES, key=lambda p: len(TTFont(p).getBestCmap())))
hhea = main["hhea"]
builder.setupHorizontalHeader(ascent=hhea.ascent, descent=hhea.descent)
builder.setupNameTable({"familyName": "Draw Vietnamese", "styleName": "Regular"})
builder.setupOS2(sTypoAscender=hhea.ascent, sTypoDescender=hhea.descent, usWinAscent=1200, usWinDescent=400)
builder.setupPost()
builder.font.flavor = "woff2"
builder.save("public/vi/excalifont-vi.woff2")

ranges = ", ".join(f"U+{ord(c):04X}" for c in missing)
with open("src/vietnamese-font.css", "w") as css:
    css.write(
        "/* Sinh bởi scripts/vietnamese-font.py: bù chữ Việt cho Excalifont. */\n"
        '@font-face {\n  font-family: "Excalifont";\n'
        '  src: url("/vi/excalifont-vi.woff2") format("woff2");\n'
        f"  unicode-range: {ranges};\n}}\n"
    )
print(f"{len(built)} chữ, không chồng lấn")

# Ảnh xem thử: python3 scripts/vietnamese-font.py preview.png
if len(sys.argv) > 1:
    from fontTools.pens.basePen import BasePen
    from PIL import Image, ImageChops, ImageDraw

    class Polygons(BasePen):
        def __init__(self):
            super().__init__(None)
            self.polygons, self.points = [], []

        def _moveTo(self, p):
            self.points = [p]

        def _lineTo(self, p):
            self.points.append(p)

        def _curveToOne(self, a, b, c):
            p = self.points[-1]
            for i in range(1, 13):
                t = i / 12
                self.points.append(
                    tuple((1 - t) ** 3 * p[k] + 3 * (1 - t) ** 2 * t * a[k] + 3 * (1 - t) * t * t * b[k] + t**3 * c[k] for k in (0, 1))
                )

        def _closePath(self):
            if len(self.points) > 2:
                self.polygons.append(self.points)
            self.points = []

        _endPath = _closePath

    lines = [
        "Tiếng Việt: kiến trúc hệ thống",
        "đường ống dữ liệu, bộ nhớ đệm",
        "Người dùng gửi yêu cầu, trả lỗi",
        "ĐĂNG NHẬP ỨNG DỤNG, HỒ SƠ CŨ",
        *["".join(missing[i : i + 23]) for i in range(0, len(missing), 23)],
    ]
    scale, line_height = 0.075, 105
    image = Image.new("L", (1400, line_height * len(lines) + 40), 255)
    for row, line in enumerate(lines):
        x, baseline = 20, 85 + row * line_height
        for char in unicodedata.normalize("NFC", line):
            if char == " ":
                x += 25
                continue
            path, width = built[char][:2] if char in built else glyphs[ord(char)]
            pen = Polygons()
            path.draw(pen)
            mask = Image.new("1", image.size, 0)
            for polygon in pen.polygons:
                one = Image.new("1", image.size, 0)
                ImageDraw.Draw(one).polygon([(x + px * scale, baseline - py * scale) for px, py in polygon], fill=1)
                mask = ImageChops.logical_xor(mask, one)
            image.paste(30, mask=mask)
            x += width * scale + (6 if row >= 4 else 0)
    image.save(sys.argv[1])
