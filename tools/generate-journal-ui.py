#!/usr/bin/env python3
"""Genera la pantalla del diario: ui/server_form.json y las texturas del libro.

El script del BP (scripts/journal.js) abre un formulario normal con el titulo
UDAW_JOURNAL y mete cada dato en un boton. Aqui se dice en que sitio de la pagina
se dibuja cada boton. Los demas formularios se siguen viendo como siempre.

Los dibujos de textures/ui/journal/*.png no los toca este script.

Uso: python3 tools/generate-journal-ui.py
"""
import json, os
from PIL import Image

RP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(RP, "textures/ui/journal/")
FLAG = "UDAW_JOURNAL"
W, H, BOOK = 320, 200, 296
ROWS_LEFT, ROWS_RIGHT, ROW = 8, 9, 16
# Mismo orden que SLOT en scripts/journal.js
TABS, PREV, NEXT, TITLE, SUBTITLE, PICTURE, CAPTION, BODY, NOTE, PAGE_L, PAGE_R, FIRST_ROW = 0, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16
INK, RED, SOFT = [0.23, 0.15, 0.09], [0.49, 0.18, 0.13], [0.54, 0.41, 0.27]

COL = "form_buttons"
text_bind = {"binding_name": "#form_button_text", "binding_type": "collection", "binding_collection_name": COL}
has_text = {"binding_type": "view", "source_property_name": "(not (#form_button_text = ''))", "target_property_name": "#visible"}
details = {"binding_type": "collection_details", "binding_collection_name": COL}
picture_binds = [
    {"binding_name": "#form_button_texture", "binding_name_override": "#texture", "binding_type": "collection", "binding_collection_name": COL},
    {"binding_name": "#form_button_texture_file_system", "binding_name_override": "#texture_file_system", "binding_type": "collection", "binding_collection_name": COL},
    {"binding_type": "view", "source_property_name": "(not ((#texture = '') or (#texture = 'loading')))", "target_property_name": "#visible"},
]
TL = {"anchor_from": "top_left", "anchor_to": "top_left"}


def slot(index, element, x, y, w, h, **extra):
    """Un hueco de la pagina, atado al boton numero `index` del formulario."""
    return {f"slot_{index}": {
        "type": "stack_panel", "orientation": "vertical", **TL, "size": [w, h], "offset": [x, y], "layer": 4,
        "collection_name": COL,
        "controls": [{f"content@server_form.{element}": {"collection_index": index, **extra}}],
    }}


def button_slot(index, element, x, y, w, h, **extra):
    """Como slot, con el boton dentro de un panel: asi monta el juego los suyos."""
    out = slot(index, "udaw_button_holder", x, y, w, h)
    out[f"slot_{index}"]["controls"][0]["content@server_form.udaw_button_holder"]["controls"] = [{f"button@server_form.{element}": extra}]
    return out


def label(color, align="left", **extra):
    return {"type": "label", "text": "#form_button_text", "color": color, "shadow": False, "text_alignment": align,
            "size": ["100%", "default"], "layer": 1, "bindings": [text_bind], **extra}


def image(texture, **extra):
    return {"type": "image", "texture": f"textures/ui/journal/{texture}", **extra}


