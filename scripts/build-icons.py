"""بيبني أيقونات الموقع وتطبيق المعلم من icons/logo-source.jpg.

بيشيل الخلفية البيضا بتاعت اللوجو (تعبية من الأطراف، فالأبيض اللي جوه الورقة
والتفاصيل بيفضل زي ما هو)، وبعدين يحطّه على خلفية لون واحد من غير أي شد.
"""

import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

root = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
src_path = root / "icons" / "logo-source.jpg"

GREEN = (4, 120, 87)     # أخضر الموقع
WHITE = (255, 255, 255)


def cut_background(path):
    src = Image.open(path).convert("RGB")
    a = np.asarray(src).astype(np.int16)
    h, w, _ = a.shape
    near_white = (a[:, :, 0] > 232) & (a[:, :, 1] > 232) & (a[:, :, 2] > 232)

    seen = np.zeros((h, w), dtype=bool)
    queue = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near_white[y, x] and not seen[y, x]:
                seen[y, x] = True
                queue.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near_white[y, x] and not seen[y, x]:
                seen[y, x] = True
                queue.append((y, x))
    while queue:
        y, x = queue.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near_white[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                queue.append((ny, nx))

    alpha = np.where(seen, 0, 255).astype(np.uint8)
    rgba = np.dstack([np.asarray(src).astype(np.uint8), alpha])
    logo = Image.fromarray(rgba, "RGBA")
    return logo.crop(logo.getbbox())


def tile(logo, background, width_fraction, size, out_path):
    canvas = Image.new("RGB", (size, size), background)
    target_w = max(1, int(round(size * width_fraction)))
    height = max(1, int(round(logo.height * target_w / logo.width)))
    resized = logo.resize((target_w, height), Image.LANCZOS)
    canvas.paste(resized, ((size - target_w) // 2, (size - height) // 2), resized)
    canvas.save(out_path, optimize=True)
    print("  " + str(out_path.relative_to(root)) + " " + str(canvas.size))


logo = cut_background(src_path)
print("اللوجو بعد القص: %dx%d" % logo.size)

site = root / "icons"
teacher = root / "teacher" / "icons"

print("أيقونات الموقع (خلفية بيضا):")
tile(logo, WHITE, 0.94, 512, site / "icon-512.png")
tile(logo, WHITE, 0.94, 192, site / "icon-192.png")
tile(logo, WHITE, 0.76, 512, site / "maskable-512.png")
tile(logo, WHITE, 0.94, 180, site / "apple-touch-icon-180.png")
tile(logo, WHITE, 1.0, 48, site / "favicon-48.png")
tile(logo, WHITE, 1.0, 32, site / "favicon-32.png")

print("أيقونات تطبيق المعلم (خلفية خضرا):")
tile(logo, GREEN, 0.94, 512, teacher / "icon-512.png")
tile(logo, GREEN, 0.94, 192, teacher / "icon-192.png")
tile(logo, GREEN, 0.76, 512, teacher / "maskable-512.png")
tile(logo, GREEN, 0.94, 180, teacher / "apple-touch-icon-180.png")
