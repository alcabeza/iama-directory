"""Extrait d'un guide PDF (rendu par Chrome) les unités de texte à traduire, avec gras, couleur et taille.
Usage : python3 extract.py guide.pdf units.json"""
import sys, json, re, statistics, pymupdf
REG = pymupdf.Font(fontfile='/usr/share/fonts/opentype/inter/Inter-Regular.otf')

def weights(doc):
    # Ratio largeur réelle / largeur Inter Regular, par police : les polices grasses sont plus larges
    acc = {}
    for p in doc:
        for b in p.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                for s in l['spans']:
                    t = s['text']
                    if len(t.strip()) < 1 or not s['font'].startswith('Type3'): continue
                    w = s['bbox'][2] - s['bbox'][0]; ref = REG.text_length(t, s['size'])
                    if ref > 0: acc.setdefault(s['font'], []).append(w / ref)
    return {f: statistics.median(v) for f, v in acc.items()}

def is_bold(s, W):
    f = s['font']
    if f.startswith('Type3'): return W.get(f, 1) > 1.008
    return 'Bold' in f or 'SemiBold' in f or 'Semibold' in f or 'Medium' in f

def esc(t): return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def overlap(a, b): return min(a[3], b[3]) - max(a[1], b[1]) > 1

def split(lines):
    """Sépare un bloc en unités : colonnes d'un même rang (cellules) et changements de taille de police."""
    multi = any(overlap(lines[i]['bbox'], lines[j]['bbox']) for i in range(len(lines)) for j in range(i + 1, len(lines)))
    groups = []
    if multi:
        cols = []
        for l in lines:
            for c in cols:
                if abs(c[0]['bbox'][0] - l['bbox'][0]) < 4: c.append(l); break
            else: cols.append([l])
        groups = cols
    else: groups = [lines]
    out = []
    for g in groups:
        cur = [g[0]]
        for l in g[1:]:
            a = max(cur[-1]['spans'], key=lambda s: len(s['text']))['size']; b = max(l['spans'], key=lambda s: len(s['text']))['size']
            if abs(a - b) > 1: out.append(cur); cur = [l]
            else: cur.append(l)
        out.append(cur)
    return out

def unit(uid, pno, lines, W):
    spans = [s for l in lines for s in l['spans']]
    parts = []; prev_bold = False; buf = ''
    for li, l in enumerate(lines):
        for s in l['spans']:
            bold = is_bold(s, W)
            if bold != prev_bold and s['text'].strip():
                parts.append(f'<b>{esc(buf)}</b>' if prev_bold else esc(buf)); buf = ''; prev_bold = bold
            buf += s['text']
        if li < len(lines) - 1 and not buf.endswith((' ', '-')): buf += ' '
    parts.append(f'<b>{esc(buf)}</b>' if prev_bold else esc(buf))
    html = ''.join(parts)
    for _ in range(3): html = re.sub(r'</b>(\s*)<b>', r'\1', html)
    html = re.sub(r'\s+', ' ', html).replace('<b></b>', '').strip()
    main_s = max(spans, key=lambda s: len(s['text']))
    x0 = min(l['bbox'][0] for l in lines); y0 = min(l['bbox'][1] for l in lines)
    x1 = max(l['bbox'][2] for l in lines); y1 = max(l['bbox'][3] for l in lines)
    lh = statistics.median([lines[i+1]['bbox'][1] - lines[i]['bbox'][1] for i in range(len(lines)-1)]) if len(lines) > 1 else main_s['size'] * 1.5
    return {'id': uid, 'page': pno, 'bbox': [x0, y0, x1, y1], 'nlines': len(lines), 'size': round(main_s['size'], 2),
            'color': '#%06x' % main_s['color'], 'font': main_s['font'], 'lh': round(lh, 2),
            'line_bboxes': [l['bbox'] for l in lines], 'src': html}

def main(src, out):
    doc = pymupdf.open(src); W = weights(doc); units = []; obst = []; pnums = []
    bullets = {}
    for pno, p in enumerate(doc):
        for b in p.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                t = ''.join(s['text'] for s in l['spans']).strip()
                if t in ('•', '·', '–', '-', '▪', '●'): bullets.setdefault(pno, []).append(l['bbox'])
        for dr in p.get_drawings():
            r = dr['rect']
            if 1.5 < r.width < 6 and 1.5 < r.height < 6 and dr.get('fill'): bullets.setdefault(pno, []).append([r.x0, r.y0 - 3, r.x1, r.y1 + 3])
    for pno, p in enumerate(doc):
        for bi, b in enumerate(p.get_text('dict')['blocks']):
            if 'lines' not in b: continue
            lines = []
            for l in b['lines']:
                txt = ''.join(s['text'] for s in l['spans']).strip()
                if not txt: continue
                if re.fullmatch(r'[\d•·|/–\-]+', txt) and len(txt) <= 3:  # pastilles numérotées, puces, n° de page
                    (pnums if l['bbox'][1] > p.rect.height - 50 and txt.isdigit() else obst).append({'page': pno, 'bbox': l['bbox'], 'size': l['spans'][0]['size'], 'color': '#%06x' % l['spans'][0]['color']})
                    continue
                lines.append(l)
            if not lines: continue
            groups = []
            for grp in split(lines):
                cur = [grp[0]]
                for l in grp[1:]:
                    hit = any(bb[2] <= l['bbox'][0] + 1 and bb[0] > l['bbox'][0] - 20 and min(bb[3], l['bbox'][3]) - max(bb[1], l['bbox'][1]) > 1 for bb in bullets.get(pno, []))
                    if hit: groups.append(cur); cur = [l]
                    else: cur.append(l)
                groups.append(cur)
            for gi, grp in enumerate(groups):
                units.append(unit(f'{pno}-{bi}' + (f'.{gi}' if gi else ''), pno, grp, W))
    # recoller les paragraphes que Chrome a coupés en plusieurs blocs
    merged = []
    for u in units:
        v = merged[-1] if merged else None
        if (v and v['page'] == u['page'] and abs(v['bbox'][0] - u['bbox'][0]) < 1.5 and v['size'] == u['size']
                and v['color'] == u['color'] and 0 <= u['bbox'][1] - v['line_bboxes'][-1][1] <= v['size'] * 1.75
                and not re.match(r'^(<b>)?\d', u['src'])
                and not any(bb[2] <= u['bbox'][0] + 1 and bb[0] > u['bbox'][0] - 20 and min(bb[3], u['line_bboxes'][0][3]) - max(bb[1], u['line_bboxes'][0][1]) > 1 for bb in bullets.get(u['page'], []))):
            v['src'] = v['src'] + ' ' + u['src']; v['line_bboxes'] += u['line_bboxes']; v['nlines'] += u['nlines']
            v['bbox'] = [min(v['bbox'][0], u['bbox'][0]), v['bbox'][1], max(v['bbox'][2], u['bbox'][2]), u['bbox'][3]]
            v['lh'] = round(u['line_bboxes'][0][1] - v['line_bboxes'][-len(u['line_bboxes'])-1][1], 2) if v['nlines'] == 2 else v['lh']
        else: merged.append(u)
    units = merged
    json.dump({'units': units, 'obstacles': obst, 'pagenums': pnums}, open(out, 'w'), ensure_ascii=False, indent=0)
    print(len(units), 'units;', 'bold fonts:', sorted(f for f, r in W.items() if r > 1.008))

main(*sys.argv[1:])
