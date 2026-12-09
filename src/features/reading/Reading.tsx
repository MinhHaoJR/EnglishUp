import {
  LessonBrowser,
  byLevel,
  countDone,
  useBestScores,
  useLessonParam,
} from '../../components/LessonBrowser';
import { SkillBanner } from '../../components/SkillBanner';
import { nextLesson } from '../../services/lessonNavigation';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { readings } from '../../data/content';
import type { ReadingLesson } from '../../data/schema';
import { useApp } from '../../app/store';
import { useT, useBi } from '../../i18n';
import { Notice, PageTitle, useFiltered, useTimer } from '../../components/shared';
import { DictionaryText } from '../../components/DictionaryText';
import {
  QuestionFoot,
  QuestionReview,
  QuestionStep,
  isCorrect,
  scoreOf,
  useQuestionRun,
} from '../../components/Questions';
import {
  FocusFoot,
  FocusLayer,
  FocusResultHead,
  FocusStats,
  FocusTop,
} from '../../components/StudyFocus';
import { logAttempt } from '../../services/storage';
import { evidenceSegments } from '../../services/evidence';
import '../../styles/reading.css';

/**
 * A reading lesson on the full screen: the passage stays on the left, the questions on the right.
 * The learner answers them all, in any order, then checks the whole set at once; only then are
 * the answers corrected, their evidence marked in the passage and the score saved, once.
 */
