#!/usr/bin/env python3
"""Tools for the Weekly Challenge: 4 new sets of 10 maths questions every 3 weeks, one set used per week.

  python3 weekly_challenges.py next             is a batch due, how many weeks are stocked, names to avoid
  python3 weekly_challenges.py add FILE.json    check 4 new sets and give each the next free week
  python3 weekly_challenges.py validate         check weekly-challenges.json

FILE.json is a list of 4 sets: {"name": "Zoo Visit", "icon": "one emoji", "questions": [10 of
{"q": "...", "a": "12", "check": "4*3", "topic": "Multiplication"}]}.
Questions 1 to 3 are easy warm-ups (topic "Warm-up", answer 10 or less). Questions 4 to 10 get steadily harder.
Answers are whole numbers (the app has a number pad). "check" is the sum that gives the answer.
British English, no em dashes, Year 3 with a Year 4 stretch, and no question used before.
"""
import ast
import datetime as dt
import json
import operator
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(ROOT, 'weekly-challenges.json')
EPOCH = dt.date(2024, 12, 2)  # same as WC_EPOCH in index.html
SETS_PER_BATCH = 4
DAYS_BETWEEN_BATCHES = 20  # a Friday run: 22 January 2027, then every third Friday
OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}


def today():
    return dt.datetime.now(dt.timezone.utc).date()


def week_of(day):
    return (day - EPOCH).days // 7


def load():
    if not os.path.exists(FILE):
        return []
    with open(FILE, encoding='utf-8') as f:
        return json.load(f)


def work_out(expr):
    def walk(n):
        if isinstance(n, ast.Constant) and type(n.value) in (int, float):
            return n.value
        if isinstance(n, ast.BinOp) and type(n.op) in OPS:
            return OPS[type(n.op)](walk(n.left), walk(n.right))
        raise ValueError(expr)
    return walk(ast.parse(expr, mode='eval').body)


def norm(q):
    return ' '.join(str(q).lower().split())


def used_questions(sets):
    with open(os.path.join(ROOT, 'index.html'), encoding='utf-8') as f:
        s = f.read()
    block = s[s.index('var WEEKLY_CHALLENGES = ['):s.index('function wcGetQuestionSet')]
    built_in = re.findall(r"(?:\{q:|\[)'((?:[^'\\]|\\.)*)'", block)
    return {norm(q) for q in built_in} | {norm(x['q']) for st in sets for x in st['questions']}


def check_set(st, used):
    e = []
    if not isinstance(st, dict):
        return ['each set must be a JSON object']
    if not (isinstance(st.get('name'), str) and 3 <= len(st['name']) <= 30):
        e.append('name must be 3 to 30 characters')
    if not (isinstance(st.get('icon'), str) and 1 <= len(st['icon']) <= 8):
        e.append('icon must be one emoji')
    qs = st.get('questions')
    if not (isinstance(qs, list) and len(qs) == 10):
        return e + ['there must be exactly 10 questions']
    for i, x in enumerate(qs):
        w = 'question %d' % (i + 1)
        if not isinstance(x, dict) or not all(isinstance(x.get(k), str) and x[k] for k in ('q', 'a', 'check', 'topic')):
            e.append(w + ' needs q, a, check and topic, all as text')
            continue
        if not 15 <= len(x['q']) <= 200 or re.search('[<>\u2014]', x['q']):
            e.append(w + ': 15 to 200 characters, no < > or em dash')
        if not re.fullmatch(r'\d{1,8}', x['a']):
            e.append(w + ': answer must be a whole number')
            continue
        try:
            if abs(work_out(x['check']) - int(x['a'])) > 1e-9:
                e.append('%s: %s does not equal %s' % (w, x['check'], x['a']))
        except Exception:
            e.append(w + ': check must be a plain sum using + - * / and brackets')
        if i < 3 and (x['topic'] != 'Warm-up' or int(x['a']) > 10):
            e.append(w + ' must be a Warm-up with an answer of 10 or less')
        if norm(x['q']) in used:
            e.append(w + ' has been used before')
        used.add(norm(x['q']))
    return e


def cmd_next():
    sets, now = load(), today()
    last = max((s['added'] for s in sets), default=None)
    due = last is None or (now - dt.date.fromisoformat(last)).days >= DAYS_BETWEEN_BATCHES
    print(json.dumps({'skip': not due, 'last_batch': last, 'sets_to_write': SETS_PER_BATCH,
                      'fresh_weeks_in_stock': sum(s['week'] > week_of(now) for s in sets),
                      'names_to_avoid': [s['name'] for s in sets]}, indent=1))
    return 0


def report(errors):
    print('NOT OK. Fix these and run again:')
    for m in errors:
        print(' -', m)
    return 1


def cmd_add(path):
    with open(path, encoding='utf-8') as f:
        new = json.load(f)
    sets = load()
    if not (isinstance(new, list) and len(new) == SETS_PER_BATCH):
        return report(['the file must be a list of %d sets' % SETS_PER_BATCH])
    used, names, errors = used_questions(sets), {s['name'].lower() for s in sets}, []
    for i, st in enumerate(new):
        errs = check_set(st, used)
        if not errs and st['name'].lower() in names:
            errs = ['name "%s" is already used' % st['name']]
        if not errs:
            names.add(st['name'].lower())
        errors += ['set %d: %s' % (i + 1, m) for m in errs]
    if errors:
        return report(errors)
    week = max([s['week'] for s in sets] + [week_of(today())])
    for st in new:
        week += 1
        sets.append({'week': week, 'added': today().isoformat(), 'name': st['name'], 'icon': st['icon'],
                     'questions': st['questions']})
        print('%s: week starting %s' % (st['name'], EPOCH + dt.timedelta(weeks=week)))
    with open(FILE, 'w', encoding='utf-8') as f:
        json.dump(sets, f, ensure_ascii=False, indent=1)
        f.write('\n')
    return 0


def cmd_validate():
    sets = load()
    used, errors = used_questions([]), []
    for st in sets:
        errors += ['%s: %s' % (st.get('name'), m) for m in check_set(st, used)]
    weeks = [s['week'] for s in sets]
    if len(weeks) != len(set(weeks)):
        errors.append('two sets share a week')
    if errors:
        return report(errors)
    print('%d sets checked, 0 problems' % len(sets))
    return 0


if __name__ == '__main__':
    if len(sys.argv) == 2 and sys.argv[1] == 'next':
        sys.exit(cmd_next())
    if len(sys.argv) == 2 and sys.argv[1] == 'validate':
        sys.exit(cmd_validate())
    if len(sys.argv) == 3 and sys.argv[1] == 'add':
        sys.exit(cmd_add(sys.argv[2]))
    print(__doc__)
    sys.exit(2)
