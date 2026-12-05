import {
  vocabulary,
  readings,
  listenings,
  dictations,
  speakingPrompts,
  writingPrompts,
} from './content';
import { evidenceLine, listeningSchema, wordSchema, questionSchema } from './schema';
import { topics, topicVi } from '../i18n';
import { topicSectionFor, topicSections } from './topicSections';
test('expanded catalog has translated topics, complete IT entries and stable original IDs', () => {
  expect(vocabulary).toHaveLength(5124);
  // The phrasal verbs (their own test below) are left out of the original catalog's counts.
  expect(
    vocabulary.filter(
      (word) =>
        !word.topic.startsWith('IT:') &&
        word.topic !== 'Exam: Phrasal verbs' &&
        !word.topic.startsWith('Writing: ') &&
        !word.topic.startsWith('Synonyms: ') &&
        !word.topic.startsWith('VSTEP: ') &&
        !word.topic.startsWith('IELTS: ') &&
        !word.topic.startsWith('Phrasal: ') &&
        !word.id.startsWith('v-verb-'),
    ),
  ).toHaveLength(1860);
  expect(new Set(vocabulary.map((word) => word.topic)).size).toBe(139);
  for (const topic of topics) {
    expect(topicVi[topic]).toBeTruthy();
    expect(vocabulary.some((word) => word.topic === topic)).toBe(true);
  }
  const itTopics = topics.filter((topic) => topic.startsWith('IT:'));
  expect(itTopics).toHaveLength(8);
  for (const topic of itTopics) {
    const words = vocabulary.filter((word) => word.topic === topic);
    expect(words).toHaveLength(topic.includes('Devices') || topic.includes('Cloud') ? 20 : 30);
    expect(words.filter((word) => word.id.startsWith('v-it-'))).toHaveLength(20);
    for (const word of words.filter((entry) => !entry.id.startsWith('v-it-'))) {
      expect(word.ipa).toMatch(/^\/.+\/$/);
      expect(word.examples[0].toLowerCase()).toContain(word.word.toLowerCase());
    }
  }
  expect(vocabulary.find((word) => word.id === 'v-1-1')?.word).toBe('routine');
  expect(vocabulary.filter((word) => /^v-\d+-\d+$/.test(word.id))).toHaveLength(160);
  expect(vocabulary.filter((word) => word.id.startsWith('v-extra-'))).toHaveLength(80);
});
test('original vocabulary meets quantity, topic and schema requirements', () => {
  expect(vocabulary.length).toBeGreaterThanOrEqual(1500);
  // A headword repeats only as another word class (may the verb beside May the month).
  expect(new Set(vocabulary.map((w) => `${w.word.trim().toLowerCase()}|${w.pos}`)).size).toBe(
    vocabulary.length,
  );
  expect(vocabulary.every((w) => ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(w.level))).toBe(
    true,
  );
  expect(vocabulary.filter((word) => word.level === 'A1').length).toBeGreaterThanOrEqual(900);
});

