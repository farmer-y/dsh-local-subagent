"""Rasterize the dsh-local-subagent robot mark as a 180x180 marketplace icon.
Run: python assets/make_icon.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

S = 720  # 4x supersample
out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(out)

# rounded square gradient tile
for y in range(S):
    t = y / (S - 1)
    r = int(0x2E + (0x12 - 0x2E) * t)
    g = int(0x6A + (0x36 - 0x6A) * t)
    b = int(0xB0 + (0x5F - 0xB0) * t)
    d.line([(0, y), (S, y)], fill=(r, g, b, 255))
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=150, fill=255)
out.putalpha(mask)

# soft top highlight
hi = Image.new("RGBA", (S, S), (0, 0, 0, 0))
hd = ImageDraw.Draw(hi)
hd.ellipse([-140, -380, S + 140, 360], fill=(255, 255, 255, 20))
out = Image.alpha_composite(out, hi)
d = ImageDraw.Draw(out)

# antenna
d.rounded_rectangle([350, 78, 380, 190], radius=15, fill=(0xFF, 0xC2, 0x73, 255))
d.ellipse([326, 54, 404, 132], fill=(0xFF, 0xC2, 0x73, 255))
d.ellipse([346, 74, 384, 112], fill=(0xFF, 0xE2, 0xB8, 255))

# robot head
d.rounded_rectangle([120, 180, 600, 560], radius=110, fill=(0xFF, 0xFF, 0xFF, 255))

# face screen
d.rounded_rectangle([176, 250, 544, 442], radius=62, fill=(0x17, 0x3C, 0x6B, 255))
# eyes
d.ellipse([248, 308, 328, 388], fill=(0xFF, 0xC2, 0x73, 255))
d.ellipse([392, 308, 472, 388], fill=(0xFF, 0xC2, 0x73, 255))
# mouth
d.rounded_rectangle([292, 464, 428, 500], radius=18, fill=(0xFF, 0xC2, 0x73, 255))
# cheeks / side ears
d.rounded_rectangle([70, 300, 124, 452], radius=27, fill=(0x9F, 0xD0, 0xFF, 255))
d.rounded_rectangle([596, 300, 650, 452], radius=27, fill=(0x9F, 0xD0, 0xFF, 255))

out = out.resize((180, 180), Image.LANCZOS)
dest = Path(__file__).with_name("icon-180.png")
out.save(dest)
print("saved", dest)
