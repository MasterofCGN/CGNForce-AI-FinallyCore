from pathlib import Path
import math
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SIZE = 512
image = Image.new("RGB", (SIZE, SIZE), (3, 5, 18))
pixels = image.load()
for y in range(SIZE):
    for x in range(SIZE):
        radius = math.sqrt(((x - 256) / 368) ** 2 + ((y - 256) / 368) ** 2)
        glow = max(0.0, 1.0 - radius)
        pixels[x, y] = (int(3 + 5 * glow), int(5 + 13 * glow), int(18 + 42 * glow))
draw = ImageDraw.Draw(image, "RGBA")
for x, y, radius in [(70, 88, 2), (410, 94, 3), (118, 350, 2), (420, 390, 2), (360, 54, 2), (48, 270, 2), (460, 250, 2)]:
    draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill=(115, 190, 255, 220))
planet = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
ImageDraw.Draw(planet).ellipse((62, 168, 450, 500), fill=(8, 35, 91, 210), outline=(40, 153, 255, 190), width=6)
image = Image.alpha_composite(image.convert("RGBA"), planet.filter(ImageFilter.GaussianBlur(18)))
draw = ImageDraw.Draw(image, "RGBA")
draw.ellipse((62, 168, 450, 500), fill=(6, 20, 58, 150), outline=(35, 143, 255, 150), width=3)
cat = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
cat_draw = ImageDraw.Draw(cat)
cat_draw.ellipse((145, 190, 365, 440), fill=(2, 5, 17, 255), outline=(22, 75, 137, 255), width=5)
cat_draw.polygon([(172,234),(176,86),(270,168),(338,86),(348,238)], fill=(2,5,17,255), outline=(34,110,185,255))
cat_draw.ellipse((173,145,352,316), fill=(2,5,17,255), outline=(30,101,167,255), width=4)
cat_draw.arc((70,350,285,510), start=5, end=285, fill=(3,7,20,255), width=38)
cat_draw.arc((70,350,285,510), start=5, end=285, fill=(21,81,148,255), width=4)
image = Image.alpha_composite(image, cat.filter(ImageFilter.GaussianBlur(1)))
draw = ImageDraw.Draw(image, "RGBA")
for width, alpha in [(12,45),(7,120),(3,255)]:
    draw.line((291,220,323,220), fill=(40,235,255,alpha), width=width)
ring = Image.new("RGBA", (SIZE,SIZE), (0,0,0,0))
ImageDraw.Draw(ring).ellipse((15,205,495,390), outline=(25,190,255,110), width=24)
image = Image.alpha_composite(image, ring.filter(ImageFilter.GaussianBlur(18)))
draw = ImageDraw.Draw(image, "RGBA")
for index in range(361):
    angle = math.radians(index)
    x, y = 255 + 240*math.cos(angle), 297 + 92*math.sin(angle)
    ratio = index / 360
    color = (int(255*(1-ratio)+45*ratio), int(48*(1-ratio)+225*ratio), int(210*(1-ratio)+255*ratio), 255)
    draw.ellipse((x-2.5,y-2.5,x+2.5,y+2.5), fill=color)
for x, y, color in [(80,338,(255,45,210)),(430,267,(35,235,255))]:
    for radius, alpha in [(16,35),(9,90),(4,255)]:
        draw.ellipse((x-radius,y-radius,x+radius,y+radius), fill=(*color,alpha))
asset = image.convert("RGB").resize((256,256), Image.Resampling.LANCZOS).quantize(colors=48, method=Image.Quantize.FASTOCTREE).convert("RGBA")
for destination in [ROOT / "desktop-app/assets/cgnforce-icon-256.png", ROOT / "apps/control-panel/public/cgnforce-icon-256.png"]:
    destination.parent.mkdir(parents=True, exist_ok=True)
    asset.save(destination, optimize=True)
    print(f"Generated {destination}")
