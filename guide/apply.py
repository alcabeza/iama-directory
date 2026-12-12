"""Remplace dans un guide PDF le texte de chaque unité par sa traduction, au même endroit et dans le même style.
Usage : python3 apply.py source.pdf units.json traduction.json sortie.pdf"""
import sys, json, re, pymupdf
F = '/usr/share/fonts'
ARCH = pymupdf.Archive(F)
FACES = '''@font-face{font-family:Inter;src:url(opentype/inter/Inter-Regular.otf)}
@font-face{font-family:Inter;font-weight:bold;src:url(opentype/inter/Inter-SemiBold.otf)}
@font-face{font-family:Pop;src:url(truetype/google-fonts/Poppins-Medium.ttf)}
@font-face{font-family:Pop;font-weight:bold;src:url(truetype/google-fonts/Poppins-Bold.ttf)}
* {margin:0;padding:0}'''

def limits(u, units, imgs, page, empty=()):
    x0, y0, x1, y1 = u['bbox']; W, H = page.rect.width, page.rect.height
    right = W - 52 if x0 < W / 2 or x1 > W - 70 else W - 52
    bottom = H - 42 if u['page'] and y0 < H - 60 else H - 5
    for v in units:
        if v is u or v['page'] != u['page'] or v['id'] in empty: continue
        a = v['bbox']
        if a[0] >= x1 - 1 and min(a[3], y1) - max(a[1], y0) > 1: right = min(right, a[0] - 5)
        if a[1] >= y1 - 1 and min(a[2], right) - max(a[0], x0) > 1: bottom = min(bottom, a[1] - 1)
    for r in imgs:
        if r.y0 >= y1 - 1 and min(r.x1, right) - max(r.x0, x0) > 1: bottom = min(bottom, r.y0 - 1)
        if r.x0 >= x1 - 1 and min(r.y1, y1) - max(r.y0, y0) > 1: right = min(right, r.x0 - 4)
    return pymupdf.Rect(x0, y0 - 1, max(right, x1 + 1), max(bottom, y1 + 1))

def main(src, units_f, tr_f, out):
    doc = pymupdf.open(src); data = json.load(open(units_f)); units = data['units']; tr = json.load(open(tr_f))
    todo = [u for u in units if u['id'] in tr and tr[u['id']] is not None]
    pages = sorted({u['page'] for u in todo})
    imgs = {p: [pymupdf.Rect(i['bbox']) for i in doc[p].get_image_info()] + [pymupdf.Rect(o['bbox']) for o in data['obstacles'] if o['page'] == p] for p in pages}
    empty = {k for k, v in tr.items() if v == ''}
    rects = {u['id']: limits(u, units, imgs[u['page']], doc[u['page']], empty) for u in todo}
    for p in pages:
        page = doc[p]
        for u in todo:
            if u['page'] != p: continue
            for lb in u['line_bboxes']:
                r = pymupdf.Rect(lb); r.y0 += r.height * .2; r.y1 -= r.height * .2
                page.add_redact_annot(r, fill=False)
        page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
        for u in todo:
            if u['page'] != p: continue
            t = tr[u['id']]; extra = ''
            if isinstance(t, dict): extra = t.get('css', ''); t = t['html']
            fam = 'Pop' if 'Poppins' in u['font'] or u['size'] >= 11.4 and u['src'].startswith('<b>') and u['size'] < 40 or u['size'] >= 16 else 'Inter'
            if u['size'] >= 16 and u['page'] > 0:
                t = re.sub(r'^(<b>)?(\d+)\s', r'\1<span style="color:#f5a623">\2</span>&nbsp;&nbsp;', t)
            if 'Poppins-Medium' in u['font']: t = t.replace('<b>', '').replace('</b>', '')
            align = ''
            W = doc[p].rect.width
            if u['nlines'] == 1 and u['bbox'][2] > W - 60 and u['bbox'][0] > W / 2: align = 'text-align:right;'
            if not t.strip(): continue
            r = rects[u['id']]
            if align: r = pymupdf.Rect(u['bbox'][0] - 120, r.y0, u['bbox'][2] + .5, r.y1)
            css = (FACES + f"\nbody{{font-family:{fam};font-size:{u['size']}pt;line-height:{u['lh']}pt;color:{u['color']};{align}}}"
                   f"\nb{{font-weight:bold}}\n{extra}")
            spare, scale = page.insert_htmlbox(r, t, css=css, archive=ARCH, scale_low=0.7)
            if spare < 0: print('NO FIT', u['id'], t[:60])
            elif scale < 0.97: print('shrunk', u['id'], round(scale, 2), t[:50])
    dele = tr.get('_delete_pages', [])
    if dele:
        for pn in data['pagenums']:
            pg = doc[pn['page']]; pg.add_redact_annot(pymupdf.Rect(pn['bbox']), fill=False)
            pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
        font = pymupdf.Font(fontfile=F + '/opentype/inter/Inter-Regular.otf')
        keep = [i for i in range(len(doc)) if i not in dele]
        for pn in data['pagenums']:
            if pn['page'] in dele: continue
            n = str(keep.index(pn['page'])); pg = doc[pn['page']]
            tw = pymupdf.TextWriter(pg.rect, color=tuple(int(pn['color'][i:i+2], 16) / 255 for i in (1, 3, 5)))
            tw.append((pn['bbox'][2] - font.text_length(n, pn['size']), pn['bbox'][3] - 2.2), n, font=font, fontsize=pn['size'])
            tw.write_text(pg)
        doc.delete_pages(dele)
    doc.set_metadata({**doc.metadata, 'producer': 'IAMA', 'creator': 'IAMA'})
    doc.subset_fonts()
    doc.save(out, garbage=4, deflate=True, clean=True)
    print('saved', out, len(doc), 'pages')

main(*sys.argv[1:])
