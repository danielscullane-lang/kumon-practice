#!/usr/bin/env python3
"""Tools for the daily lesson job (one new lesson per day, rotating through 15 subjects).

  python3 daily_lessons.py next             what to write next (subject, release date, topics to avoid)
  python3 daily_lessons.py add FILE.json    validate a lesson spec, save it and update the manifest
  python3 daily_lessons.py scenarios FILE.json   add 5 Thinking test scenarios (Thinking days only)
  python3 daily_lessons.py validate         check every lesson already in daily-lessons/

Lesson specs are plain JSON, see daily-lessons/README.md. The app renders them; no HTML or code is written.
"""
import datetime as dt
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(ROOT, 'daily-lessons')
MANIFEST = os.path.join(DIR, 'manifest.json')

# Fixed rotation order. Each subject gets one new lesson per 15 days.
SUBJECTS = ['Science', 'Maths', 'English', 'Humanities', 'Computing', 'French', 'Music', '11+',
            'Decisions', 'PE', 'Plants', 'Spellings', 'Thinking', 'African Animals', 'County Clare & Ireland']

BAD_CHARS = re.compile(r'[<>\u2014\u0000-\u0008\u000b-\u001f]')  # tags, em dashes, control characters


def load_manifest():
    if not os.path.exists(MANIFEST):
        return []
    with open(MANIFEST, encoding='utf-8') as f:
        return json.load(f)


