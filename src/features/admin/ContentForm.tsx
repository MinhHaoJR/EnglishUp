import { useState } from 'react';
import type { ZodIssue } from 'zod';
import { useBi, topicVi } from '../../i18n';
import SkillIcon from '../../components/SkillIcon';
import {
  levelSchema,
  quizCategories,
  roadmapSkillLabels,
  roadmapSkills,
  type RoadmapSkill,
  structureGroups,
  type QuizCategory,
  type StructureGroup,
  guideCategories,
} from '../../data/schema';
import { topicSections } from '../../data/topicSections';
import { contentKinds, type ContentKind } from '../../services/content';
import { groupLabels } from '../grammar/Grammar';

type Item = { id: string } & Record<string, unknown>;
type Value = Record<string, unknown>;
type Label = [string, string];

/**
 * One form field. `key` is a path into the item ("synonyms.0.word"). A list is one string per line;
 * rows repeat a group of fields (dialogue lines, questions) with add and remove buttons; voices give each
 * person who speaks in the item's lines a female or male voice.
 */
export type Field = {
  key: string;
  label: Label;
  type: 'text' | 'long' | 'number' | 'select' | 'list' | 'rows' | 'voices';
  options?: readonly string[];
  optionLabel?: (option: string) => Label;
  /** Shown only when this returns true for the value the field belongs to. */
  showIf?: (value: Value) => boolean;
  fields?: Field[];
  /** A new row for `rows`, given the item and the number of rows so far. */
  template?: (item: Value, count: number) => Value;
  /** Rows a new item starts with (the schema's minimum). */
  min?: number;
  /** What one row is called in legends and messages ("Câu hỏi 3"). */
  item?: Label;
  wide?: boolean;
  /** May stay empty (the IPA of a word); every other text must be filled, as the server requires. */
  optional?: boolean;
  /** A tall box for a whole passage. */
  tall?: boolean;
};

const topics: string[] = topicSections.flatMap((section) => [...section.topics]);

const level: Field = {
  key: 'level',
  label: ['Trình độ', 'Level'],
  type: 'select',
  options: levelSchema.options,
};
const topic: Field = {
  key: 'topic',
  label: ['Chủ đề', 'Topic'],
  type: 'select',
  options: topics,
  optionLabel: (t) => [topicVi[t] ?? t, t],
};
const title: Field = { key: 'title', label: ['Tiêu đề', 'Title'], type: 'text', wide: true };

const questionTypes: Record<string, Label> = {
  choice: ['Trắc nghiệm', 'Multiple choice'],
  tfng: ['Đúng / Sai / Không có thông tin', 'True / False / Not Given'],
  short: ['Trả lời ngắn', 'Short answer'],
  blank: ['Điền chỗ trống', 'Fill in the blank'],
};
const questions = (min: number): Field => ({
  key: 'questions',
  label: [`Câu hỏi (ít nhất ${min})`, `Questions (at least ${min})`],
  type: 'rows',
  min,
  item: ['Câu hỏi', 'Question'],
  template: (item, count) => ({
    id: `${String(item.id)}q${count + 1}`,
    type: 'choice',
    prompt: '',
    options: ['', ''],
    answers: [''],
    explanation: '',
    evidence: '',
  }),
  fields: [
    {
      key: 'type',
      label: ['Dạng câu hỏi', 'Question type'],
      type: 'select',
      // Reading and listening are multiple choice only; older items of another type still show their type.
      options: ['choice'],
      optionLabel: (t) => questionTypes[t],
    },
    { key: 'prompt', label: ['Câu hỏi', 'Prompt'], type: 'long', wide: true },
    {
      key: 'options',
      label: ['Các lựa chọn (mỗi dòng một)', 'Options (one per line)'],
      type: 'list',
      showIf: (q) => q.type === 'choice',
    },
    {
      key: 'answers',
      label: [
        'Đáp án chấp nhận (mỗi dòng một; dạng Đúng/Sai dùng True, False hoặc Not Given)',
        'Accepted answers (one per line; True, False or Not Given for that type)',
      ],
      type: 'list',
    },
    { key: 'explanation', label: ['Giải thích', 'Explanation'], type: 'long' },
    {
      key: 'evidence',
      label: ['Câu làm bằng chứng trong bài', 'Evidence from the text'],
      type: 'long',
    },
  ],
});
/** Who speaks in a listening item's lines, once each, in the order they first speak. */
const spokenNames = (item: Value) => [
  ...new Set(
    (Array.isArray(item.lines) ? (item.lines as Value[]) : [])
      .map((line) => String(line.speaker ?? '').trim())
      .filter(Boolean),
  ),
];
const genders = ['female', 'male'];
/** The voice already picked for a speaker, or '' when there is none yet. */
const genderIn = (speakers: unknown, name: string) => {
  const list = Array.isArray(speakers) ? (speakers as Value[]) : [];
  const gender = String(list.find((s) => String(s.name ?? '').trim() === name)?.gender ?? '');
  return genders.includes(gender) ? gender : '';
};
const related = (key: 'synonyms' | 'antonyms', vi: string, en: string): Field[] => [
  { key: `${key}.0.word`, label: [`${vi}: từ`, `${en}: word`], type: 'text' },
  { key: `${key}.0.meaning`, label: [`${vi}: nghĩa`, `${en}: meaning`], type: 'text' },
  { key: `${key}.0.example`, label: [`${vi}: ví dụ`, `${en}: example`], type: 'long', wide: true },
];