function ReadingSession({
  lesson,
  onBack,
  onContinue,
  hasNext,
}: {
  lesson: ReadingLesson;
  onBack: () => void;
  onContinue: () => void;
  hasNext: boolean;
}) {
  const t = useT();
  const bi = useBi();
  const [readingSeconds, setReadingSeconds] = useState<number>();
  const [saveFailed, setSaveFailed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const { seconds } = useTimer(readingSeconds === undefined);
  const count = lesson.text.split(/\s+/).length;
  const run = useQuestionRun(lesson.questions, {
    onLeave: onBack,
    onFinish: (answers, started) => {
      if (readingSeconds === undefined) setReadingSeconds(Math.max(1, seconds));
      setSaveFailed(false);
      logAttempt('reading', scoreOf(lesson.questions, answers), started, lesson.title).catch(() =>
        setSaveFailed(true),
      );
    },
  });
  // The lesson opens on its passage; the board on its result.
  useLayoutEffect(() => title.current?.focus(), []);
  useLayoutEffect(() => {
    if (run.done) resultHeading.current?.focus();
  }, [run.done]);

  const total = lesson.questions.length;
  // Answers stay unmarked until the whole set is checked.
  const marks = run.done
    ? lesson.questions.map((q, n) => ({
        text: q.evidence,
        mark: { n: n + 1, right: isCorrect(q, run.answers[q.id] ?? '') },
      }))
    : [];
  const correct = lesson.questions.filter((q) => isCorrect(q, run.answers[q.id] ?? '')).length;
  const wpm = readingSeconds ? Math.round(count / (readingSeconds / 60)) : 0;

  const passage = (
    <article className="focus-sheet is-capped" aria-labelledby="reading-title">
      <h2 id="reading-title" ref={title} tabIndex={-1} lang="en">
        {lesson.title}
      </h2>
      <p className="focus-meta">
        {lesson.level} · {lesson.topic} · {count} {t('words')}
      </p>
      <div className="reading-toolbar">
        <p className="reading-hint">
          {bi('Bấm vào từ để tra nghĩa.', 'Tap a word to look it up.')}
        </p>
        <button
          type="button"
          className="reading-done"
          disabled={readingSeconds !== undefined}
          onClick={() => setReadingSeconds(Math.max(1, seconds))}
        >
          {bi('Đã đọc xong', 'Finished reading')}
        </button>
        {readingSeconds !== undefined && (
          <p className="reading-wpm" role="status">
            {readingSeconds}s · {wpm} WPM
          </p>
        )}
      </div>
      <DictionaryText
        text={lesson.text}
        segments={marks.length ? evidenceSegments(lesson.text, marks) : undefined}
      />
      {marks.length > 0 && (
        <p className="evidence-legend muted">
          {bi(
            'Các câu tô màu là chỗ bài đọc nêu đáp án; số là câu hỏi tương ứng.',
            'Highlighted sentences hold the answers; the number is the question.',
          )}
        </p>
      )}
      {run.done && lesson.translation?.trim() && (
        <section className="reading-translation" aria-labelledby="reading-translation">
          <h3 id="reading-translation">{bi('Bản dịch tiếng Việt', 'Vietnamese translation')}</h3>
          {lesson.translation
            .split(/\n\s*\n/)
            .filter((part) => part.trim())
            .map((part, i) => (
              <p key={i} lang="vi">
                {part.trim()}
              </p>
            ))}
        </section>
      )}
    </article>
  );

  return (
    <FocusLayer label={bi(`Bài đọc: ${lesson.title}`, `Reading: ${lesson.title}`)} skill="reading">
      <FocusTop
        onBack={onBack}
        label={bi('Tiến độ bài đọc', 'Reading progress')}
        done={run.answered}
        total={total}
        valueText={bi(
          `Đã trả lời ${run.answered}/${total} câu`,
          `${run.answered} of ${total} answered`,
        )}
        count={`${Math.min(run.index + 1, total)}/${total}`}
      />
      <div className="focus-body is-split">
        <div className="focus-split">
          <div className="focus-pane">{passage}</div>
          <div className="focus-pane">
            {run.done ? (
              <section className="focus-col study-result" aria-labelledby="reading-result">
                <FocusResultHead
                  id="reading-result"
                  headingRef={resultHeading}
                  title={`${bi('Kết quả', 'Result')}: ${correct} / ${total}`}
                  meta={`${lesson.level} · ${lesson.topic}`}
                />
                <FocusStats
                  items={[
                    {
                      label: bi('Điểm', 'Score'),
                      value: `${scoreOf(lesson.questions, run.answers)}%`,
                      tone: 'primary',
                    },
                    { label: bi('Đúng', 'Right'), value: correct, tone: 'success' },
                    {
                      label: bi('Sai', 'Wrong'),
                      value: total - correct,
                      tone: total - correct ? 'danger' : undefined,
                    },
                    ...(wpm
                      ? [{ label: bi('Tốc độ đọc', 'Reading speed'), value: `${wpm} WPM` }]
                      : []),
                  ]}
                />
                <QuestionReview questions={lesson.questions} answers={run.answers} />
                {saveFailed && (
                  <Notice error>
                    {bi(
                      'Không lưu được kết quả. Bài làm vẫn hiện ở đây; hãy thử làm lại.',
                      'Could not save the result. It stays here; try the lesson again.',
                    )}
                  </Notice>
                )}
              </section>
            ) : (
              <QuestionStep run={run} skill="reading" />
            )}
          </div>
        </div>
      </div>
      {run.done ? (
        <FocusFoot>
          <button
            type="button"
            className="focus-alt"
            onClick={() => {
              setSaveFailed(false);
              run.restart();
            }}
          >
            {bi('Làm lại', 'Try again')}
          </button>
          <button
            type="button"
            className="primary focus-go"
            onClick={hasNext ? onContinue : onBack}
          >
            {hasNext ? bi('Bài tiếp theo', 'Next lesson') : bi('Hoàn thành', 'Done')}
          </button>
        </FocusFoot>
      ) : (
        <QuestionFoot run={run} />
      )}
    </FocusLayer>
  );
}
export default function Reading() {
  const t = useT();
  const bi = useBi();
  const refresh = useApp((s) => s.refresh);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => byLevel(readings), [refresh]);
  const filtered = useFiltered(all);
  const [active, setActive] = useLessonParam(all);
  const best = useBestScores('reading');
  const doneCount = useMemo(() => countDone(all, best, (r) => r.title), [all, best]);
  if (active)
    return (
      <ReadingSession
        key={active.id}
        lesson={active}
        onBack={() => setActive(undefined)}
        onContinue={() => setActive(nextLesson(filtered, active))}
        hasNext={!!nextLesson(filtered, active)}
      />
    );
  return (
    <>
      <PageTitle title={t('reading')} />
      <SkillBanner
        skill="reading"
        icon="reading"
        eyebrow={bi('Phòng luyện đọc song ngữ', 'Bilingual Reading Studio')}
        title={bi(
          'Đọc hiểu chuyên sâu với tra từ trực tiếp và đánh dấu dẫn chứng',
          'Build reading comprehension with tap lookup and highlighted evidence',
        )}
        description={bi(
          'Lọc theo trình độ A1–C2, bấm vào từ để tra nghĩa nhanh và theo dõi tốc độ đọc (WPM).',
          'Filter A1–C2 passages, tap any word for instant meanings, and track your reading speed (WPM).',
        )}
        totalLabel={bi('Bài đọc', 'Passages')}
        total={all.length}
        done={doneCount}
      />
      <LessonBrowser
        skill="reading"
        all={all}
        onOpen={setActive}
        describe={(r) => ({
          preview: `${r.text.slice(0, 125)}…`,
          meta: `${r.text.split(/\s+/).length} ${t('words')} · ${r.questions.length} ${bi('câu hỏi', 'questions')}`,
        })}
      />
    </>
  );
}