test('common expansion contains complete, original examples and registered topics', () => {
  const common = vocabulary.filter((word) => word.id.startsWith('v-common-'));
  expect(common).toHaveLength(1440);
  expect(new Set(common.map((word) => word.examples[0])).size).toBe(common.length);
  for (const word of common) {
    expect(topics).toContain(word.topic);
    expect(word.meaning).not.toContain('\uFFFD');
    expect(word.meaning.trim().length).toBeGreaterThan(1);
    expect(word.definition.split(/\s+/).length).toBeGreaterThanOrEqual(2);
    expect(word.examples[0].toLowerCase()).toContain(word.word.toLowerCase());
    expect(word.examples[0].split(/\s+/).length).toBeGreaterThanOrEqual(4);
    expect([
      'noun',
      'verb',
      'adjective',
      'adverb',
      'pronoun',
      'preposition',
      'conjunction',
      'number',
    ]).toContain(word.pos);
    expect(word.ipa).toBe(''); // New transcriptions await editorial review, rather than being invented.
  }
});
test('all original content meets counts and has unique IDs and valid answer choices', () => {
  expect(listenings.length).toBeGreaterThanOrEqual(6);
  expect(dictations.length).toBeGreaterThanOrEqual(10);
  expect(speakingPrompts.filter((p) => p.mode === 'read').length).toBeGreaterThanOrEqual(8);
  expect(speakingPrompts.filter((p) => p.mode === 'talk').length).toBeGreaterThanOrEqual(8);
  expect(writingPrompts.length).toBeGreaterThanOrEqual(10);
  for (const p of writingPrompts) {
    expect(p.questions, p.id).toHaveLength(4);
    for (const q of p.questions!) expect(q, p.id).toMatch(/^[A-Z].*\?$/);
    expect(new Set(p.questions).size, p.id).toBe(4);
  }
  // B1 to C2 follow the VSTEP paper: half email replies (120+ words), half essays (250+ words).
  for (const level of ['B1', 'B2', 'C1', 'C2'] as const) {
    const tasks = writingPrompts.filter((p) => p.level === level);
    expect(tasks.filter((p) => p.exam === 'vstep1')).toHaveLength(25);
    expect(tasks.filter((p) => p.exam === 'vstep2')).toHaveLength(25);
  }
  for (const p of writingPrompts.filter((p) => p.exam)) {
    expect(p.source!.trim(), p.id).not.toBe('');
    if (p.exam === 'vstep1') {
      expect(p.minWords, p.id).toBe(120);
      expect(p.context, p.id).toMatch(/Read part of the email below\.$/);
      expect(p.source, p.id).toMatch(/\?/);
    } else {
      expect(p.minWords, p.id).toBe(250);
      expect(p.context, p.id).toMatch(/^Read the following text from an article about .+\.$/);
      expect(p.prompt, p.id).toMatch(
        /^Write an essay to an educated reader.*examples to support your answer\.$/,
      );
    }
  }
  expect(writingPrompts.filter((p) => ['A1', 'A2'].includes(p.level) && p.exam)).toEqual([]);
  for (const list of [
    vocabulary,
    readings,
    listenings,
    dictations,
    speakingPrompts,
    writingPrompts,
  ])
    expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  for (const lesson of [...readings, ...listenings])
    for (const q of lesson.questions) {
      if (q.type === 'choice') expect(q.options).toEqual(expect.arrayContaining(q.answers));
      if (q.type === 'tfng') expect(['True', 'False', 'Not Given']).toContain(q.answers[0]);
    }
  for (const lesson of listenings)
    for (const q of lesson.questions)
      expect(lesson.lines.map((l) => l.text).join(' ')).toContain(q.evidence);
  // Listening is all multiple choice: four distinct options, and the right one is not always first.
  const listeningChoices = listenings.flatMap((lesson) => lesson.questions);
  for (const q of listeningChoices) {
    expect(q.type, q.id).toBe('choice');
    expect(new Set(q.options?.map((o) => o.toLowerCase())).size, q.id).toBe(4);
  }
  const positions = new Set(listeningChoices.map((q) => q.options?.indexOf(q.answers[0])));
  expect(positions).toEqual(new Set([0, 1, 2, 3]));
  expect(wordSchema.safeParse({ ...vocabulary[0], level: 'D2' }).success).toBe(false);
  expect(questionSchema.safeParse({ id: 'bad' }).success).toBe(false);
});
test('every listening lesson casts its speakers by gender and keeps each answer on one line', () => {
  let female = 0;
  let mixed = 0;
  for (const lesson of listenings) {
    const spoken = [...new Set(lesson.lines.map((l) => l.speaker))];
    // Everyone who speaks, once each, in the order they first speak.
    expect(
      lesson.speakers?.map((s) => s.name),
      lesson.id,
    ).toEqual(spoken);
    female += lesson.speakers!.filter((s) => s.gender === 'female').length;
    if (new Set(lesson.speakers!.map((s) => s.gender)).size > 1) mixed++;
    // The transcript bolds each answer on its own line after the check, from the stored quote.
    for (const q of lesson.questions)
      expect(evidenceLine(lesson.lines, q.evidence), `${lesson.id} ${q.id}`).toBeGreaterThanOrEqual(
        0,
      );
  }
  const voices = listenings.reduce((n, l) => n + l.speakers!.length, 0);
  expect(female / voices).toBeGreaterThan(0.4);
  expect(female / voices).toBeLessThan(0.6);
  expect(mixed).toBeGreaterThan(listenings.length / 2);

  // The schema refuses a cast that does not match the lines, and a quote that spans two lines.
  const lesson = listenings.find((l) => l.speakers!.length === 2)!;
  const [a, b] = lesson.speakers!;
  const issues = (change: Partial<typeof lesson>) =>
    (listeningSchema.safeParse({ ...lesson, ...change }).error?.issues ?? []).map((i) => i.message);
  expect(issues({})).toEqual([]);
  expect(issues({ speakers: undefined })).toEqual([]);
  expect(issues({ speakers: [a] })).toEqual([
    'The speakers must be exactly the people in the lines',
  ]);
  expect(issues({ speakers: [a, b, a] })).toContain('Each speaker is listed once');
  expect(
    listeningSchema.safeParse({ ...lesson, speakers: [{ ...a, gender: 'child' }, b] }).success,
  ).toBe(false);
  const spanning = `${lesson.lines[0].text} ${lesson.lines[1].text}`;
  expect(
    issues({
      questions: lesson.questions.map((q, i) => (i === 1 ? { ...q, evidence: spanning } : q)),
    }),
  ).toEqual(['The evidence must be copied exactly from one line of the transcript']);
});
test('reading passages have 150–350 words, five multiple-choice questions, exact evidence and a translation', () => {
  expect(readings.length).toBeGreaterThanOrEqual(6);
  for (const r of readings) {
    const count = r.text.split(/\s+/).length;
    expect(count).toBeGreaterThanOrEqual(150);
    expect(count).toBeLessThanOrEqual(350);
    expect(r.questions).toHaveLength(5);
    for (const q of r.questions) expect(r.text).toContain(q.evidence);
  }
  // Reading is all multiple choice: four distinct options, and the right one is not always first.
  const readingChoices = readings.flatMap((r) => r.questions);
  for (const q of readingChoices) {
    expect(q.type, q.id).toBe('choice');
    expect(new Set(q.options?.map((o) => o.toLowerCase())).size, q.id).toBe(4);
  }
  // Every passage has a Vietnamese translation with the same paragraphs, shown after checking.
  for (const r of readings) {
    const paragraphs = (text: string) => text.split(/\n\s*\n/).filter((p) => p.trim()).length;
    expect(r.translation?.trim(), r.id).toBeTruthy();
    expect(r.translation, r.id).toMatch(
      /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i,
    );
    expect(paragraphs(r.translation!), r.id).toBe(paragraphs(r.text));
  }
  const positions = new Set(readingChoices.map((q) => q.options?.indexOf(q.answers[0])));
  expect(positions).toEqual(new Set([0, 1, 2, 3]));
});