/** The fields of each kind, matching the app's schemas in data/schema.ts and data/wordRelations.ts. */
export const specs: Record<ContentKind, Field[]> = {
  word: [
    { key: 'word', label: ['Từ', 'Word'], type: 'text' },
    {
      key: 'ipa',
      label: ['Phiên âm (không bắt buộc)', 'IPA (optional)'],
      type: 'text',
      optional: true,
    },
    { key: 'pos', label: ['Từ loại', 'Part of speech'], type: 'text' },
    { key: 'meaning', label: ['Nghĩa tiếng Việt', 'Vietnamese meaning'], type: 'text' },
    {
      key: 'definition',
      label: ['Định nghĩa tiếng Anh', 'English definition'],
      type: 'long',
      wide: true,
    },
    {
      key: 'examples',
      label: ['Ví dụ (mỗi dòng một câu, tối đa 2)', 'Examples (one per line, up to 2)'],
      type: 'list',
      wide: true,
    },
    level,
    topic,
  ],
  structure: [
    {
      key: 'group',
      label: ['Nhóm ngữ pháp', 'Grammar group'],
      type: 'select',
      options: structureGroups,
      optionLabel: (g) => groupLabels[g as StructureGroup],
    },
    { key: 'formula', label: ['Công thức', 'Formula'], type: 'text' },
    { key: 'meaning', label: ['Ý nghĩa', 'Meaning'], type: 'text', wide: true },
    { key: 'example', label: ['Câu ví dụ', 'Example sentence'], type: 'long', wide: true },
    {
      key: 'key',
      label: [
        'Phần được che khi luyện (nằm trong câu ví dụ)',
        'Part blanked in the quiz (inside the example)',
      ],
      type: 'text',
    },
    {
      key: 'options',
      label: ['Hai đáp án sai (mỗi dòng một)', 'Two wrong answers (one per line)'],
      type: 'list',
    },
    {
      key: 'translation',
      label: ['Bản dịch câu ví dụ', 'Translation of the example'],
      type: 'long',
      wide: true,
    },
  ],
  reading: [
    title,
    level,
    topic,
    { key: 'text', label: ['Bài đọc', 'Passage'], type: 'long', wide: true, tall: true },
    {
      key: 'translation',
      label: [
        'Bản dịch tiếng Việt (hiện sau khi kiểm tra đáp án)',
        'Vietnamese translation (shown after checking)',
      ],
      type: 'long',
      wide: true,
      tall: true,
      optional: true,
    },
    questions(5),
  ],
  listening: [
    title,
    level,
    topic,
    {
      key: 'lines',
      label: ['Lời thoại', 'Dialogue lines'],
      type: 'rows',
      min: 2,
      item: ['Dòng thoại', 'Line'],
      template: () => ({ speaker: '', text: '' }),
      fields: [
        { key: 'speaker', label: ['Người nói', 'Speaker'], type: 'text' },
        { key: 'text', label: ['Câu nói', 'Line'], type: 'long', wide: true },
      ],
    },
    {
      key: 'speakers',
      label: ['Giọng đọc của từng người nói', 'Voice of each speaker'],
      type: 'voices',
    },
    questions(4),
  ],
  dictation: [
    { key: 'text', label: ['Câu chép chính tả', 'Dictation sentence'], type: 'long', wide: true },
    level,
    topic,
  ],
  speaking: [
    title,
    level,
    topic,
    {
      key: 'mode',
      label: ['Hình thức', 'Mode'],
      type: 'select',
      options: ['read', 'talk'],
      optionLabel: (m) =>
        m === 'read' ? ['Đọc nhại theo mẫu', 'Read aloud'] : ['Nói tự do', 'Free talk'],
    },
    { key: 'text', label: ['Nội dung nói', 'Text to say'], type: 'long', wide: true },
    {
      key: 'cues',
      label: ['Gợi ý (mỗi dòng một)', 'Cues (one per line)'],
      type: 'list',
      wide: true,
    },
  ],
  writing: [
    title,
    level,
    topic,
    {
      key: 'genre',
      label: ['Thể loại', 'Genre'],
      type: 'select',
      options: ['email', 'opinion', 'description', 'story'],
      optionLabel: (g) =>
        ({
          email: ['Thư / email', 'Email'],
          opinion: ['Nêu ý kiến', 'Opinion'],
          description: ['Miêu tả', 'Description'],
          story: ['Kể chuyện', 'Story'],
        })[g] as Label,
    },
    {
      key: 'exam',
      label: ['Dạng đề thi', 'Exam format'],
      type: 'select',
      options: ['', 'vstep1', 'vstep2'],
      optionLabel: (e) =>
        ({
          '': ['Đề luyện thường', 'Practice task'],
          vstep1: ['VSTEP Task 1 (trả lời email)', 'VSTEP Task 1 (email reply)'],
          vstep2: ['VSTEP Task 2 (bài luận)', 'VSTEP Task 2 (essay)'],
        })[e] as Label,
      optional: true,
    },
    {
      key: 'context',
      label: ['Tình huống / dẫn nhập', 'Situation / lead-in'],
      type: 'long',
      wide: true,
      showIf: (v) => !!v.exam,
    },
    {
      key: 'source',
      label: ['Email hoặc đoạn trích cần đọc', 'Email or extract to read'],
      type: 'long',
      wide: true,
      tall: true,
      showIf: (v) => !!v.exam,
    },
    { key: 'prompt', label: ['Đề bài', 'Prompt'], type: 'long', wide: true },
    { key: 'minWords', label: ['Số từ tối thiểu', 'Minimum words'], type: 'number' },
    { key: 'maxWords', label: ['Số từ tối đa', 'Maximum words'], type: 'number' },
    {
      key: 'checklist',
      label: [
        'Tiêu chí tự kiểm tra (mỗi dòng một, ít nhất 3)',
        'Checklist (one per line, at least 3)',
      ],
      type: 'list',
      wide: true,
    },
    {
      key: 'questions',
      label: [
        'Câu hỏi gợi ý ý tưởng (mỗi dòng một, không bắt buộc)',
        'Guiding questions (one per line, optional)',
      ],
      type: 'list',
      optional: true,
      wide: true,
    },
  ],
  translation: [
    level,
    topic,
    {
      key: 'en',
      label: [
        'Câu tiếng Anh (dòng đầu là câu chính, các dòng sau là cách nói khác)',
        'English (first line is the prompt, others are accepted alternatives)',
      ],
      type: 'list',
      wide: true,
    },
    {
      key: 'vi',
      label: [
        'Câu tiếng Việt (dòng đầu là câu chính, các dòng sau là cách nói khác)',
        'Vietnamese (first line is the prompt, others are accepted alternatives)',
      ],
      type: 'list',
      wide: true,
    },
  ],
  guide: [
    {
      key: 'category',
      label: ['Nhóm', 'Group'],
      type: 'select',
      options: Object.keys(guideCategories),
      optionLabel: (c) => [...guideCategories[c as keyof typeof guideCategories]] as Label,
    },
    {
      key: 'question.vi',
      label: ['Câu hỏi (tiếng Việt)', 'Question (Vietnamese)'],
      type: 'text',
      wide: true,
    },
    {
      key: 'question.en',
      label: ['Câu hỏi (tiếng Anh)', 'Question (English)'],
      type: 'text',
      wide: true,
    },
    {
      key: 'answer.vi',
      label: ['Câu trả lời (tiếng Việt)', 'Answer (Vietnamese)'],
      type: 'long',
      wide: true,
    },
    {
      key: 'answer.en',
      label: ['Câu trả lời (tiếng Anh)', 'Answer (English)'],
      type: 'long',
      wide: true,
    },
    {
      key: 'keywords',
      label: ['Cách hỏi khác (mỗi dòng một)', 'Other ways to ask (one per line)'],
      type: 'list',
      wide: true,
    },
  ],
  tense: [
    { key: 'name.vi', label: ['Tên thì (tiếng Việt)', 'Name (Vietnamese)'], type: 'text' },
    { key: 'name.en', label: ['Tên thì (tiếng Anh)', 'Name (English)'], type: 'text' },
    {
      key: 'group',
      label: ['Nhóm thời gian', 'Time'],
      type: 'select',
      options: ['present', 'past', 'future'],
      optionLabel: (g) =>
        (
          ({
            present: ['Hiện tại', 'Present'],
            past: ['Quá khứ', 'Past'],
            future: ['Tương lai', 'Future'],
          }) as Record<string, Label>
        )[g],
    },
    level,
    { key: 'order', label: ['Thứ tự hiển thị', 'Display order'], type: 'number' },
    {
      key: 'forms.affirmative',
      label: ['Công thức khẳng định (mỗi dòng một)', 'Affirmative (one per line)'],
      type: 'list',
      wide: true,
    },
    {
      key: 'forms.negative',
      label: ['Công thức phủ định (mỗi dòng một)', 'Negative (one per line)'],
      type: 'list',
      wide: true,
    },
    {
      key: 'forms.question',
      label: ['Công thức nghi vấn (mỗi dòng một)', 'Question (one per line)'],
      type: 'list',
      wide: true,
    },
    {
      key: 'uses',
      label: ['Cách dùng', 'Uses'],
      type: 'rows',
      min: 1,
      item: ['Cách dùng', 'Use'],
      template: () => ({ vi: '', en: '', example: '' }),
      fields: [
        { key: 'vi', label: ['Cách dùng (tiếng Việt)', 'Use (Vietnamese)'], type: 'text' },
        { key: 'en', label: ['Cách dùng (tiếng Anh)', 'Use (English)'], type: 'text' },
        { key: 'example', label: ['Câu ví dụ', 'Example'], type: 'long', wide: true },
      ],
    },
    {
      key: 'signals',
      label: ['Dấu hiệu nhận biết (mỗi dòng một)', 'Signal words (one per line)'],
      type: 'list',
      wide: true,
    },
    { key: 'tip.vi', label: ['Lưu ý (tiếng Việt)', 'Tip (Vietnamese)'], type: 'long', wide: true },
    { key: 'tip.en', label: ['Lưu ý (tiếng Anh)', 'Tip (English)'], type: 'long', wide: true },
    {
      key: 'practice',
      label: ['Câu luyện nhanh', 'Quick checks'],
      type: 'rows',
      min: 1,
      item: ['Câu luyện', 'Check'],
      template: () => ({ sentence: '', options: ['', '', '', ''], answer: '', explanation: '' }),
      fields: [
        {
          key: 'sentence',
          label: ['Câu có một chỗ trống ___', 'Sentence with one blank ___'],
          type: 'long',
          wide: true,
        },
        {
          key: 'options',
          label: ['Bốn lựa chọn (mỗi dòng một)', 'Four options (one per line)'],
          type: 'list',
        },
        { key: 'answer', label: ['Đáp án đúng', 'Right answer'], type: 'text' },
        { key: 'explanation', label: ['Giải thích', 'Explanation'], type: 'long', wide: true },
      ],
    },
  ],
  roadmap: [
    {
      key: 'from',
      label: ['Từ trình độ', 'From level'],
      type: 'select',
      options: levelSchema.options,
    },
    {
      key: 'to',
      label: ['Lên trình độ', 'To level'],
      type: 'select',
      options: levelSchema.options,
    },
    { key: 'weeks', label: ['Số tuần gợi ý', 'Suggested weeks'], type: 'number' },
    { key: 'title.vi', label: ['Tên lộ trình (tiếng Việt)', 'Title (Vietnamese)'], type: 'text' },
    { key: 'title.en', label: ['Tên lộ trình (tiếng Anh)', 'Title (English)'], type: 'text' },
    { key: 'summary.vi', label: ['Mô tả (tiếng Việt)', 'Summary (Vietnamese)'], type: 'long' },
    { key: 'summary.en', label: ['Mô tả (tiếng Anh)', 'Summary (English)'], type: 'long' },
    {
      key: 'stages',
      label: ['Các chặng', 'Stages'],
      type: 'rows',
      min: 1,
      item: ['Chặng', 'Stage'],
      template: () => ({
        id: `s${Date.now().toString(36)}`,
        title: { vi: '', en: '' },
        goal: { vi: '', en: '' },
        tasks: [],
      }),
      fields: [
        {
          key: 'title.vi',
          label: ['Tên chặng (tiếng Việt)', 'Stage title (Vietnamese)'],
          type: 'text',
        },
        {
          key: 'title.en',
          label: ['Tên chặng (tiếng Anh)', 'Stage title (English)'],
          type: 'text',
        },
        { key: 'goal.vi', label: ['Mục tiêu (tiếng Việt)', 'Goal (Vietnamese)'], type: 'long' },
        { key: 'goal.en', label: ['Mục tiêu (tiếng Anh)', 'Goal (English)'], type: 'long' },
        {
          key: 'tasks',
          label: ['Nhiệm vụ', 'Tasks'],
          type: 'rows',
          min: 1,
          item: ['Nhiệm vụ', 'Task'],
          // Ids only need to differ inside a path; the time keeps them apart.
          template: () => ({
            id: `t${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
            skill: 'vocabulary',
            level: 'A1',
            vi: '',
            en: '',
          }),
          fields: [
            {
              key: 'skill',
              label: ['Mở trang', 'Opens'],
              type: 'select',
              options: roadmapSkills,
              optionLabel: (s) => roadmapSkillLabels[s as RoadmapSkill],
            },
            {
              key: 'level',
              label: ['Trình độ bài luyện', 'Practice level'],
              type: 'select',
              options: levelSchema.options,
            },
            {
              key: 'category',
              label: ['Dạng ngữ pháp (Đua ngữ pháp)', 'Grammar point (grammar race)'],
              type: 'select',
              options: ['', ...Object.keys(quizCategories)],
              optionLabel: (c) =>
                c ? ([...quizCategories[c as QuizCategory]] as Label) : ['Mọi dạng', 'Every point'],
              showIf: (task) => task.skill === 'grammargame',
            },
            { key: 'vi', label: ['Việc cần làm (tiếng Việt)', 'Task (Vietnamese)'], type: 'long' },
            { key: 'en', label: ['Việc cần làm (tiếng Anh)', 'Task (English)'], type: 'long' },
          ],
        },
      ],
    },
  ],
  quiz: [
    level,
    {
      key: 'category',
      label: ['Dạng ngữ pháp', 'Grammar point'],
      type: 'select',
      options: Object.keys(quizCategories),
      optionLabel: (c) => [...quizCategories[c as QuizCategory]] as Label,
    },
    {
      key: 'sentence',
      label: ['Câu có một chỗ trống ___', 'Sentence with one blank ___'],
      type: 'long',
      wide: true,
    },
    {
      key: 'options',
      label: ['Bốn lựa chọn (mỗi dòng một)', 'Four options (one per line)'],
      type: 'list',
    },
    {
      key: 'answer',
      label: ['Đáp án đúng (chép đúng một lựa chọn)', 'Right answer (one of the options)'],
      type: 'text',
    },
    { key: 'explanation', label: ['Giải thích', 'Explanation'], type: 'long', wide: true },
  ],
  relation: [
    { key: 'word', label: ['Từ chính', 'Headword'], type: 'text' },
    {
      key: 'pos',
      label: ['Từ loại', 'Part of speech'],
      type: 'select',
      options: ['adjective', 'verb', 'noun', 'adverb'],
      optionLabel: (p) =>
        ({
          adjective: ['Tính từ', 'Adjective'],
          verb: ['Động từ', 'Verb'],
          noun: ['Danh từ', 'Noun'],
          adverb: ['Trạng từ', 'Adverb'],
        })[p] as Label,
    },
    level,
    { key: 'meaning', label: ['Nghĩa tiếng Việt', 'Vietnamese meaning'], type: 'text' },
    {
      key: 'definition',
      label: ['Định nghĩa tiếng Anh', 'English definition'],
      type: 'long',
      wide: true,
    },
    { key: 'example', label: ['Câu ví dụ', 'Example'], type: 'long', wide: true },
    ...related('synonyms', 'Đồng nghĩa', 'Synonym'),
    ...related('antonyms', 'Trái nghĩa', 'Antonym'),
    {
      key: 'usageNote.vi',
      label: ['Ghi chú cách dùng (tiếng Việt)', 'Usage note (Vietnamese)'],
      type: 'long',
      wide: true,
    },
    {
      key: 'usageNote.en',
      label: ['Ghi chú cách dùng (tiếng Anh)', 'Usage note (English)'],
      type: 'long',
      wide: true,
    },
  ],
};

const pathOf = (key: string) =>
  key.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part));
const getAt = (value: unknown, path: (string | number)[]): unknown =>
  path.reduce<unknown>(
    (at, part) => (at as Record<string | number, unknown> | undefined)?.[part],
    value,
  );
function setAt(value: unknown, path: (string | number)[], next: unknown): unknown {
  if (!path.length) return next;
  const [part, ...rest] = path;
  const base = (
    Array.isArray(value)
      ? [...value]
      : value && typeof value === 'object'
        ? { ...value }
        : typeof part === 'number'
          ? []
          : {}
  ) as Record<string | number, unknown>;
  base[part] = setAt(base[part], rest, next);
  return base;
}

/** An empty item of the kind: blank texts, the first option of each choice and the minimum rows. */
export function blankItem(kind: ContentKind, id: string): Item {
  const fill = (fields: Field[], into: Value, item: Value): Value =>
    fields.reduce<Value>((value, f) => {
      // Voices follow the lines, which start empty.
      if (f.type === 'voices') return value;
      const path = pathOf(f.key);
      const empty =
        f.type === 'rows'
          ? Array.from({ length: f.min ?? 0 }, (_, i) =>
              fill(f.fields!, f.template!(item, i), item),
            )
          : f.type === 'list'
            ? ['']
            : f.type === 'select'
              ? f.options![0]
              : '';
      return setAt(value, path, empty) as Value;
    }, into);
  const item = { id };
  return fill(specs[kind], item, item) as Item;
}

type Path = (string | number)[];
const keyOf = (path: Path) => path.join('.');
/** A label without its typing hint: "Tiêu chí tự kiểm tra (mỗi dòng một…)" → "Tiêu chí tự kiểm tra". */
const plain = (label: Label): Label => [
  label[0].replace(/\s*\(.*\)$/, ''),
  label[1].replace(/\s*\(.*\)$/, ''),
];

/** The field at a path and how to name it, e.g. "Câu hỏi 3 › Đáp án chấp nhận" (rows count from 1). */
function fieldAt(fields: Field[], path: Path): { field: Field; name: Label } | null {
  for (const field of fields) {
    const own = pathOf(field.key);
    if (!own.every((part, i) => path[i] === part)) continue;
    const rest = path.slice(own.length);
    if (field.type === 'rows' && typeof rest[0] === 'number') {
      const n = rest[0] + 1;
      const row: Label = [`${field.item![0]} ${n}`, `${field.item![1]} ${n}`];
      const inner = rest.length > 1 ? fieldAt(field.fields!, rest.slice(1)) : null;
      return inner
        ? {
            field: inner.field,
            name: [`${row[0]} › ${inner.name[0]}`, `${row[1]} › ${inner.name[1]}`],
          }
        : { field, name: row };
    }
    return { field, name: plain(field.label) };
  }
  return null;
}

const notFilled: Label = ['chưa điền', 'not filled'];
/** Required texts left empty, in form order; a list with some text but an empty line says so. */
function missing(fields: Field[], value: Value, prefix: Path = []): { path: Path; text: Label }[] {
  const blank = (text: unknown) => typeof text !== 'string' || text.trim() === '';
  return fields
    .filter((f) => !f.optional && (!f.showIf || f.showIf(value)))
    .flatMap((f) => {
      const own = pathOf(f.key);
      const path = [...prefix, ...own];
      const current = getAt(value, own);
      if (f.type === 'rows')
        return (Array.isArray(current) ? (current as Value[]) : []).flatMap((row, i) =>
          missing(f.fields!, row, [...path, i]),
        );
      if (f.type === 'list') {
        const lines = Array.isArray(current) ? current : [];
        if (lines.every(blank)) return [{ path, text: notFilled }];
        return lines.some(blank)
          ? [
              {
                path,
                text: ['còn dòng trống, hãy xoá dòng đó', 'has an empty line; remove it'] as Label,
              },
            ]
          : [];
      }
      if (f.type === 'voices') {
        const unset = spokenNames(value).filter((name) => !genderIn(current, name));
        return unset.length
          ? [
              {
                path,
                text: [
                  `chưa chọn giọng cho ${unset.join(', ')}`,
                  `no voice picked for ${unset.join(', ')}`,
                ] as Label,
              },
            ]
          : [];
      }
      if (f.type === 'number')
        return typeof current === 'number' ? [] : [{ path, text: notFilled }];
      return blank(current) ? [{ path, text: notFilled }] : [];
    });
}

/** The app's own rules (schema refinements), said in the form's words. */
const ruleText: Record<string, Label> = {
  'Invalid word range': [
    'Số từ tối đa phải lớn hơn hoặc bằng số từ tối thiểu',
    'The maximum must be at least the minimum number of words',
  ],
  'Choice questions need at least two options containing every accepted answer': [
    'câu trắc nghiệm cần ít nhất 2 lựa chọn, và mỗi đáp án phải trùng với một lựa chọn',
    'a multiple-choice question needs at least 2 options, and every answer must be one of them',
  ],
  'Invalid True/False/Not Given answer': [
    'đáp án dạng Đúng/Sai chỉ được là True, False hoặc Not Given',
    'answers must be True, False or Not Given',
  ],
  'The key must appear exactly once in the example': [
    'Phần được che phải xuất hiện đúng một lần trong câu ví dụ',
    'The blanked part must appear exactly once in the example',
  ],
  'Wrong options must differ from each other and from the key': [
    'Hai đáp án sai phải khác nhau và khác phần được che',
    'The two wrong answers must differ from each other and from the blanked part',
  ],
  'Headword, synonym and antonym must differ': [
    'Từ chính, từ đồng nghĩa và từ trái nghĩa phải khác nhau',
    'The headword, synonym and antonym must differ',
  ],
  'The sentence needs exactly one blank (___)': [
    'Câu cần đúng một chỗ trống ___',
    'The sentence needs exactly one blank ___',
  ],
  'The four options must differ': ['Bốn lựa chọn phải khác nhau', 'The four options must differ'],
  'The answer must be one of the options': [
    'Đáp án đúng phải trùng với một trong bốn lựa chọn',
    'The answer must be one of the four options',
  ],
  'A path goes from one level to the next': [
    'Lộ trình phải đi từ một trình độ lên trình độ liền kề',
    'A path goes from one level to the next',
  ],
  'Task ids must differ': ['Mã nhiệm vụ bị trùng', 'Task ids must differ'],
  'Relation ID level does not match the lesson': [
    'Mã mục không khớp với trình độ',
    'The id does not match the level',
  ],
  'Each speaker is listed once': ['mỗi người nói chỉ có một giọng', 'each speaker has one voice'],
  'The speakers must be exactly the people in the lines': [
    'danh sách giọng phải đúng những người có lời thoại',
    'the voices must be exactly the people who speak in the lines',
  ],
  'The evidence must be copied exactly from one line of the transcript': [
    'phải chép nguyên văn từ một dòng thoại',
    'must be copied exactly from one dialogue line',
  ],
};

/** A schema issue as a short phrase after the field name. */
function explain(issue: ZodIssue, field: Field | undefined): Label {
  const unit: Label = field?.type === 'rows' ? ['mục', 'items'] : ['dòng', 'lines'];
  switch (issue.code) {
    case 'invalid_type':
      if (issue.received === 'undefined' || issue.received === 'null') return notFilled;
      return issue.expected === 'number'
        ? ['phải là một số', 'must be a number']
        : ['sai kiểu dữ liệu', 'has the wrong type'];
    case 'too_small': {
      const n = Number(issue.minimum);
      if (issue.type === 'array')
        return issue.exact
          ? [`cần đúng ${n} ${unit[0]}`, `needs exactly ${n} ${unit[1]}`]
          : [`cần ít nhất ${n} ${unit[0]}`, `needs at least ${n} ${unit[1]}`];
      if (issue.type === 'number')
        return issue.inclusive
          ? [`phải từ ${n} trở lên`, `must be ${n} or more`]
          : [`phải lớn hơn ${n}`, `must be more than ${n}`];
      return notFilled;
    }
    case 'too_big': {
      const n = Number(issue.maximum);
      if (issue.type === 'array')
        return issue.exact
          ? [`cần đúng ${n} ${unit[0]}`, `needs exactly ${n} ${unit[1]}`]
          : [`tối đa ${n} ${unit[0]}`, `at most ${n} ${unit[1]}`];
      return [`tối đa ${n}`, `at most ${n}`];
    }
    case 'invalid_enum_value':
      return ['hãy chọn một giá trị trong danh sách', 'choose one of the listed values'];
    case 'invalid_string':
      return ['sai định dạng', 'has the wrong format'];
    default:
      return ruleText[issue.message] ?? [issue.message, issue.message];
  }
}

/**
 * One line per problem, in form order: empty fields and the schema's issues on other fields.
 * A count rule ("at least 3 lines") replaces "not filled" for the same list, being the more useful of the two.
 */
export function problems(
  kind: ContentKind,
  draft: Value,
  issues: ZodIssue[],
): { name: Label | null; text: Label }[] {
  const fields = specs[kind];
  const found = new Map<string, { path: Path; text: Label }>();
  for (const m of missing(fields, draft)) found.set(keyOf(m.path), m);
  const empty = [...found.keys()];
  for (const issue of issues) {
    const key = keyOf(issue.path);
    const count =
      (issue.code === 'too_small' || issue.code === 'too_big') && issue.type === 'array';
    // Skip issues on an empty field, inside one, or on a row (a question) that still has empty fields.
    const covered = empty.some(
      (e) => key === e || key.startsWith(`${e}.`) || (key !== '' && e.startsWith(`${key}.`)),
    );
    if ((covered && !(count && found.has(key))) || (found.has(key) && !count)) continue;
    found.set(key, { path: issue.path, text: explain(issue, fieldAt(fields, issue.path)?.field) });
  }
  // Form order: by top-level field, then by row (question 2 before question 3), then by field in the row.
  const flat = (list: Field[]): Field[] => list.flatMap((f) => [f, ...flat(f.fields ?? [])]);
  const order = flat(fields);
  const top = (path: Path) => {
    const at = fields.findIndex((f) => pathOf(f.key).every((part, i) => path[i] === part));
    return at < 0 ? fields.length : at;
  };
  const inner = (path: Path) => {
    const field = path.length ? fieldAt(fields, path)?.field : undefined;
    return field ? order.indexOf(field) : order.length;
  };
  const row = (path: Path) => Number(path.find((part) => typeof part === 'number') ?? -1);
  return [...found.values()]
    .sort(
      (a, b) =>
        top(a.path) - top(b.path) || row(a.path) - row(b.path) || inner(a.path) - inner(b.path),
    )
    .map((p) => ({
      name: p.path.length ? (fieldAt(fields, p.path)?.name ?? null) : null,
      text: p.text,
    }));
}

/** New synonym entries need the id the schema expects: rel-<level>-<headword>. */
const relationId = (item: Value) =>
  `rel-${String(item.level ?? '').toLowerCase()}-${
    String(item.word ?? '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'new'
  }`;

/** The fields of one value (an item, a question or a dialogue line), rendered from the spec. */
function Fields({
  fields,
  value,
  item,
  onChange,
}: {
  fields: Field[];
  value: Value;
  item: Value;
  onChange: (value: Value) => void;
}) {
  const bi = useBi();
  return (
    <div className="content-fields">
      {fields
        .filter((f) => !f.showIf || f.showIf(value))
        .map((f) => {
          const path = pathOf(f.key);
          const current = getAt(value, path);
          const set = (next: unknown) => onChange(setAt(value, path, next) as Value);
          const name = bi(...f.label);
          const wide = f.wide || f.type === 'rows' ? 'wide' : undefined;
          if (f.type === 'voices') {
            const names = spokenNames(value);
            return (
              <fieldset key={f.key} className="content-rows wide">
                <legend>{name}</legend>
                {names.length ? (
                  <div className="content-fields">
                    {names.map((speaker) => (
                      <label key={speaker}>
                        <span lang="en">{speaker}</span>
                        <select
                          value={genderIn(current, speaker)}
                          onChange={(e) =>
                            set(
                              names.map((n) => ({
                                name: n,
                                gender: n === speaker ? e.target.value : genderIn(current, n),
                              })),
                            )
                          }
                        >
                          {!genderIn(current, speaker) && (
                            <option value="">{bi('— Chọn giọng —', '— Pick a voice —')}</option>
                          )}
                          <option value="female">{bi('Giọng nữ', 'Female voice')}</option>
                          <option value="male">{bi('Giọng nam', 'Male voice')}</option>
                        </select>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="muted">
                    {bi(
                      'Điền người nói ở phần lời thoại trước, rồi chọn giọng cho từng người.',
                      'Fill in who speaks each line first, then pick a voice for each person.',
                    )}
                  </p>
                )}
              </fieldset>
            );
          }
          if (f.type === 'rows') {
            const rows = Array.isArray(current) ? (current as Value[]) : [];
            return (
              <fieldset key={f.key} className="content-rows wide">
                <legend>{name}</legend>
                {rows.map((row, index) => (
                  <fieldset key={index} className="content-row">
                    <legend>
                      {bi(`${f.item![0]} ${index + 1}`, `${f.item![1]} ${index + 1}`)}
                    </legend>
                    <Fields
                      fields={f.fields!}
                      value={row}
                      item={item}
                      onChange={(next) => set(rows.map((r, i) => (i === index ? next : r)))}
                    />
                    <button
                      type="button"
                      className="danger-outline"
                      onClick={() => set(rows.filter((_, i) => i !== index))}
                    >
                      {bi(
                        `Bỏ ${f.item![0].toLowerCase()} ${index + 1}`,
                        `Remove ${f.item![1].toLowerCase()} ${index + 1}`,
                      )}
                    </button>
                  </fieldset>
                ))}
                <button
                  type="button"
                  onClick={() => set([...rows, f.template!(item, rows.length)])}
                >
                  + {bi(`Thêm ${f.item![0].toLowerCase()}`, `Add ${f.item![1].toLowerCase()}`)}
                </button>
              </fieldset>
            );
          }
          return (
            <label key={f.key} className={wide}>
              {name}
              {f.type === 'select' ? (
                <select value={String(current ?? '')} onChange={(e) => set(e.target.value)}>
                  {!f.options!.includes(String(current)) && (
                    <option value={String(current ?? '')}>{String(current ?? '—')}</option>
                  )}
                  {f.options!.map((option) => (
                    <option key={option} value={option}>
                      {f.optionLabel ? bi(...f.optionLabel(option)) : option}
                    </option>
                  ))}
                </select>
              ) : f.type === 'long' ? (
                <textarea
                  className={f.tall ? 'tall' : undefined}
                  value={String(current ?? '')}
                  onChange={(e) => set(e.target.value)}
                />
              ) : f.type === 'list' ? (
                <textarea
                  value={Array.isArray(current) ? current.join('\n') : ''}
                  // Splitting keeps empty lines, so typing a new line round-trips exactly.
                  onChange={(e) => set(e.target.value.split('\n'))}
                />
              ) : (
                <input
                  type={f.type === 'number' ? 'number' : 'text'}
                  value={String(current ?? '')}
                  onChange={(e) =>
                    set(
                      f.type === 'number' && e.target.value !== ''
                        ? Number(e.target.value)
                        : e.target.value,
                    )
                  }
                />
              )}
            </label>
          );
        })}
    </div>
  );
}

/** Adds or edits one item with a form for its kind, checked live against the app's schema before saving. */
export default function ContentForm({
  kind,
  initial,
  isNew,
  taken,
  onSave,
  onCancel,
}: {
  kind: ContentKind;
  initial: Item;
  isNew: boolean;
  /** Ids already in the library; a new item must not reuse one, or saving would replace it. */
  taken: Set<string>;
  onSave: (item: Item) => void;
  onCancel: () => void;
}) {
  const bi = useBi();
  // New synonym entries and paths take the id their schema requires from their own fields.
  const named = (item: Value) =>
    !isNew
      ? item
      : kind === 'relation'
        ? { ...item, id: relationId(item) }
        : kind === 'roadmap'
          ? {
              ...item,
              id: `rm-${String(item.from).toLowerCase()}-${String(item.to).toLowerCase()}`,
            }
          : item;
  // A listening lesson's voices follow its lines once any is picked: a new speaker waits for a voice, a
  // renamed one starts again, and someone who no longer speaks drops out.
  const voiced = (item: Value): Value => {
    if (kind !== 'listening' || !Array.isArray(item.speakers)) return item;
    const names = spokenNames(item);
    if (!names.length) {
      const rest = { ...item };
      delete rest.speakers;
      return rest;
    }
    return {
      ...item,
      speakers: names.map((name) => ({ name, gender: genderIn(item.speakers, name) })),
    };
  };
  const [draft, setDraft] = useState<Value>(() => named(initial));
  const update = (next: Value) => setDraft(named(voiced(next)));
  const check = contentKinds[kind].schema.safeParse(draft);
  const issues = problems(kind, draft, check.success ? [] : check.error.issues).map(
    ({ name, text }) =>
      name ? bi(`${name[0]}: ${text[0]}`, `${name[1]}: ${text[1]}`) : bi(text[0], text[1]),
  );
  if (isNew && taken.has(String(draft.id)))
    issues.unshift(
      bi(
        `Mã ${String(draft.id)} đã có trong thư viện; hãy đổi từ chính hoặc trình độ`,
        `The id ${String(draft.id)} is already in the library; change the headword or level`,
      ),
    );

  return (
    <form
      className="content-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (check.success) onSave(check.data as Item);
      }}
    >
      <h3>
        {isNew ? bi('Thêm mục mới', 'New item') : bi('Sửa mục', 'Edit item')}{' '}
        <code>{String(draft.id)}</code>
      </h3>
      <Fields fields={specs[kind]} value={draft} item={draft} onChange={update} />
      <div id="content-issues" aria-live="polite">
        {issues.length ? (
          <ul className="content-issues">
            {/* A blank lesson has dozens of empty fields; the first few say what to do next. */}
            {issues.slice(0, 8).map((issue, idx) => (
              <li key={`${idx}:${issue}`}>{issue}</li>
            ))}
            {issues.length > 8 && (
              <li>{bi(`… và ${issues.length - 8} mục khác`, `… and ${issues.length - 8} more`)}</li>
            )}
          </ul>
        ) : (
          <p className="content-ok">
            <SkillIcon skill="check" size={16} />{' '}
            {bi('Hợp lệ với cấu trúc của ứng dụng.', 'Valid for the app.')}
          </p>
        )}
      </div>
      <div className="actions">
        <button className="primary" disabled={issues.length > 0}>
          {bi('Lưu vào cơ sở dữ liệu', 'Save to the database')}
        </button>
        <button type="button" onClick={onCancel}>
          {bi('Huỷ', 'Cancel')}
        </button>
      </div>
    </form>
  );
}
