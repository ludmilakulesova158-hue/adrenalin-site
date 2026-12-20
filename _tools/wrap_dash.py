"""Wrap '— word' in <span class="nw"> so an em dash never hangs at a line end."""
import re
import sys

DASH = re.compile(r"—(\s|\u00a0)+(\S+)")


def wrap_text(text: str) -> str:
    if "—" not in text:
        return text
    return DASH.sub(lambda m: f'<span class="nw">—{m.group(1)}{m.group(2)}</span>', text)


def process(html: str) -> str:
    parts = re.split(r"(<[^>]+>)", html)
    skip = None
    out = []
    for part in parts:
        low = part.lower()
        if skip:
            out.append(part)
            if low == skip:
                skip = None
            continue
        if low.startswith("<script") or low.startswith("<style"):
            skip = "</script>" if low.startswith("<script") else "</style>"
            out.append(part)
            continue
        if part.startswith("<"):
            out.append(part)
        else:
            out.append(wrap_text(part))
    return "".join(out)


for path in sys.argv[1:]:
    with open(path, encoding="utf-8", newline="") as f:
        src = f.read()
    dst = process(src)
    if dst != src:
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(dst)
        print("updated", path)
    else:
        print("unchanged", path)