test('advanced vocabulary covers B2 and C1 across six learning topics', () => {
  const catalog = vocabulary.filter(
    (word) =>
      word.topic !== 'Exam: Phrasal verbs' &&
      !word.topic.startsWith('Writing: ') &&
      !word.topic.startsWith('Synonyms: ') &&
      !word.topic.startsWith('VSTEP: ') &&
      !word.topic.startsWith('IELTS: ') &&
      !word.topic.startsWith('Phrasal: ') &&
      !word.id.startsWith('v-verb-'),
  );
  expect(catalog.filter((word) => word.level === 'B1')).toHaveLength(174);
  expect(catalog.filter((word) => word.level === 'B2')).toHaveLength(306);
  expect(catalog.filter((word) => word.level === 'C1')).toHaveLength(180);
  expect(catalog.filter((word) => word.level === 'C2')).toHaveLength(40);
  for (const topic of [
    'Work',
    'Education',
    'Environment',
    'Technology',
    'Communication',
    'Ideas and relationships',
  ]) {
    for (const level of ['B2', 'C1']) {
      const words = vocabulary.filter((word) => word.topic === topic && word.level === level);
      expect(words.length).toBeGreaterThanOrEqual(10);
      for (const word of words) expect(wordSchema.safeParse(word).success).toBe(true);
    }
  }
});

