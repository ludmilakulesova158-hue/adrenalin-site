"""Bind Russian short words and dashes to the following word with NBSP in HTML text nodes."""
import re
import sys

SHORT = set(
    "в на с к у о об от до по из за для при про через без между над под перед около после кроме "
    "и или а но не что как же ли бы то со во ко ни".split()
)
ONE = set("в с к у о и а".split())
TOK = re.compile(r"\s+|\S+")


def norm(word: str) -> str:
    return re.sub(r"^[«»„“\"'(\[]+|[«»„“\"')\]\],.;:!?…]+$", "", word).lower()


def fix_text(text: str) -> str:
    text = text.replace("&nbsp;", "\u00a0")
    toks = [(m.group(0), m.group(0).isspace()) for m in TOK.finditer(text)]
    out = []
    for i, (tok, is_space) in enumerate(toks):
        if is_space and tok == " ":
            left = toks[i - 1][0] if i > 0 and not toks[i - 1][1] else ""
            right = toks[i + 1][0] if i + 1 < len(toks) and not toks[i + 1][1] else ""
            if left and right:
                L, R = norm(left), norm(right)
                if L in SHORT or L == "—" or R in ONE:
                    tok = "\u00a0"
        out.append(tok)
    return "".join(out)


def fix_html(html: str) -> str:
    # Split into tags and text, skipping script/style/comment blocks
    parts = re.split(r"(<[^>]+>)", html)
    skip_until = None
    result = []
    for part in parts:
        low = part.lower()
        if skip_until:
            result.append(part)
            if low == skip_until:
                skip_until = None
            continue
        if low.startswith("<script") or low.startswith("<style"):
            skip_until = "</script>" if low.startswith("<script") else "</style>"
            result.append(part)
            continue
        if part.startswith("<"):
            result.append(part)
        else:
            result.append(fix_text(part))
    return "".join(result)


for path in sys.argv[1:]:
    with open(path, "r", encoding="utf-8", newline="") as f:
        src = f.read()
    dst = fix_html(src)
    if dst != src:
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(dst)
        print("updated", path)
    else:
        print("unchanged", path)
