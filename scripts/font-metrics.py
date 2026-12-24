"""Writes src/sheet/metrics.json: glyph sizes in staff spaces, and text sizes in em. Run: uv run --with fonttools scripts/font-metrics.py"""
import json
from pathlib import Path
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "node_modules/@vexflow-fonts"

GLYPHS = {
    "gClef": 0xE050, "noteheadBlack": 0xE0A4, "noteheadHalf": 0xE0A3, "noteheadWhole": 0xE0A2, "slash": 0xE101,
    "flag8thUp": 0xE240, "flag8thDown": 0xE241, "flag16thUp": 0xE242, "flag16thDown": 0xE243, "flag32ndUp": 0xE244, "flag32ndDown": 0xE245,
    "doubleFlat": 0xE264, "flat": 0xE260, "natural": 0xE261, "sharp": 0xE262, "doubleSharp": 0xE263, "parenLeft": 0xE26A, "parenRight": 0xE26B,
    "restWhole": 0xE4E3, "restHalf": 0xE4E4, "restQuarter": 0xE4E5, "rest8th": 0xE4E6, "rest16th": 0xE4E7, "rest32nd": 0xE4E8,
    "dot": 0xE1E7, "segno": 0xE047, "coda": 0xE048, "repeatBar": 0xE500, "tuplet3": 0xE883, "tuplet5": 0xE885,
    "fermata": 0xE4C0, "staccato": 0xE4A2, "accent": 0xE4A0, "marcato": 0xE4AC, "tenuto": 0xE4A4,
    **{f"time{digit}": 0xE080 + digit for digit in range(10)},
}
TEXT = "\u2018\u2019\u201c\u201d\u2014\u2026;\u00e9ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,-+/()'&!?:%\u266d\u266f\u00b0\u00f8\u0394\u2192"


def measure(font, code):
    glyphs, name = font.getGlyphSet(), font.getBestCmap().get(code)
    if name is None:
        return None
    pen = BoundsPen(glyphs)
    glyphs[name].draw(pen)
    return font["hmtx"][name][0], pen.bounds or (0, 0, 0, 0)


def scaled(font, code, unit):
    found = measure(font, code)
    if found is None:
        return None
    advance, (left, bottom, right, top) = found
    return [round(value / unit, 3) for value in (advance, left, -top, right, -bottom)]


music = TTFont(FONTS / "petaluma/petaluma.otf")
script = TTFont(FONTS / "petalumascript/petalumascript.otf")
anchors = json.loads((FONTS / "petaluma/metadata.json").read_text())["glyphsWithAnchors"]

glyphs = {name: {"code": code, "box": scaled(music, code, music["head"].unitsPerEm / 4)} for name, code in GLYPHS.items()}
for name in ("noteheadBlack", "noteheadHalf"):
    glyphs[name]["stemUp"] = [anchors[name]["stemUpSE"][0], -anchors[name]["stemUpSE"][1]]
    glyphs[name]["stemDown"] = [anchors[name]["stemDownNW"][0], -anchors[name]["stemDownNW"][1]]
text = {character: scaled(script, ord(character), script["head"].unitsPerEm) for character in TEXT}
print("missing glyphs:", [name for name, glyph in glyphs.items() if glyph["box"] is None], "missing characters:", [c for c, box in text.items() if box is None])

out = ROOT / "src/sheet/metrics.json"
out.parent.mkdir(exist_ok=True)
out.write_text(json.dumps({"glyphs": glyphs, "text": {c: box for c, box in text.items() if box}}, ensure_ascii=False, separators=(",", ":")) + "\n")