def save_manifest(items):
    items = sorted(items, key=lambda m: (m['date'], m['id']), reverse=True)
    with open(MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(items, f, ensure_ascii=False, indent=1)
        f.write('\n')


def existing_titles(subject):
    """Titles of every lesson (built in and daily) for a subject, so topics are not repeated."""
    out = []
    with open(os.path.join(ROOT, 'index.html'), encoding='utf-8') as f:
        s = f.read()
    for m in re.finditer(r"id: '([^']+)',\s*title: '((?:[^'\\]|\\.)*)',\s*icon: [^\n]+,\s*subject: '([^']+)'", s):
        if m.group(3) == subject:
            out.append(m.group(2).replace("\\'", "'"))
    for m in load_manifest():
        if m['subject'] == subject and m['title'] not in out:
            out.append(m['title'])
    if subject == 'Plants':  # plant topics already taught in Science
        for m in re.finditer(r"id: '([^']+)',\s*title: '((?:[^'\\]|\\.)*)',\s*icon: [^\n]+,\s*subject: 'Science'", s):
            t = m.group(2).replace("\\'", "'")
            if re.search(r'plant|seed|flower|leaf|leaves|tree|photosynth|life cycle', t, re.I) and t not in out:
                out.append(t)
    return out


def release_date(now=None):
    """The job runs at 23:01 UTC and the lesson is for the next day. Run earlier in the day, it is for today."""
    now = now or dt.datetime.now(dt.timezone.utc)
    d = now.date()
    return (d + dt.timedelta(days=1) if now.hour >= 12 else d).isoformat()


def next_subject(items):
    last = {}
    for m in items:
        last[m['subject']] = max(last.get(m['subject'], ''), m['date'])
    fresh = [s for s in SUBJECTS if s not in last]
    if fresh:
        return fresh[0]
    return sorted(SUBJECTS, key=lambda s: (last[s], SUBJECTS.index(s)))[0]


SCENARIOS = os.path.join(ROOT, 'thinking-scenarios.json')
SCENARIOS_PER_NIGHT = 5


def load_scenarios():
    if not os.path.exists(SCENARIOS):
        return []
    with open(SCENARIOS, encoding='utf-8') as f:
        return json.load(f)


def scenario_topics():
    with open(os.path.join(ROOT, 'index.html'), encoding='utf-8') as f:
        built_in = re.findall(r"\{subject:'Thinking',[^\n]*?topic:'((?:[^'\\]|\\.)*)'", f.read())
    return [t.replace("\\'", "'") for t in built_in] + [x['topic'] for x in load_scenarios()]


def validate_scenario(x):
    e = []
    if not isinstance(x, dict):
        return ['each scenario must be a JSON object']
    check_text(e, 'topic', x.get('topic'), 3, 60)
    check_text(e, 'question', x.get('question'), 200, 1200)
    check_text(e, 'notes', x.get('notes'), 10, 140)
    q = str(x.get('question'))
    if not re.fullmatch(r'Part A: .+ Part B: .+ Part C: .+ Part D: .+ A\) .+ B\) .+ C\) .+ D\) .+', q):
        e.append('question must run Part A to Part D, then options A) to D), all on one line')
    elif re.findall(r'[A-D]\)', q) != ['A)', 'B)', 'C)', 'D)']:
        e.append('"A)" to "D)" may only be used to mark the four options')
    if x.get('answer') not in ('A', 'B', 'C', 'D'):
        e.append('answer must be A, B, C or D')
    return e


def cmd_scenarios(path):
    with open(path, encoding='utf-8') as f:
        new = json.load(f)
    errors = []
    if not (isinstance(new, list) and len(new) == SCENARIOS_PER_NIGHT):
        errors.append('the file must be a list of %d scenarios' % SCENARIOS_PER_NIGHT)
    else:
        used = {t.lower() for t in scenario_topics()}
        for i, x in enumerate(new):
            errs = validate_scenario(x)
            if not errs and x['topic'].lower() in used:
                errs.append('topic "%s" is already used' % x['topic'])
            if not errs:
                used.add(x['topic'].lower())
            errors += ['scenario %d: %s' % (i + 1, m) for m in errs]
    if errors:
        print('NOT ADDED. Fix these and run again:')
        for m in errors:
            print(' -', m)
        return 1
    items = load_scenarios()
    for x in new:
        items.append({'subject': 'Thinking', 'age': '9-11', 'paper': 'TQ%d' % (11 + len(items)), 'qnum': '1',
                      'topic': x['topic'], 'question': x['question'], 'answer': x['answer'], 'marks': '1', 'notes': x['notes']})
    with open(SCENARIOS, 'w', encoding='utf-8') as f:
        json.dump(items, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('Added %d scenarios. %d Thinking scenarios in total.' % (len(new), len(scenario_topics())))
    return 0


def cmd_next():
    items = load_manifest()
    date = release_date()
    if any(m['date'] == date for m in items):
        print(json.dumps({'skip': True, 'reason': 'a lesson for %s already exists' % date}))
        return 0
    subject = next_subject(items)
    out = {'skip': False, 'date': date, 'subject': subject,
           'id_to_use': '%s-%s' % (re.sub(r'[^a-z0-9]+', '-', subject.lower()).strip('-'), date),
           'existing_titles_to_avoid': existing_titles(subject)}
    if subject == 'Thinking':
        out['also_add_test_scenarios'] = SCENARIOS_PER_NIGHT
        out['existing_scenario_topics_to_avoid'] = scenario_topics()
    print(json.dumps(out, indent=1, ensure_ascii=False))
    return 0


def check_text(errors, path, value, lo, hi):
    if not isinstance(value, str):
        errors.append('%s must be text' % path)
        return
    v = value.strip()
    if not (lo <= len(v) <= hi):
        errors.append('%s must be %d to %d characters (is %d)' % (path, lo, hi, len(v)))
    if BAD_CHARS.search(value):
        errors.append('%s contains a < or > character, an em dash or a control character' % path)
    if value != v:
        errors.append('%s has spaces at the start or end' % path)


def validate_spec(spec):
    e = []
    if not isinstance(spec, dict):
        return ['lesson must be a JSON object']
    for k in ('id', 'title', 'icon', 'subject', 'date', 'desc', 'subtitle', 'level', 'badge', 'closing'):
        if k not in spec:
            e.append('missing "%s"' % k)
    if e:
        return e
    if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', str(spec['id'])):
        e.append('id must be lowercase letters, digits and hyphens')
    if spec['subject'] not in SUBJECTS:
        e.append('subject must be one of: ' + ', '.join(SUBJECTS))
    try:
        dt.date.fromisoformat(spec['date'])
    except Exception:
        e.append('date must look like 2026-12-23')
    check_text(e, 'title', spec['title'], 3, 60)
    check_text(e, 'icon', spec['icon'], 1, 8)
    check_text(e, 'desc', spec['desc'], 20, 110)
    check_text(e, 'subtitle', spec['subtitle'], 10, 110)
    check_text(e, 'level', spec['level'], 3, 50)
    check_text(e, 'badge', spec['badge'], 3, 40)
    check_text(e, 'closing', spec['closing'], 10, 200)
    tags = spec.get('tags')
    if not (isinstance(tags, list) and 4 <= len(tags) <= 12):
        e.append('tags must be a list of 4 to 12 words')
    else:
        for i, t in enumerate(tags):
            check_text(e, 'tags[%d]' % i, t, 2, 30)
    for blk, lo, hi in (('intro', 40, 400), ('puzzle', 30, 350)):
        b = spec.get(blk)
        if not isinstance(b, dict):
            e.append('missing "%s"' % blk)
            continue
        check_text(e, blk + '.heading', b.get('heading'), 3, 50)
        check_text(e, blk + '.text', b.get('text'), lo, hi)
    pz = spec.get('puzzle') if isinstance(spec.get('puzzle'), dict) else {}
    check_text(e, 'puzzle.reveal', pz.get('reveal'), 30, 400)
    if 'visual' in spec:
        check_text(e, 'visual', spec['visual'], 2, 40)
    steps = spec.get('steps')
    if not (isinstance(steps, list) and len(steps) == 4):
        e.append('steps must have exactly 4 items (the 4th is the Year 4 stretch)')
    else:
        for i, st in enumerate(steps):
            if not isinstance(st, dict):
                e.append('steps[%d] must be an object' % i)
                continue
            check_text(e, 'steps[%d].heading' % i, st.get('heading'), 3, 50)
            check_text(e, 'steps[%d].text' % i, st.get('text'), 40, 520)
    words = spec.get('words')
    if not (isinstance(words, list) and len(words) == 4):
        e.append('words must have exactly 4 items')
    else:
        for i, w in enumerate(words):
            if not isinstance(w, dict):
                e.append('words[%d] must be an object' % i)
                continue
            check_text(e, 'words[%d].word' % i, w.get('word'), 2, 30)
            check_text(e, 'words[%d].meaning' % i, w.get('meaning'), 10, 140)
    think = spec.get('think')
    if not (isinstance(think, list) and len(think) == 3):
        e.append('think must have exactly 3 items (the 3rd is a stretch question)')
    else:
        for i, t in enumerate(think):
            if not isinstance(t, dict):
                e.append('think[%d] must be an object' % i)
                continue
            check_text(e, 'think[%d].q' % i, t.get('q'), 10, 240)
            check_text(e, 'think[%d].a' % i, t.get('a'), 5, 300)
    return e


def lesson_path(lesson_id):
    return os.path.join(DIR, lesson_id + '.json')


def meta_of(spec):
    return {k: spec[k] for k in ('id', 'title', 'icon', 'subject', 'date', 'desc')} | {'tags': spec['tags']}


def cmd_add(path):
    with open(path, encoding='utf-8') as f:
        spec = json.load(f)
    errors = validate_spec(spec)
    items = load_manifest()
    if not errors:
        if any(m['id'] == spec['id'] for m in items):
            errors.append('a lesson with id %s already exists' % spec['id'])
        if any(m['date'] == spec['date'] for m in items):
            errors.append('a lesson for %s already exists' % spec['date'])
        if spec['title'] in existing_titles(spec['subject']):
            errors.append('a %s lesson called "%s" already exists' % (spec['subject'], spec['title']))
    if errors:
        print('NOT ADDED. Fix these and run again:')
        for x in errors:
            print(' -', x)
        return 1
    os.makedirs(DIR, exist_ok=True)
    with open(lesson_path(spec['id']), 'w', encoding='utf-8') as f:
        json.dump(spec, f, ensure_ascii=False, indent=1)
        f.write('\n')
    items.append(meta_of(spec))
    save_manifest(items)
    print('Added %s (%s, %s). Manifest now lists %d lessons.' % (spec['id'], spec['subject'], spec['date'], len(items)))
    return 0


def cmd_validate():
    items = load_manifest()
    bad = 0
    seen = set()
    for m in items:
        p = lesson_path(m['id'])
        if m['id'] in seen:
            print('duplicate id', m['id'])
            bad += 1
        seen.add(m['id'])
        if not os.path.exists(p):
            print('missing file for', m['id'])
            bad += 1
            continue
        with open(p, encoding='utf-8') as f:
            spec = json.load(f)
        errs = validate_spec(spec)
        if spec.get('id') != m['id']:
            errs.append('id differs from manifest')
        if meta_of(spec) != m if not errs else False:
            errs.append('manifest entry differs from the lesson file')
        for x in errs:
            print(m['id'], '-', x)
        bad += bool(errs)
    files = {f[:-5] for f in os.listdir(DIR) if f.endswith('.json') and f != 'manifest.json'} if os.path.isdir(DIR) else set()
    for orphan in sorted(files - seen):
        print('file not in manifest:', orphan)
        bad += 1
    for x in load_scenarios():
        errs = validate_scenario(x)
        for m in errs:
            print('scenario', x.get('paper'), '-', m)
        bad += bool(errs)
    print('%d lessons checked, %d with problems' % (len(items), bad))
    return 1 if bad else 0


if __name__ == '__main__':
    cmds = {'next': lambda: cmd_next(), 'validate': lambda: cmd_validate(),
            'scenarios': lambda: cmd_scenarios(sys.argv[2]) if len(sys.argv) > 2 else (print(__doc__) or 2),
            'add': lambda: cmd_add(sys.argv[2]) if len(sys.argv) > 2 else (print(__doc__) or 2)}
    if len(sys.argv) < 2 or sys.argv[1] not in cmds:
        print(__doc__)
        sys.exit(2)
    sys.exit(cmds[sys.argv[1]]())
