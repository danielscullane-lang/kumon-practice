#!/usr/bin/env python3
"""Checks the language courses in languages/ and builds languages/manifest.json.

  python3 languages_tool.py validate [course-id ...]   check courses, print problems
  python3 languages_tool.py build                      validate all, then write manifest.json
  python3 languages_tool.py lint <file.json ...>        check single lesson or exam files
  python3 languages_tool.py status                     lessons written per course
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
LDIR = os.path.join(ROOT, 'languages')
LANGS = ['french', 'irish', 'german', 'spanish', 'latin']
LEVELS = ['A1', 'A2']
BAD = [('\u2014', 'em dash'), ('\u2013', 'en dash'), ('<', '<'), ('>', '>')]
ACT_TYPES = {'choice', 'type', 'order', 'match', 'sort', 'read', 'write'}
LESSON_MIN, LESSON_MAX = 10, 16


def texts(o):
    """yield every string inside a JSON value"""
    if isinstance(o, str):
        yield o
    elif isinstance(o, list):
        for x in o:
            yield from texts(x)
    elif isinstance(o, dict):
        for x in o.values():
            yield from texts(x)


def check_activity(a, where, probs, in_exam=False):
    t = a.get('type')
    if t not in ACT_TYPES:
        probs.append(f'{where}: bad type {t!r}'); return
    if in_exam and t == 'write':
        probs.append(f'{where}: write is not allowed in an exam')
    if t not in ('read', 'write') and not a.get('why') and (in_exam or t != 'match'):
        probs.append(f'{where}: missing why (a short explanation of the answer)')
    if t == 'choice':
        o = a.get('opts', [])
        if not (3 <= len(o) <= 4) or len(set(o)) != len(o): probs.append(f'{where}: choice needs 3 or 4 different opts')
        elif not isinstance(a.get('a'), int) or not (0 <= a['a'] < len(o)): probs.append(f'{where}: choice answer index out of range')
        if not a.get('q'): probs.append(f'{where}: choice needs q')
    elif t == 'type':
        if not a.get('q') or not a.get('a') or not isinstance(a['a'], list) or not all(isinstance(x, str) and x.strip() for x in a['a']):
            probs.append(f'{where}: type needs q and a (a list of accepted answers)')
    elif t == 'order':
        w = a.get('words', [])
        if not (2 <= len(w) <= 9) or not a.get('q'): probs.append(f'{where}: order needs q and 2 to 9 words')
        if len(a.get('extra', [])) > 3: probs.append(f'{where}: order has more than 3 extra words')
        for alt in a.get('alt', []):
            if sorted(x.lower() for x in alt) != sorted(x.lower() for x in w): probs.append(f'{where}: an alt order uses different words')
    elif t == 'match':
        p = a.get('pairs', [])
        if not (3 <= len(p) <= 6) or not a.get('q'): probs.append(f'{where}: match needs q and 3 to 6 pairs')
        else:
            if len({x[0] for x in p}) != len(p) or len({x[1] for x in p}) != len(p): probs.append(f'{where}: match pairs must all be different')
    elif t == 'sort':
        g, it = a.get('groups', []), a.get('items', [])
        if not (2 <= len(g) <= 3) or not (4 <= len(it) <= 8) or not a.get('q'): probs.append(f'{where}: sort needs q, 2 or 3 groups and 4 to 8 items')
        elif any((not isinstance(x, list) or len(x) != 2 or not isinstance(x[1], int) or not 0 <= x[1] < len(g)) for x in it): probs.append(f'{where}: sort item must be [text, groupIndex]')
        elif len({x[1] for x in it}) < 2: probs.append(f'{where}: sort items all fall in one group')
    elif t == 'read':
        if not a.get('passage') or not (2 <= len(a.get('items', [])) <= 5): probs.append(f'{where}: read needs passage and 2 to 5 items')
        for j, x in enumerate(a.get('items', [])):
            if x.get('type') not in ('choice', 'type'): probs.append(f'{where}.{j}: read items must be choice or type')
            else: check_activity(x, f'{where}.{j}', probs, in_exam)
    elif t == 'write':
        if not a.get('q') or not a.get('model') or not a.get('checks'): probs.append(f'{where}: write needs q, model and checks')


def flat(items):
    for a in items:
        if a.get('type') == 'read':
            for x in a.get('items', []): yield x
        else:
            yield a


def check_lesson(path, cid, n, probs):
    try:
        d = json.load(open(path, encoding='utf-8'))
    except Exception as e:
        probs.append(f'{path}: not valid JSON ({e})'); return None
    w = os.path.basename(path)
    if d.get('id') != f'{cid}-{n:02d}': probs.append(f'{w}: id should be {cid}-{n:02d}')
    for k in ('title', 'icon', 'goal', 'intro', 'recap'):
        if not d.get(k): probs.append(f'{w}: missing {k}')
    if not 3 <= len(d.get('title', '')) <= 60: probs.append(f'{w}: title length')
    te = d.get('teach', [])
    if not 2 <= len(te) <= 4: probs.append(f'{w}: needs 2 to 4 teach cards')
    for j, t in enumerate(te):
        if not t.get('heading') or not t.get('text'): probs.append(f'{w}: teach {j} needs heading and text')
        if len(t.get('text', '')) > 700: probs.append(f'{w}: teach {j} text too long (over 700 characters)')
        tb = t.get('table')
        if tb and (not tb.get('head') or not tb.get('rows') or any(len(r) != len(tb['head']) for r in tb['rows'])): probs.append(f'{w}: teach {j} table rows must match head')
    wd = d.get('words', [])
    if not 6 <= len(wd) <= 12 or any(not x.get('t') or not x.get('en') for x in wd): probs.append(f'{w}: needs 6 to 12 words with t and en')
    acts = d.get('activities', [])
    for j, a in enumerate(acts): check_activity(a, f'{w} activity {j + 1}', probs)
    fl = list(flat(acts))
    if not LESSON_MIN <= len(fl) <= LESSON_MAX: probs.append(f'{w}: {len(fl)} questions, wanted {LESSON_MIN} to {LESSON_MAX}')
    types = [a.get('type') for a in fl]
    if sum(1 for t in types if t in ('type', 'order', 'write')) < 4: probs.append(f'{w}: needs at least 4 writing activities (type, order or write)')
    if sum(1 for t in types if t in ('choice', 'match', 'sort')) < 3: probs.append(f'{w}: needs at least 3 reading activities (choice, match or sort)')
    if len(set(types)) < 4: probs.append(f'{w}: use at least 4 different activity types')
    for s in texts(d):
        for ch, name in BAD:
            if ch in s: probs.append(f'{w}: contains {name}: {s[:50]!r}'); break
    return d


def check_exam(path, cid, nlessons, level, probs):
    try:
        d = json.load(open(path, encoding='utf-8'))
    except Exception as e:
        probs.append(f'{path}: not valid JSON ({e})'); return None
    for k in ('title', 'version', 'mins', 'sections'):
        if not d.get(k): probs.append(f'exam: missing {k}')
    qs = []
    for si, s in enumerate(d.get('sections', [])):
        if not s.get('title') or not s.get('items'): probs.append(f'exam section {si + 1}: needs title and items')
        for j, a in enumerate(s.get('items', [])):
            check_activity(a, f'exam section {si + 1} item {j + 1}', probs, True)
            for x in (a['items'] if a.get('type') == 'read' else [a]):
                qs.append((x, a))
                top, les = x.get('topic') or a.get('topic'), x.get('lesson') or a.get('lesson')
                if not top: probs.append(f'exam section {si + 1} item {j + 1}: missing topic')
                if not isinstance(les, int) or not 1 <= les <= nlessons: probs.append(f'exam section {si + 1} item {j + 1}: lesson must be a number from 1 to {nlessons}')
    n = len(qs)
    if not 36 <= n <= 50: probs.append(f'exam: {n} questions, wanted 36 to 50')
    wr = sum(1 for x, a in qs if x.get('type') in ('type', 'order'))
    if wr < n * 0.3: probs.append(f'exam: only {wr} writing questions, need at least 30%')
    if n - wr < n * 0.3: probs.append(f'exam: needs at least 30% reading questions')
    cov = {x.get('lesson') or a.get('lesson') for x, a in qs}
    if len(cov) < nlessons * 0.75: probs.append(f'exam: covers only {len(cov)} of {nlessons} lessons, need at least 75%')
    tops = {x.get('topic') or a.get('topic') for x, a in qs}
    if len(tops) < 6: probs.append(f'exam: needs at least 6 different topics (found {len(tops)})')
    for s in texts(d):
        for ch, name in BAD:
            if ch in s: probs.append(f'exam: contains {name}: {s[:50]!r}'); break
    d['_n'] = n
    return d


def course_dirs():
    if not os.path.isdir(LDIR): return []
    return sorted(x for x in os.listdir(LDIR) if os.path.isfile(os.path.join(LDIR, x, 'course.json')))


def check_course(cid, probs):
    cdir = os.path.join(LDIR, cid)
    try:
        meta = json.load(open(os.path.join(cdir, 'course.json'), encoding='utf-8'))
    except Exception as e:
        probs.append(f'{cid}: course.json invalid ({e})'); return None
    if meta.get('id') != cid or meta.get('lang') not in LANGS or meta.get('level') not in LEVELS or cid != f"{meta.get('lang')}-{meta.get('level', '').lower()}":
        probs.append(f'{cid}: course.json id, lang or level wrong'); return None
    files = sorted(f for f in os.listdir(cdir) if re.match(r'lesson-\d\d\.json$', f))
    lessons = []
    for i, f in enumerate(files, 1):
        if f != f'lesson-{i:02d}.json': probs.append(f'{cid}: lesson files must run 01, 02, 03 with no gaps (found {f})'); break
        d = check_lesson(os.path.join(cdir, f), cid, i, probs)
        if d: lessons.append({'id': d['id'], 'title': d['title'], 'icon': d.get('icon', ''), 'file': f})
    want = meta.get('lessons', 30)
    if len(lessons) != want: probs.append(f'{cid}: {len(lessons)} lessons written, course.json says {want}')
    ex = None
    ep = os.path.join(cdir, 'exam.json')
    if os.path.exists(ep): ex = check_exam(ep, cid, len(lessons), meta['level'], probs)
    else: probs.append(f'{cid}: exam.json missing')
    if not ex: return None
    return {'id': cid, 'lang': meta['lang'], 'level': meta['level'], 'title': meta['title'], 'blurb': meta.get('blurb', ''), 'lessons': lessons,
            'exam': {'title': ex['title'], 'questions': ex['_n'], 'marks': ex['_n'], 'mins': ex['mins'], 'pass': ex.get('pass', 50)}}


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'validate'
    only = sys.argv[2:]
    if cmd == 'status':
        for cid in course_dirs():
            n = len([f for f in os.listdir(os.path.join(LDIR, cid)) if re.match(r'lesson-\d\d\.json$', f)])
            print(cid, n, 'lessons', 'exam' if os.path.exists(os.path.join(LDIR, cid, 'exam.json')) else 'no exam')
        return 0
    if cmd == 'lint':
        bad = 0
        for f in only:
            cid, name = os.path.basename(os.path.dirname(os.path.abspath(f))), os.path.basename(f)
            p = []
            if name == 'exam.json':
                n = len([x for x in os.listdir(os.path.dirname(os.path.abspath(f))) if re.match(r'lesson-\d\d\.json$', x)])
                check_exam(f, cid, n or 30, '', p)
            else:
                check_lesson(f, cid, int(re.search(r'(\d\d)', name).group(1)), p)
            for x in p: print(x)
            bad += len(p)
        print(f'{len(only)} files linted, {bad} problems')
        return 1 if bad else 0
    probs, built = [], []
    for cid in course_dirs():
        if only and cid not in only: continue
        if not only and not os.path.exists(os.path.join(LDIR, cid, 'exam.json')):
            print(f'[{cid}] in progress (no exam.json yet), left out of the manifest'); continue
        p = []
        c = check_course(cid, p)
        if p: probs += [f'[{cid}] {x}' for x in p]
        elif c: built.append(c)
    for x in probs: print(x)
    print(f'{len(built)} courses ok, {len(probs)} problems')
    if cmd == 'build':
        if probs: return 1
        order = {k: i for i, k in enumerate(LANGS)}
        built.sort(key=lambda c: (order[c['lang']], c['level']))
        json.dump({'courses': built}, open(os.path.join(LDIR, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('manifest.json written with', len(built), 'courses')
    return 1 if probs else 0


if __name__ == '__main__':
    sys.exit(main())
