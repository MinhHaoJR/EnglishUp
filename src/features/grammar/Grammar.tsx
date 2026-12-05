import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon from '../../components/SkillIcon';
import Tenses from './Tenses';
import { useBi, useT } from '../../i18n';
import { Notice, PageTitle } from '../../components/shared';
import { SpeakButton } from '../../components/SpeakButton';
import {
  FocusChoices,
  FocusFoot,
  FocusLayer,
  FocusResultHead,
  FocusStats,
  FocusTop,
  FocusVerdict,
  inField,
  onControl,
  withModifier,
} from '../../components/StudyFocus';
import { structures, tenses } from '../../data/content';
import { structureGroups, type Structure, type StructureGroup } from '../../data/schema';
import { logAttempt } from '../../services/storage';
import '../../styles/grammar.css';

export const groupLabels: Record<StructureGroup, [string, string]> = {
  linking: ['Nối câu: nguyên nhân, mục đích, nhượng bộ', 'Linking: cause, purpose, contrast'],
  degree: ['Quá… / đủ…', 'Too… / enough…'],
  'to-v': ['Động từ + to-V', 'Verb + to-V'],
  'v-ing': ['Động từ + V-ing', 'Verb + V-ing'],
  'sb-do': ['Động từ + ai + làm gì', 'Verb + someone + do'],
  change: ['to-V hay V-ing (đổi nghĩa)', 'to-V or V-ing (meaning changes)'],
  'ing-phrases': ['Cụm cố định + V-ing', 'Fixed phrases + V-ing'],
  habits: ['Thói quen, sở thích, khả năng', 'Habits, likes and abilities'],
  compare: ['So sánh và lựa chọn', 'Comparing and preferring'],
  time: ['Thời gian và thì hoàn thành', 'Time and perfect tenses'],
  'it-there': ['Câu với It / There', 'It / There sentences'],
  academic: ['Nguyên nhân – kết quả (văn học thuật)', 'Cause and effect (academic)'],
};
const QUIZ_SIZE = 10;