ui = {
    "namespace": "server_form",
    # No tocar third_party_server_screen: sin las animaciones de salida del juego la
    # pantalla no avisa de que se ha cerrado (screen.exit_end) y no se abre otra pagina.
    "main_screen_content": {"controls": [{"server_form_factory": {"type": "factory", "control_ids": {
        "long_form": "@server_form.udaw_long_form", "custom_form": "@server_form.custom_form"}}}]},
    "udaw_long_form": {"type": "panel", "size": [W, H], "controls": [
        {"normal@server_form.long_form": {"bindings": [
            {"binding_type": "global", "binding_name": "#title_text"},
            {"binding_type": "view", "source_property_name": f"((#title_text - '{FLAG}') = #title_text)", "target_property_name": "#visible"}]}},
        {"journal@server_form.udaw_journal": {"bindings": [
            {"binding_type": "global", "binding_name": "#title_text"},
            {"binding_type": "view", "source_property_name": f"(not ((#title_text - '{FLAG}') = #title_text))", "target_property_name": "#visible"}]}},
    ]},

    "udaw_title": {"type": "panel", "size": ["100%", "100%"], "controls": [{"text": label(RED, "center")}]},
    "udaw_subtitle": label(SOFT, "center"),
    "udaw_caption": label(SOFT, "center"),
    "udaw_page_number": label(SOFT, "center"),
    "udaw_body": label(INK),
    "udaw_picture": {"type": "image", "size": ["100%", "100%"], "bindings": picture_binds},
    "udaw_note": {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], "bindings": [text_bind, has_text], "controls": [
        {"gap": {"type": "panel", "size": ["100%", 4]}},
        {"line": image("divider", size=[96, 5])},
        {"gap_2": {"type": "panel", "size": ["100%", 4]}},
        {"text": label(INK)}]},

    "udaw_button_holder": {"type": "panel", "size": ["100%", "100%"]},
    "udaw_button@common.button": {
        "$pressed_button_name": "button.form_button_click", "sound_name": "item.book.page_turn", "sound_volume": 2.0,
        "size": ["100%", "100%"], "bindings": [text_bind, has_text, details]},
    "udaw_tab@server_form.udaw_button": {"controls": [
        {"default": {"type": "image", "bindings": picture_binds}},
        {"hover": {"type": "image", "bindings": picture_binds, "controls": [{"glow": image("tab_hover")}]}},
        {"pressed": {"type": "image", "bindings": picture_binds}}]},
    "udaw_arrow@server_form.udaw_button": {"$arrow|default": "next", "controls": [
        {"default": {"type": "image", "texture": "('textures/ui/journal/' + $arrow)"}},
        {"hover": {"type": "image", "texture": "('textures/ui/journal/' + $arrow + '_hover')"}},
        {"pressed": {"type": "image", "texture": "('textures/ui/journal/' + $arrow + '_hover')"}}]},
    "udaw_row_text": label(INK, size=["100% - 6px", 10], offset=[3, 0]),
    "udaw_row@server_form.udaw_button": {"controls": [
        {"default": {"type": "panel", "controls": [{"text@server_form.udaw_row_text": {}}, {"line": image("row_line", size=["100%", 1], anchor_from="bottom_middle", anchor_to="bottom_middle")}]}},
        {"hover": image("row_hover", controls=[{"text@server_form.udaw_row_text": {}}])},
        {"pressed": image("row_hover", controls=[{"text@server_form.udaw_row_text": {}}])}]},
    "udaw_close@common.button": {"$pressed_button_name": "button.menu_exit", "controls": [
        {"default": image("close")}, {"hover": image("close_hover")}, {"pressed": image("close_hover")}]},
}

LX, RX, TW = 14, 162, 120
controls = [{"book": image("book", size=[W, H], layer=1)}]
for i in range(6):
    controls.append(button_slot(TABS + i, "udaw_tab", BOOK - 3, 13 + i * 29, 27, 28))
controls += [
    slot(TITLE, "udaw_title", LX, 10, TW, 22),
    slot(SUBTITLE, "udaw_subtitle", LX, 33, TW, 10),
    slot(PICTURE, "udaw_picture", LX - 2, 46, 124, 104),
    slot(CAPTION, "udaw_caption", LX, 154, TW, 20),
    # El texto y la nota van seguidos: la nota empieza donde acabe el texto
    {"right_page": {"type": "stack_panel", "orientation": "vertical", **TL, "size": [TW, "100%c"], "offset": [RX, 21], "layer": 4, "collection_name": COL,
                    "controls": [{"body@server_form.udaw_body": {"collection_index": BODY}}, {"note@server_form.udaw_note": {"collection_index": NOTE}}]}},
    slot(PAGE_L, "udaw_page_number", LX + 20, 180, 80, 10),
    slot(PAGE_R, "udaw_page_number", RX + 20, 180, 80, 10),
    button_slot(PREV, "udaw_arrow", 12, 175, 20, 16, **{"$arrow": "prev"}),
    button_slot(NEXT, "udaw_arrow", BOOK - 32, 175, 20, 16, **{"$arrow": "next"}),
]
for i in range(ROWS_LEFT + ROWS_RIGHT):
    left = i < ROWS_LEFT
    controls.append(button_slot(FIRST_ROW + i, "udaw_row", LX if left else RX, (46 + i * ROW) if left else (22 + (i - ROWS_LEFT) * ROW), TW, ROW))
