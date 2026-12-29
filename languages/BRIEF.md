# Language course brief (read this before writing any lesson or exam)

Courses live in `languages/<lang>-<level>/` (languages: french, irish, german, spanish, latin; levels: a1, a2).
Each course has `course.json`, `lesson-01.json` to `lesson-30.json`, `exam.json` and an `OUTLINE.md` (the lesson plan).
Run `python3 languages_tool.py validate <course-id>` and fix every problem. Never write HTML, CSS or JavaScript, only JSON.
Study `languages/french-a1/lesson-01.json` to `lesson-03.json` first: they are the pattern. Match their quality and shape.

## Non-negotiables
- Reading and writing only. No speaking, listening, pronunciation or "say it aloud" tasks, and no audio. (Spelling notes about silent letters are fine.)
- Every fact and every form must be correct and checkable. If you are not certain, leave it out and pick another example. Never invent facts, culture notes, names or quotes. No copying from textbooks, websites or songs.
- English text: British English, no em dashes, no en dashes, no `<` or `>` characters. Straight apostrophes `'` only, also inside target-language words (j'aime, s'il vous plaît).
- Pupil: Alannah, Year 3 (age 7 to 8). Warm, concrete, short sentences, friendly. Poppy an Ulchabhán (an owl) is her guide but write her lines as plain text in `tip` and `intro`.
- CEFR: A1 means first words and simple sentences. A2 means everyday topics, short connected texts, past and future basics. Aim for the real A1 and A2 can-do level, in reading and writing.
- Each lesson takes 5 to 10 minutes. Reuse earlier vocabulary so the course spirals (at least 2 activities per lesson revisit earlier lessons).

## Lesson file shape
```
{ "id":"<course>-NN", "title":"3 to 60 chars", "icon":"one emoji", "goal":"you will learn to ...", "intro":"Poppy style opener, 1 to 2 sentences",
  "teach":[ {"heading":"...", "text":"markdown-lite, max 700 chars", "table":{"head":["French","English"],"rows":[["**word**","meaning"]]}, "tip":"optional short tip"} ],   (2 to 4 cards)
  "words":[ {"t":"target word or phrase","en":"English"} ],      (6 to 12 flashcards, the key new words)
  "activities":[ ... ],                                          (10 to 16 questions in total, counting items inside "read")
  "recap":"one line of what was learned" }
```
`**double asterisks**` make bold. `\n` makes a line break. No other markup.

## Activity types (all mark automatically; wrong answers repeat once at the end)
- `{"type":"choice","q":"...","opts":["a","b","c","d"],"a":0,"why":"..."}` 3 or 4 different options, `a` is the index of the right one. The engine shuffles them.
- `{"type":"type","q":"...","a":["accepted","other accepted"],"hint":"optional","why":"..."}` typed answer. List EVERY correct variant. Case and punctuation are ignored. A missing accent counts as "nearly" (half mark in the exam). Do not ask for answers that have many valid wordings unless you list them all. Prefer fill-the-gap and short translations with one clear answer.
- `{"type":"order","q":"...","words":["in","correct","order"],"extra":["optional","distractor"],"alt":[["other","valid","order"]],"why":"..."}` tap words to build a sentence. 2 to 9 words, up to 3 extras. Put punctuation into the words or leave it out. `alt` only for genuinely valid alternative orders using exactly the same words.
- `{"type":"match","q":"...","pairs":[["left","right"],...]}` 3 to 6 pairs, all different. (why optional in lessons.)
- `{"type":"sort","q":"...","groups":["A","B"],"items":[["word",0],["word",1]],"why":"..."}` 2 or 3 groups, 4 to 8 items, every group used.
- `{"type":"read","passage":"short text","items":[ {choice or type items} ]}` 2 to 5 questions about a passage that is written in the target language (give a small English glossary line in brackets for unavoidable new words).
- `{"type":"write","q":"...","model":"model answer","checks":["self check 1","self check 2"]}` free writing, self-checked against a model. Lessons only, never in exams.

Every lesson needs: at least 4 different activity types, at least 4 writing activities (type, order or write), at least 3 reading activities (choice, match, sort, read), and one `write` task near the end. From lesson 4 onward include one `read` passage. Make wrong options plausible, not silly. Use real words the learner has met.

## Exam file shape (`exam.json`)
```
{ "title":"French A1 Test", "version":1, "mins":35, "pass":50,
  "sections":[ {"title":"Part 1: Reading", "note":"optional instructions", "items":[ ... ]}, ... ] }
```
36 to 50 questions in total (each is worth 1 mark; match and sort give part marks). Use choice, type, order, match, sort and read (never write). Every question needs `why`, `topic` (a short topic name such as "Numbers"), and `lesson` (the lesson number 1 to 30 where it was taught). On a `read` item put `topic` and `lesson` on the passage item. At least 30% reading and 30% writing questions. Cover at least 75% of the lessons and at least 6 topics. Questions must be new (not copied from the lessons) and unambiguous, because the report will show exactly what the answer should have been. Include some questions that mix topics. Order the exam from easier to harder inside each part. 60 percent of marks is a clear pass of A1, so pitch accordingly.

## Style of the exam report (automatic, you do not write it)
It shows score, Reading and Writing split, topic table, spelling slips, lessons to replay and every question with the correct answer and the `why`. So write a `why` that teaches: one short sentence stating the rule or the translation.
