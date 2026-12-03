import sys
from PIL import Image

# 用法: _crop.py <src> <l> <t> <r> <b> <out>
src, l, t, r, b, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
im = Image.open(src)
w, h = im.size
l, t = max(0, l), max(0, t)
r, b = min(w, r), min(h, b)
c = im.crop((l, t, r, b))
# 太大的图先缩一半，读图时不会被降采样得看不清
if c.width > 1600:
    c = c.resize((c.width // 2, c.height // 2), Image.LANCZOS)
c.save(out)
print(f"ok {c.width}x{c.height} -> {out}")