const shuffle = <T,>(items: readonly T[]) =>
  items
    .map((item) => ({ item, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);

type Question = { structure: Structure; choices: string[] };

/** The example with the structure marked (learn) or blanked out (practice). */
function Example({ structure, blank = false }: { structure: Structure; blank?: boolean }) {
  const bi = useBi();
  const [before, after] = structure.example.split(structure.key);
  return (
    <p className="structure-example" lang="en">
      {before}
      {blank ? (
        <span className="structure-blank">
          <span aria-hidden="true">_____</span>
          <span className="sr-only">{bi('(chỗ trống)', '(blank)')}</span>
        </span>
      ) : (
        <mark>{structure.key}</mark>
      )}
      {after}
    </p>
  );
}

/** The example as a gap-fill: a blank before checking, then the right words in place. */
function Gap({ structure, filled }: { structure: Structure; filled?: string }) {
  const bi = useBi();
  const [before, after] = structure.example.split(structure.key);
  return (
    <>
      <span lang="en">{before}</span>
      {filled ? (
        <mark className="focus-gap is-filled" lang="en">
          {filled}
        </mark>
      ) : (
        <span className="focus-gap">
          <span aria-hidden="true">_____</span>
          <span className="sr-only">{bi('(chỗ trống)', '(blank)')}</span>
        </span>
      )}
      <span lang="en">{after}</span>
    </>
  );
}

const StructureCard = memo(function StructureCard({
  structure: s,
  groupLabel,
}: {
  structure: Structure;
  groupLabel: string;
}) {
  return (
    <article className="panel structure-card" data-group={s.group}>
      <div className="structure-card-top">
        <span className="lesson-number">#{Number(s.id.slice(1))}</span>
        <span className="badge" title={groupLabel}>
          {groupLabel}
        </span>
      </div>
      <h2 lang="en">{s.formula}</h2>
      <p className="structure-meaning">{s.meaning}</p>
      <div className="structure-example-row">
        <Example structure={s} />
        <SpeakButton text={s.example} />
      </div>
      <p className="muted">{s.translation}</p>
    </article>
  );
});

/** The 100 sentence patterns: browse and search them, then fill the gaps. */
function Patterns() {
  const bi = useBi();
  const t = useT();
  const refresh = useApp((s) => s.refresh);
  const [mode, setMode] = useState<'learn' | 'practice'>('learn');
  const [group, setGroup] = useState<StructureGroup | 'all'>('all');
  const [query, setQuery] = useState('');
  const label = (g: StructureGroup | 'all') =>
    g === 'all' ? bi('Tất cả nhóm', 'All groups') : bi(...groupLabels[g]);

  const inGroup = useMemo(
    () => structures.filter((s) => group === 'all' || s.group === group),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [group, refresh],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? inGroup.filter((s) =>
          [s.formula, s.meaning, s.example, s.translation].some((text) =>
            text.toLowerCase().includes(q),
          ),
        )
      : inGroup;
  }, [inGroup, query]);

  // Practice state: the question shown, the tile picked and whether it has been checked.
  const [quiz, setQuiz] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState('');
  const [checked, setChecked] = useState(false);
  const [wrong, setWrong] = useState<Structure[]>([]);
  const [started, setStarted] = useState(0);
  const [done, setDone] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const reveal = useRef<HTMLDivElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const practiceTab = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);

  function startPractice() {
    setQuiz(
      shuffle(inGroup)
        .slice(0, QUIZ_SIZE)
        .map((structure) => ({
          structure,
          choices: shuffle([structure.key, ...structure.options]),
        })),
    );
    setIndex(0);
    setPicked('');
    setChecked(false);
    setWrong([]);
    setStarted(Date.now());
    setDone(false);
    setSaveFailed(false);
    setMode('practice');
  }

  /** Checks the picked words; skipping reveals the answer and counts the question as wrong. */
  function check(skip = false) {
    const question = quiz[index];
    if (!question || checked || (!skip && !picked)) return;
    if (skip) setPicked('');
    if (skip || picked !== question.structure.key)
      setWrong((list) => [...list, question.structure]);
    setChecked(true);
  }

  async function next() {
    if (index + 1 < quiz.length) {
      setIndex(index + 1);
      setPicked('');
      setChecked(false);
      return;
    }
    setDone(true);
    const score = Math.round(((quiz.length - wrong.length) / quiz.length) * 100);
    try {
      await logAttempt(
        'grammar',
        score,
        started,
        `${bi('Cấu trúc câu', 'Sentence patterns')} · ${label(group)}`,
      );
    } catch {
      setSaveFailed(true);
    }
  }

  /** Leaves the full screen for the pattern list; the button that started it gets focus back. */
  function leave() {
    returning.current = true;
    setMode('learn');
  }

  useLayoutEffect(() => {
    if (mode === 'learn') {
      if (returning.current) practiceTab.current?.focus();
      returning.current = false;
      return;
    }
    // Each question is read out from its sentence; the board from its result.
    if (done) resultHeading.current?.focus();
    else heading.current?.focus();
  }, [mode, index, done]);
  useLayoutEffect(() => {
    if (checked) reveal.current?.focus();
  }, [checked]);

  useEffect(() => {
    if (mode !== 'practice') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        leave();
        return;
      }
      const question = quiz[index];
      if (done || !question || inField(event.target) || withModifier(event)) return;
      if (event.key === 'Enter') {
        // Enter on a tile checks it rather than picking it again.
        const target = event.target instanceof HTMLElement ? event.target : null;
        if (onControl(target) && !target?.closest('.focus-choice')) return;
        if (checked) {
          event.preventDefault();
          void next();
        } else if (picked) {
          event.preventDefault();
          check();
        }
      } else if (!checked && /^[1-9]$/.test(event.key)) {
        const choice = question.choices[Number(event.key) - 1];
        if (choice) setPicked(choice);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const controls = (
    <div className="filters grammar-filters">
      <label>
        {bi('Nhóm cấu trúc', 'Pattern group')}
        <select value={group} onChange={(e) => setGroup(e.target.value as StructureGroup | 'all')}>
          <option value="all">{label('all')}</option>
          {structureGroups.map((g) => (
            <option key={g} value={g}>
              {label(g)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {bi('Tìm cấu trúc', 'Search patterns')}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={bi('Ví dụ: enjoy, mặc dù, than…', 'For example: enjoy, although, than…')}
        />
      </label>
    </div>
  );

  if (mode === 'learn')
    return (
      <>
        <div className="grammar-bar">
          <div className="tabs grammar-modes">
            <button aria-pressed="true">{bi('Học', 'Learn')}</button>
            <button ref={practiceTab} aria-pressed="false" onClick={startPractice}>
              {bi('Luyện tập', 'Practice')}
            </button>
          </div>
          {controls}
          <p className="grammar-count" role="status">
            {bi(
              `Đang hiện ${shown.length} / ${structures.length} cấu trúc`,
              `Showing ${shown.length} of ${structures.length} patterns`,
            )}
          </p>
        </div>
        <div className="structure-list">
          {shown.map((s) => (
            <StructureCard key={s.id} structure={s} groupLabel={label(s.group)} />
          ))}
        </div>
      </>
    );

  const question = quiz[index];
  const correct = quiz.length - wrong.length;
  const top = (count: number) => (
    <FocusTop
      onBack={leave}
      label={bi('Tiến độ bài luyện', 'Practice progress')}
      done={count}
      total={quiz.length}
      valueText={bi(`${count}/${quiz.length} câu`, `${count} of ${quiz.length} questions`)}
      count={`${Math.min(index + 1, quiz.length)}/${quiz.length}`}
    />
  );

  if (done || !question) {
    const score = quiz.length ? Math.round((correct / quiz.length) * 100) : 0;
    return (
      <FocusLayer label={bi('Kết quả luyện mẫu câu', 'Pattern practice result')} skill="grammar">
        {top(quiz.length)}
        <div className="focus-body">
          <section className="focus-col study-result" aria-labelledby="grammar-result">
            <FocusResultHead
              id="grammar-result"
              headingRef={resultHeading}
              title={`${bi('Kết quả', 'Result')}: ${correct} / ${quiz.length}`}
              meta={`${bi('Cấu trúc câu', 'Sentence patterns')} · ${label(group)}`}
            />
            <FocusStats
              items={[
                { label: bi('Điểm', 'Score'), value: `${score}%`, tone: 'primary' },
                { label: bi('Đúng', 'Right'), value: correct, tone: 'success' },
                {
                  label: bi('Sai hoặc bỏ qua', 'Wrong or skipped'),
                  value: wrong.length,
                  tone: wrong.length ? 'danger' : undefined,
                },
              ]}
            />
            {wrong.length > 0 ? (
              <>
                <p>
                  {bi('Ôn lại các cấu trúc bạn trả lời sai:', 'Review the patterns you missed:')}
                </p>
                <ul className="structure-review">
                  {wrong.map((s) => (
                    <li key={s.id}>
                      <strong lang="en">{s.formula}</strong> · {s.meaning}
                      <Example structure={s} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>{bi('Tuyệt vời, bạn trả lời đúng hết!', 'Great, all correct!')}</p>
            )}
            {saveFailed && (
              <Notice error>
                {bi(
                  'Không lưu được kết quả. Bài luyện vẫn hiện ở đây; hãy thử làm lại.',
                  'Could not save the result. It stays here; try the practice again.',
                )}
              </Notice>
            )}
          </section>
        </div>
        <FocusFoot>
          <button type="button" className="focus-alt" onClick={startPractice}>
            {bi('Làm lại', 'Try again')}
          </button>
          <button type="button" className="primary focus-go" onClick={leave}>
            {bi('Hoàn thành', 'Done')}
          </button>
        </FocusFoot>
      </FocusLayer>
    );
  }

  const { structure } = question;
  const right = checked && picked === structure.key;
  const tone = !checked ? 'idle' : right ? 'right' : 'wrong';
  return (
    <FocusLayer label={bi('Luyện mẫu câu', 'Pattern practice')} skill="grammar">
      {top(index + (checked ? 1 : 0))}
      <div className="focus-body">
        <div className="focus-col" key={structure.id}>
          <p className="focus-eyebrow">
            <span className="focus-mode">
              <SkillIcon skill="grammar" size={18} />
              {bi('Điền vào chỗ trống', 'Fill the blank')}
            </span>
            <span className="focus-meta">{label(structure.group)}</span>
          </p>
          <h2 id="grammar-prompt" ref={heading} tabIndex={-1} className="focus-question">
            <Gap structure={structure} filled={checked ? structure.key : undefined} />
          </h2>
          <p className="focus-sub">
            {bi('Gợi ý nghĩa', 'Meaning')}: {structure.translation}
          </p>
          <FocusChoices
            legend={bi('Chọn từ điền vào chỗ trống', 'Choose the words for the blank')}
            options={question.choices.map((choice) => ({ id: choice, label: choice, lang: 'en' }))}
            picked={picked}
            answer={structure.key}
            checked={checked}
            onPick={setPicked}
          />
          {checked && (
            <div ref={reveal} tabIndex={-1} className={`focus-reveal is-${tone}`}>
              <p className="sr-only">
                {right
                  ? bi('Chính xác!', 'Correct!')
                  : `${bi('Chưa đúng. Đáp án đúng', 'Not quite. Correct answer')}: ${structure.key}`}
              </p>
              <h3 lang="en">{structure.formula}</h3>
              <p>{structure.meaning}</p>
            </div>
          )}
        </div>
      </div>
      <FocusFoot tone={tone}>
        {!checked ? (
          <>
            <button type="button" className="focus-skip" onClick={() => check(true)}>
              {bi('Bỏ qua', 'Skip')}
            </button>
            <button
              type="button"
              className="primary focus-go"
              disabled={!picked}
              aria-keyshortcuts="Enter"
              onClick={() => check()}
            >
              {t('check')}
            </button>
          </>
        ) : (
          <>
            <FocusVerdict
              tone={tone}
              title={
                right
                  ? bi('Chính xác!', 'Correct!')
                  : picked
                    ? bi('Chưa đúng', 'Not quite')
                    : bi('Đã bỏ qua', 'Skipped')
              }
              detail={
                right ? undefined : (
                  <>
                    {bi('Đáp án đúng', 'Correct answer')}: <span lang="en">{structure.key}</span>
                  </>
                )
              }
            />
            <button
              type="button"
              className="primary focus-go"
              aria-keyshortcuts="Enter"
              onClick={() => void next()}
            >
              {index + 1 < quiz.length
                ? bi('Tiếp tục', 'Continue')
                : bi('Xem kết quả', 'See result')}
            </button>
          </>
        )}
      </FocusFoot>
    </FocusLayer>
  );
}

/** Grammar: the sentence patterns and every tense, as two parts of one page (?part=tenses). */
export default function Grammar() {
  const bi = useBi();
  const t = useT();
  useApp((s) => s.refresh);
  const [params, setParams] = useSearchParams();
  const part = params.get('part') === 'tenses' ? 'tenses' : 'patterns';
  const parts = [
    {
      id: 'patterns',
      icon: 'grammar',
      vi: 'Cấu trúc câu',
      en: 'Sentence patterns',
      noteVi: `${structures.length} mẫu câu`,
      noteEn: `${structures.length} patterns`,
    },
    {
      id: 'tenses',
      icon: 'roadmap',
      vi: 'Các thì',
      en: 'Tenses',
      noteVi: `${tenses.length} thì`,
      noteEn: `${tenses.length} tenses`,
    },
  ] as const;
  return (
    <>
      <section className="grammar-hero">
        <svg
          className="grammar-hero-art"
          viewBox="0 0 520 160"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M0 118 C60 78 120 158 180 118 S300 78 360 118 S480 158 540 108" />
          <path d="M0 140 C60 100 120 180 180 140 S300 100 360 140 S480 180 540 130" />
          <text x="372" y="62">
            S + V + O
          </text>
          <text x="410" y="100">
            to-V · V-ing
          </text>
        </svg>
        <PageTitle title={t('grammar')} />
        <div
          className="grammar-parts"
          role="tablist"
          aria-label={bi('Phần ngữ pháp', 'Grammar parts')}
        >
          {parts.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={p.id === part}
              onClick={() => setParams(p.id === 'tenses' ? { part: 'tenses' } : {})}
            >
              <span className="line-tile" aria-hidden="true">
                <SkillIcon skill={p.icon} size={20} />
              </span>
              <span>
                <strong>{bi(p.vi, p.en)}</strong>
                <small>{bi(p.noteVi, p.noteEn)}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
      {part === 'tenses' ? <Tenses /> : <Patterns />}
    </>
  );
}