test('specialist and exam additions have complete, distinct content and compact registered sections', () => {
  const extended = vocabulary.filter((word) => word.id.startsWith('v-extended-'));
  expect(extended).toHaveLength(240);
  expect(new Set(extended.map((word) => word.topic)).size).toBe(12);
  expect(new Set(extended.map((word) => word.examples[0])).size).toBe(240);
  expect(new Set(extended.map((word) => word.definition)).size).toBe(240);
  expect(new Set(topicSections.flatMap((section) => [...section.topics]))).toEqual(new Set(topics));
  for (const topic of new Set(extended.map((word) => word.topic))) {
    const entries = extended.filter((word) => word.topic === topic);
    expect(entries).toHaveLength(20);
    expect(topicSectionFor(topic)).toBe(topic.startsWith('Exam:') ? 'exam' : 'specialist');
    expect(
      entries.filter((word) => word.level === (topic.startsWith('Exam:') ? 'C2' : 'B2')),
    ).toHaveLength(10);
    expect(entries.filter((word) => word.level === 'C1')).toHaveLength(10);
  }
  for (const word of extended) {
    expect(wordSchema.safeParse(word).success).toBe(true);
    expect(word.examples[0].toLowerCase()).toContain(word.word.toLowerCase());
    expect(word.examples[0].split(/\s+/).length).toBeGreaterThanOrEqual(5);
    expect(word.definition.split(/\s+/).length).toBeGreaterThanOrEqual(4);
    expect(word.ipa).toBe('');
  }
  expect(vocabulary[0].id).toBe('v-1-1');
  expect(vocabulary[1680].id).toBe(extended[0].id);
});

test('new IT terms cover eight practical domains with distinct examples and stable appended IDs', () => {
  const added = vocabulary.filter((word) => word.id.startsWith('v-it-'));
  expect(added).toHaveLength(160);
  expect(new Set(added.map((word) => word.topic)).size).toBe(8);
  expect(added.filter((word) => word.level === 'B1')).toHaveLength(80);
  expect(added.filter((word) => word.level === 'B2')).toHaveLength(80);
  expect(new Set(added.map((word) => word.examples[0])).size).toBe(160);
  expect(new Set(added.map((word) => word.definition)).size).toBe(160);
  for (const topic of new Set(added.map((word) => word.topic))) {
    expect(added.filter((word) => word.topic === topic)).toHaveLength(20);
    expect(topicSectionFor(topic)).toBe('specialist');
  }
  for (const word of added) {
    expect(wordSchema.safeParse(word).success).toBe(true);
    expect(word.meaning.trim().length).toBeGreaterThan(3);
    expect(word.definition.split(/\s+/).length).toBeGreaterThanOrEqual(5);
    expect(word.examples[0].toLowerCase()).toContain(word.word.toLowerCase());
    expect(word.examples[0].split(/\s+/).length).toBeGreaterThanOrEqual(6);
    expect(word.ipa).toBe('');
  }
  expect(vocabulary[1920].id).toBe(added[0].id);
});