controls.append({"close@server_form.udaw_close": {**TL, "size": [13, 13], "offset": [BOOK - 19, 5], "layer": 8}})
ui["udaw_journal"] = {"type": "panel", "size": [W, H], "layer": 2, "controls": controls}

with open(os.path.join(RP, "ui/server_form.json"), "w", encoding="utf-8", newline="\n") as f:
    json.dump(ui, f, indent=2, ensure_ascii=False)
    f.write("\n")

# ───────── Texturas ─────────
os.makedirs(OUT, exist_ok=True)
C = {"k": (36, 19, 11), "b": (74, 43, 26), "B": (122, 74, 42), "p": (234, 215, 171), "q": (225, 204, 157), "s": (201, 174, 120),
     "e": (169, 131, 79), "r": (125, 46, 34), "l": (243, 230, 196), "d": (143, 108, 63)}


def canvas(w, h):
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def rect(im, x0, y0, x1, y1, c):
    im.paste((*(C[c] if isinstance(c, str) else c), 255), (x0, y0, x1, y1))


def frame(im, x0, y0, x1, y1, c):
    rect(im, x0, y0, x1, y0 + 1, c); rect(im, x0, y1 - 1, x1, y1, c); rect(im, x0, y0, x0 + 1, y1, c); rect(im, x1 - 1, y0, x1, y1, c)


book = canvas(W, H)
rect(book, 1, 0, BOOK - 1, H, "k"); rect(book, 0, 1, BOOK, H - 1, "k")
rect(book, 2, 2, BOOK - 2, H - 2, "b"); frame(book, 2, 2, BOOK - 2, H - 2, "B")
half = BOOK // 2
for x0, x1, left in ((5, half, True), (half, BOOK - 5, False)):
    rect(book, x0, 5, x1, H - 5, "s")                       # canto de las hojas de debajo
    rect(book, x0 + (1 if left else 0), 5, x1 - (0 if left else 1), H - 6, "p")
    for i, c in enumerate(((190, 160, 108), (206, 180, 128), (217, 194, 145), (225, 204, 157))):   # sombra del lomo
        for k in range(3 if i else 2):
            o = sum((2, 3, 3, 3)[:i]) + k
            x = x1 - 1 - o if left else x0 + o
            rect(book, x, 5, x + 1, H - 6, c)
    a, b = (x0 + 4, x1 - 9) if left else (x0 + 9, x1 - 4)
    frame(book, a, 8, b, H - 9, "e")
    for cx, dx in ((a, 1), (b - 1, -1)):                    # esquinas
        for cy, dy in ((8, 1), (H - 10, -1)):
            for i in range(7):
                for (px, py) in ((cx + dx * i, cy), (cx, cy + dy * i)):
                    book.putpixel((px, py), (*C["r"], 255))
            for i in range(2, 5):
                book.putpixel((cx + dx * i, cy + dy * 2), (*C["r"], 255)); book.putpixel((cx + dx * 2, cy + dy * i), (*C["r"], 255))
rect(book, half, 5, half + 1, H - 5, "d")
for n in range(170):                                        # manchas del papel
    x, y = 12 + (n * 7919) % (BOOK - 24), 12 + (n * 4871) % (H - 24)
    if book.getpixel((x, y))[:3] == C["p"]:
        rect(book, x, y, x + 1 + n % 3, y + 1, "q")
book.save(OUT + "book.png")

