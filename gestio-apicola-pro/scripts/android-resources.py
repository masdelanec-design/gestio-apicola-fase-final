"""Icones i pantalla d'inici de l'app Android (Fase 10), dibuixades amb la mateixa geometria que
public/favicon.svg: hexàgon de mel amb una cel·la interior, sobre el color propòlis.

Ús (cal Pillow: pip install pillow), des de la carpeta del projecte:
    python3 scripts/android-resources.py
Sobreescriu els PNG de android/app/src/main/res (icones normals, rodones, adaptatives i splash).
"""
import glob
import math
import os

from PIL import Image, ImageDraw

PROPOLIS = (0x2B, 0x21, 0x18, 255)
HONEY = (0xF2, 0xA9, 0x00, 255)
SUPERSAMPLE = 4
RES = os.path.join(os.path.dirname(__file__), '..', 'android', 'app', 'src', 'main', 'res')


def hexagon(radius, cx=50.0, cy=50.0):
    """Hexàgon amb un vèrtex a dalt (com al favicon), en unitats del viewBox 0-100."""
    return [(cx + radius * math.sin(math.radians(a)), cy - radius * math.cos(math.radians(a))) for a in range(0, 360, 60)]


def draw_mark(draw, unit, offset):
    to_px = lambda pts: [(offset + x * unit, offset + y * unit) for x, y in pts]
    half = 1.5 / math.cos(math.radians(30))  # traç de 3 unitats al voltant de la cel·la de radi 15
    draw.polygon(to_px(hexagon(30)), fill=HONEY)
    draw.polygon(to_px(hexagon(15 + half)), fill=PROPOLIS)
    draw.polygon(to_px(hexagon(15 - half)), fill=HONEY)


def render(size, transparent=False, round_mask=False, mark_scale=1.0):
    big = size * SUPERSAMPLE
    image = Image.new('RGBA', (big, big), (0, 0, 0, 0) if transparent else PROPOLIS)
    unit = big / 100 * mark_scale
    draw_mark(ImageDraw.Draw(image), unit, (big - 100 * unit) / 2)
    if round_mask:
        mask = Image.new('L', (big, big), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, big - 1, big - 1), fill=255)
        image.putalpha(mask)
    return image.resize((size, size), Image.LANCZOS)


LEGACY = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

for density, px in LEGACY.items():
    folder = os.path.join(RES, f'mipmap-{density}')
    render(px).save(os.path.join(folder, 'ic_launcher.png'))
    render(px, round_mask=True).save(os.path.join(folder, 'ic_launcher_round.png'))
    # Icona adaptativa: llenç de 108 dp; el dibuix ocupa el 90 % i queda dins la zona segura (cercle de 66 dp).
    render(round(px * 108 / 48), transparent=True, mark_scale=0.9).save(os.path.join(folder, 'ic_launcher_foreground.png'))

for path in glob.glob(os.path.join(RES, 'drawable*', 'splash.png')):
    width, height = Image.open(path).size
    splash = Image.new('RGBA', (width, height), PROPOLIS)
    side = round(min(width, height) * 0.5)
    splash.alpha_composite(render(side, transparent=True), ((width - side) // 2, (height - side) // 2))
    splash.convert('RGB').save(path)