test('the phrasal verbs are complete, in their own exam topic and shown in context', () => {
  const phrasal = vocabulary.filter((word) => word.topic === 'Exam: Phrasal verbs');
  expect(phrasal).toHaveLength(200);
  expect(topicSectionFor('Exam: Phrasal verbs')).toBe('exam');
  expect(topicVi['Exam: Phrasal verbs']).toBe('Ôn thi: Cụm động từ');
  for (const word of phrasal) {
    expect(word.id).toMatch(/^v-pv-[a-z-]+$/);
    expect(word.pos).toBe('phrasal verb');
    expect(word.word).toMatch(/^[a-z]+( [a-z]+)+$/);
    expect(word.examples[0].toLowerCase()).toContain(word.word);
    expect(word.ipa).toBe('');
  }
  // Easiest first, so the 20-word clusters climb in level.
  const order = phrasal.map((word) => ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].indexOf(word.level));
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

test('the VSTEP word list adds 250 new headwords in 8 topics of its own section', () => {
  const vstep = vocabulary.filter((word) => word.topic.startsWith('VSTEP: '));
  expect(vstep).toHaveLength(250);
  expect(new Set(vstep.map((word) => word.topic)).size).toBe(8);
  const bare = (w: string) =>
    w
      .toLowerCase()
      .replace(/^(a|an|the|to)\s+/, '')
      .replace(/-/g, ' ');
  const others = new Set(
    vocabulary.filter((word) => !word.topic.startsWith('VSTEP: ')).map((word) => bare(word.word)),
  );
  for (const word of vstep) {
    expect(topicSectionFor(word.topic), word.word).toBe('vstep');
    expect(topicVi[word.topic], word.topic).toMatch(/^VSTEP: /);
    expect(others.has(bare(word.word)), word.word).toBe(false);
    expect(word.examples[0].toLowerCase(), word.word).toContain(word.word.toLowerCase());
    expect(['A2', 'B1', 'B2', 'C1']).toContain(word.level);
  }
  expect(new Set(vstep.map((word) => bare(word.word))).size).toBe(250);
});

test('the IELTS Writing collocations fill 25 themed topics in their own section, each headword once', () => {
  const writing = vocabulary.filter((word) => word.topic.startsWith('Writing: '));
  expect(writing).toHaveLength(1615);
  expect(new Set(writing.map((word) => word.topic)).size).toBe(25);
  for (const word of writing) {
    expect(topicSectionFor(word.topic)).toBe('writing');
    expect(topicVi[word.topic]).toMatch(/^Collocation: /);
    expect(word.id).toMatch(/^v-col-[a-z-]+$/);
    expect(word.pos).toBe(word.word.includes(' ') ? 'collocation' : 'noun');
    expect(word.examples[0].toLowerCase()).toContain(word.word.toLowerCase());
    expect(word.ipa).toBe('');
  }
  // No headword repeats another entry anywhere in the English vocabulary.
  const bare = (w: string) => w.toLowerCase().replace(/^(a|an|the) /, '');
  const counts = new Map<string, number>();
  for (const word of vocabulary)
    counts.set(bare(word.word), (counts.get(bare(word.word)) ?? 0) + 1);
  expect(writing.filter((word) => counts.get(bare(word.word))! > 1)).toEqual([]);
});

test('the IELTS Collocations (Topics 31–45) fill 15 themed topics with British IPA and unique headwords', () => {
  const ielts = vocabulary.filter((word) => word.topic.startsWith('IELTS: '));
  expect(ielts).toHaveLength(200);
  expect(new Set(ielts.map((word) => word.topic)).size).toBe(15);
  const bare = (w: string) => w.toLowerCase().replace(/^(a|an|the) /, '');
  const counts = new Map<string, number>();
  for (const word of vocabulary)
    counts.set(bare(word.word), (counts.get(bare(word.word)) ?? 0) + 1);
  for (const word of ielts) {
    expect(topicSectionFor(word.topic), word.word).toBe('ielts');
    expect(topicVi[word.topic], word.topic).toMatch(/^IELTS \d+: /);
    expect(word.id).toMatch(/^v-ielts-[a-z-]+$/);
    expect(word.pos).toBe('collocation');
    expect(word.ipa).toMatch(/^\/.+\/$/);
    expect(word.examples[0].toLowerCase(), word.word).toContain(word.word.toLowerCase());
    expect(word.definition.split(/\s+/).length).toBeGreaterThanOrEqual(4);
    expect(counts.get(bare(word.word))).toBe(1);
  }
});

test('the IELTS Phrasal Verbs (Topics 01–30) fill 30 themed topics with British IPA and unique headwords', () => {
  const phrasal = vocabulary.filter((word) => word.topic.startsWith('Phrasal: '));
  expect(phrasal).toHaveLength(301);
  expect(new Set(phrasal.map((word) => word.topic)).size).toBe(30);
  const bare = (w: string) => w.toLowerCase().replace(/^(a|an|the) /, '');
  const counts = new Map<string, number>();
  for (const word of vocabulary)
    counts.set(bare(word.word), (counts.get(bare(word.word)) ?? 0) + 1);
  for (const word of phrasal) {
    expect(topicSectionFor(word.topic), word.word).toBe('phrasal');
    expect(topicVi[word.topic], word.topic).toMatch(/^Phrasal \d+: /);
    expect(word.id).toMatch(/^v-ielts-pv-[a-z-]+$/);
    expect(word.pos).toBe('phrasal verb');
    expect(word.ipa).toMatch(/^\/.+\/$/);
    expect(word.examples[0].toLowerCase(), word.word).toContain(word.word.toLowerCase());
    expect(word.definition.split(/\s+/).length).toBeGreaterThanOrEqual(4);
    expect(counts.get(bare(word.word))).toBe(1);
  }
});

test('the added common verbs join Everyday verbs with their IPA and repeat a headword only for a new verb sense', () => {
  const verbs = vocabulary.filter((word) => word.id.startsWith('v-verb-'));
  expect(verbs).toHaveLength(61);
  for (const word of verbs) {
    expect(word.topic).toBe('Everyday verbs');
    expect(word.ipa).toMatch(/^\/.+\/$/);
    expect(['verb', 'modal verb']).toContain(word.pos);
    expect(word.examples[0].toLowerCase()).toContain(word.word);
  }
  expect(vocabulary.filter((word) => word.topic === 'Everyday verbs')).toHaveLength(261);
  const repeated = verbs.filter((verb) =>
    vocabulary.some((w) => w.word.toLowerCase() === verb.word && w.id !== verb.id),
  );
  expect(repeated.map((w) => w.word).sort()).toEqual(['account', 'correct', 'mark', 'may']);
  for (const verb of repeated)
    expect(
      vocabulary
        .filter((w) => w.word.toLowerCase() === verb.word && w.id !== verb.id)
        .every((w) => !w.pos.includes('verb')),
    ).toBe(true);
});

test('the advanced synonyms fill 11 topics in their own section, each word new to the project', () => {
  const synonyms = vocabulary.filter((word) => word.topic.startsWith('Synonyms: '));
  expect(synonyms).toHaveLength(417);
  expect(new Set(synonyms.map((word) => word.topic)).size).toBe(11);
  const bare = (w: string) => w.toLowerCase().replace(/^(a|an|the) /, '');
  const counts = new Map<string, number>();
  for (const word of vocabulary)
    counts.set(bare(word.word), (counts.get(bare(word.word)) ?? 0) + 1);
  for (const word of synonyms) {
    expect(topicSectionFor(word.topic)).toBe('synonyms');
    expect(topicVi[word.topic]).toMatch(/^Đồng nghĩa: /);
    expect(word.id).toMatch(/^v-syn-[a-z-]+$/);
    expect(word.examples[0].toLowerCase()).toContain(word.word.toLowerCase());
    expect(counts.get(bare(word.word))).toBe(1);
  }
  expect(synonyms.find((word) => word.word === 'huge')?.definition).toMatch(/a synonym of big$/);
});