ICONS = [  # historia, lugares, bestiario, armas, consejos, creditos
    ["......l....", ".....ll....", "....lll....", "...llll....", "..lll.l....", "..ll.ll....", ".ll.ll.....", ".l.ll......", ".lll.......", ".l.........", "l.........."],
    [".....l.....", "....lll....", "...lllll...", "..lllllll..", ".lllllllll.", "lllllllllll", "..ll...ll..", "..ll.l.ll..", "..ll...ll..", "..lll.lll..", "..lll.lll.."],
    ["..lllllll..", ".lllllllll.", "lllllllllll", "l...lll...l", "l...lll...l", "l...lll...l", "lllll.lllll", ".llll.llll.", "..lllllll..", "..l.l.l.l..", "..l.l.l.l.."],
    [".........ll", "........lll", ".......lll.", "......lll..", ".....lll...", "....lll....", "l..lll.....", "ll.ll......", ".lll.......", ".llll......", "ll..ll....."],
    ["...lllll...", "..lllllll..", ".lll...lll.", ".lll...lll.", ".......lll.", "......lll..", ".....lll...", ".....ll....", "...........", ".....ll....", ".....ll...."],
    ["...........", "........l.l", "..llll..l.l", ".l....l.lll", "l..ll..llll", "l.l..l.llll", "l.l.ll.llll", "l..l...lll.", ".l....llll.", "llllllllll.", "..........."],
]
COLORS = [(125, 46, 34), (77, 99, 52), (47, 90, 102), (125, 96, 40), (91, 63, 107), (150, 88, 38)]
for i, (icon, color) in enumerate(zip(ICONS, COLORS)):
    for state in ("on", "off"):
        t = canvas(27, 28); w = 27 if state == "on" else 22
        base = color if state == "on" else tuple(int(v * .68) for v in color)
        rect(t, 0, 1, w - 1, 27, "k"); rect(t, 0, 2, w - 2, 26, base)
        rect(t, 0, 2, w - 2, 3, tuple(min(255, int(v * 1.35)) for v in base)); rect(t, 0, 24, w - 2, 26, tuple(int(v * .75) for v in base))
        ink = C["l"] if state == "on" else (196, 180, 146)
        for y, line in enumerate(icon):
            for x, v in enumerate(line):
                if v == "l":
                    t.putpixel((x + (w - 11) // 2, y + 8), (*ink, 255))
        t.save(OUT + f"tab_{i}_{state}.png")
glow = canvas(27, 28); glow.paste((255, 240, 200, 50), (0, 2, 20, 26)); glow.save(OUT + "tab_hover.png")

for hover in (False, True):
    a = canvas(20, 16); c = (*(C["r"] if hover else C["d"]), 255)
    for i in range(7):                                      # flecha con cola
        for y in range(8 - i, 9 + i):
            if i < 6:
                a.putpixel((17 - i, y), c)
    for x in range(3, 12):
        for y in range(7, 10):
            a.putpixel((x, y), c)
    suffix = "_hover" if hover else ""
    a.save(OUT + f"next{suffix}.png"); a.transpose(Image.FLIP_LEFT_RIGHT).save(OUT + f"prev{suffix}.png")
    x = canvas(13, 13); rect(x, 1, 1, 12, 12, "r" if hover else "b"); frame(x, 1, 1, 12, 12, "k")
    for i in range(4, 9):
        x.putpixel((i, i), (*C["l"], 255)); x.putpixel((12 - i, i), (*C["l"], 255))
    x.save(OUT + f"close{suffix}.png")

d = canvas(96, 5); rect(d, 0, 2, 96, 3, "e")
for i, r in enumerate((0, 1, 2, 1, 0)):
    rect(d, 48 - r, i, 49 + r, i + 1, "r")
d.save(OUT + "divider.png")
l = canvas(120, 1)
for x in range(0, 120, 3):
    rect(l, x, 0, x + 1, 1, "s")
l.save(OUT + "row_line.png")
r = canvas(16, 16); rect(r, 0, 0, 16, 16, (222, 196, 140)); r.save(OUT + "row_hover.png")
print("diario: ui y texturas generadas")
