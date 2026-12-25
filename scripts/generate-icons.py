#!/usr/bin/env python3
"""Gera os ícones do PWA: microfone âmbar + linhas de roteiro sobre fundo escuro.
Uso: python3 scripts/generate-icons.py  (requer Pillow)"""
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "icons")
BG = (11, 14, 19, 255)        # #0b0e13
PANEL = (19, 25, 34, 255)     # #131922
AMBER = (245, 184, 61, 255)   # #f5b83d
INK = (36, 26, 2, 255)
LINE = (167, 178, 196, 255)
SS = 4  # supersampling

def draw(size, maskable=False):
    s = size * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, s, s], fill=BG)
        scale, cx, cy = 0.72, s/2, s/2
    else:
        d.rounded_rectangle([0, 0, s-1, s-1], radius=s*0.20, fill=BG)
        d.rounded_rectangle([s*0.045, s*0.045, s*0.955, s*0.955], radius=s*0.165, outline=(42,53,71,255), width=int(s*0.012))
        scale, cx, cy = 0.92, s/2, s/2
    u = s * scale  # unidade do desenho centrado
    def X(v): return cx + (v-0.5)*u
    def Y(v): return cy + (v-0.5)*u
    # linhas do roteiro atrás (topo)
    for i, w in enumerate([0.62, 0.46]):
        y = 0.155 + i*0.105
        d.rounded_rectangle([X(0.5-w/2), Y(y), X(0.5+w/2), Y(y+0.045)], radius=u*0.022, fill=LINE)
    # cápsula do microfone
    d.rounded_rectangle([X(0.405), Y(0.30), X(0.595), Y(0.62)], radius=u*0.095, fill=AMBER)
    # detalhe interno da cápsula
    for i in range(3):
        y = 0.385 + i*0.075
        d.rounded_rectangle([X(0.452), Y(y), X(0.548), Y(y+0.032)], radius=u*0.016, fill=INK)
    # arco do suporte
    d.arc([X(0.30), Y(0.40), X(0.70), Y(0.78)], start=15, end=165, fill=AMBER, width=int(u*0.045))
    # haste e base
    d.rounded_rectangle([X(0.477), Y(0.745), X(0.523), Y(0.855)], radius=u*0.02, fill=AMBER)
    d.rounded_rectangle([X(0.36), Y(0.845), X(0.64), Y(0.89)], radius=u*0.022, fill=AMBER)
    return img.resize((size, size), Image.LANCZOS)

os.makedirs(OUT, exist_ok=True)
for name, size, maskable in [("icon-192.png",192,False),("icon-512.png",512,False),
                             ("icon-maskable-512.png",512,True),("icon-180.png",180,False)]:
    draw(size, maskable).save(os.path.join(OUT, name), optimize=True)
    print(name, size)
