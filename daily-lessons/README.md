# Daily lessons

One new lesson is added every day at 23:01 GMT. It is released for the next day. Each day covers a different subject,
so every subject gets a new lesson every 15 days.

## How it works

- A lesson is one JSON file here, `<id>.json`, plus an entry in `manifest.json`.
- The app (`index.html`) reads `manifest.json` to list the lessons in "Learning Takes Place Here" and fetches the
  lesson file when it is opened. It draws the five usual screens itself. **Never write HTML, CSS or JavaScript.**
- Use `daily_lessons.py` (in the repo root) for everything. It chooses the subject and date, checks the lesson and
  updates the manifest, so the manifest is never edited by hand.

## Steps for the nightly job

1. `python3 daily_lessons.py next` shows the subject, release date, id to use and the existing titles for that
   subject. If it says `"skip": true`, stop: today's lesson already exists. Do nothing else.
2. Write the lesson as JSON (shape below) to a temporary file outside the repo, for example `/tmp/lesson.json`.
3. `python3 daily_lessons.py add /tmp/lesson.json`. If it lists problems, fix them and run it again.
4. `python3 daily_lessons.py validate` must report 0 problems.
5. On a Thinking day (`next` shows `also_add_test_scenarios`), also write 5 test scenarios (see below) to a file outside
   the repo, run `python3 daily_lessons.py scenarios /tmp/scenarios.json`, then `validate` again.
6. Commit only the new `daily-lessons/<id>.json`, `daily-lessons/manifest.json` and, on Thinking days,
   `thinking-scenarios.json`, then push to `main`.

Subject order (fixed): Science, Maths, English, Humanities, Computing, French, Music, 11+, Decisions, PE, Plants,
Spellings, Thinking, African Animals, County Clare & Ireland.

## Thinking test scenarios

A list of 5 objects, each with `topic`, `question`, `answer` and `notes`:

```json
[{"topic": "The Title", "question": "Part A: ... Part B: ... Part C: ... Part D: Which ...? A) ... B) ... C) ... D) ...",
  "answer": "B", "notes": "The skill being practised"}]
```

Part A sets the scene, B adds what happens, C adds a new fact, D asks one question with one clearly best answer.
The answer must follow from Parts A to C. Vary the answer letter. Use new situations, not reworded old ones, and avoid
every title in `existing_scenario_topics_to_avoid`. The style rules below apply.

## Lesson shape

```json
{
 "id": "science-2026-12-23",
 "title": "Short title (3 to 60 characters)",
 "icon": "one emoji",
 "subject": "Science",
 "date": "2026-12-23",
 "desc": "One line for the library card (20 to 110 characters)",
 "subtitle": "One line under the title in the lesson header",
 "level": "Year 3 (stretch: Year 4)",
 "badge": "Daily lesson",
 "tags": ["4 to 12", "lowercase", "search", "words"],
 "visual": "optional: 2 or 3 emoji shown on the first screen",
 "intro":  {"heading": "...", "text": "Hook and what the child will learn (40 to 400 characters)"},
 "puzzle": {"heading": "A first puzzle", "text": "A question to think about first", "reveal": "The answer, shown on tap"},
 "steps": [
  {"heading": "1. ...", "text": "40 to 520 characters"},
  {"heading": "2. ...", "text": "..."},
  {"heading": "3. ...", "text": "..."},
  {"heading": "4. ...", "text": "The Year 4 stretch step"}
 ],
 "words": [{"word": "...", "meaning": "..."}, "exactly 4 of these"],
 "think": [{"q": "...", "a": "..."}, {"q": "...", "a": "..."}, {"q": "Stretch: ...", "a": "..."}],
 "closing": "One friendly closing line, e.g. Time to try the Science questions!"
}
```

`**double asterisks**` make a word bold (use for the key words). Plain text otherwise. No `<` or `>` characters.

## Style

- The reader is Alannah, Year 3, with Year 4 stretch. Warm, curious, short sentences, concrete examples she can picture.
- British English. No em dashes. Do not use the phrasing "it is not X, it is Y" for effect; just say the thing.
- Every fact must be correct and checkable. If you are unsure of a fact, choose a different topic. Do not invent names,
  dates, statistics or quotes. Do not copy text from books, websites or songs.
- The first puzzle should be answerable by thinking, not guessing. The three think questions go from easy to stretch.
- A new topic each time. Never repeat or closely overlap a title from `existing_titles_to_avoid`.
- Match the existing lessons: explain the idea, give an example, then a question. Aim for a lesson that takes 5 to 8 minutes.

Subject notes:

- Science, Maths, English, Humanities, Computing, French, Music: Year 3 national curriculum topics with a Year 4 stretch.
- 11+: a technique for verbal, non-verbal or numerical reasoning, with a worked example.
- Decisions: weighing up choices, fairness, consequences, kindness. Never preachy.
- PE: a sport, skill or healthy habit, with something she can try.
- Plants: plants in general. Roots, stems, seeds, flowers, trees, how plants grow and spread, crops and garden plants, leaves and why they change colour. Use UK plants where possible. Vary the topic each time and avoid plant topics already taught in Science.
- Spellings: one spelling pattern or rule with example words and a memory trick.
- Thinking: reasoning, patterns, puzzles, spotting what matters in a story.
- African Animals: one animal or habitat, with real facts about how it lives.
- County Clare & Ireland: geography, nature, history or culture of Clare and Ireland. Irish words need to be spelt correctly.
