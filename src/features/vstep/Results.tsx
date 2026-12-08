import { useEffect, useId, useRef } from 'react';
import { FocusResultHead } from '../../components/StudyFocus';
import SkillIcon from '../../components/SkillIcon';
import type { Question, VstepExam } from '../../data/schema';
import { useBi } from '../../i18n';
import { countWords } from '../../services/feedback';
import {
  countCorrect,
  criterionNames,
  levelNames,
  objectiveScore,
  overallScore,
  speakingScore,
  taskScore,
  vstepLevel,
  writingScore,
  type GradedPart,
  type ProductiveGrade,
  type SpokenAnswer,
} from '../../services/vstep';
import BandScale from './BandScale';
import { skillNames, useMark } from './format';
import { questionNumbers, type WritingTexts } from './sections';
import type { SkipReason } from './SpeakingSection';

type Answers = Record<string, string>;
export function objectiveResult(groups: { questions: Question[] }[], answers: Answers) {
  const questions = groups.flatMap((g) => g.questions);
  const correct = countCorrect(questions, answers);
  return { correct, total: questions.length, score: objectiveScore(correct, questions.length) };
}

/** The marks of the whole test, once writing and speaking are graded. */
export function testMarks(exam: VstepExam, answers: Answers, grade: ProductiveGrade | null) {
  const listening = objectiveResult(exam.listening, answers);
  const reading = objectiveResult(exam.reading, answers);
  const writing = grade
    ? writingScore(taskScore(grade.task1.criteria), taskScore(grade.task2.criteria))
    : null;
  const speaking = grade?.speaking ? speakingScore(grade.speaking.criteria) : null;
  const overall =
    writing !== null && speaking !== null
      ? overallScore({ listening: listening.score, reading: reading.score, writing, speaking })
      : null;
  return { listening, reading, writing, speaking, overall };
}

/** What the examiner asked for one spoken answer, as shown under its transcript. */
function askedFor(exam: VstepExam, answer: SpokenAnswer) {
  const { part1, part2, part3 } = exam.speaking;
  if (answer.part === 1)
    return part1[Math.floor(answer.question / 3)].questions[answer.question % 3];
  if (answer.part === 2) return part2.question;
  return answer.question === 0 ? part3.topic : part3.followUps[answer.question - 1];
}

export default function Results({
  exam,
  answers,
  writing,
  spoken,
  skipped,
  speakingMode,
  grade,
  grading,
  kept,
  onRegrade,
  onKeep,
}: {
  exam: VstepExam;
  answers: Answers;
  writing: WritingTexts;
  spoken: SpokenAnswer[] | null;
  skipped: SkipReason | null;
  speakingMode?: 'voice' | 'text' | 'skipped';
  grade: ProductiveGrade | null;
  grading: boolean;
  /** The marks are in the attempt log. */
  kept: boolean;
  onRegrade: () => void;
  onKeep: () => void;
}) {
  const bi = useBi();
  const mark = useMark();
  const heading = useRef<HTMLHeadingElement>(null);
  const marks = testMarks(exam, answers, grade);
  const level = marks.overall === null ? null : vstepLevel(marks.overall);
  useEffect(() => {
    if (!grading) heading.current?.focus();
  }, [grading]);

  const title = grading
    ? bi('Đang chấm Viết và Nói…', 'Marking writing and speaking…')
    : marks.overall !== null
      ? bi(`Điểm thi thử: ${mark(marks.overall)}/10`, `Mock test score: ${mark(marks.overall)}/10`)
      : bi('Kết quả ba kỹ năng', 'Results for three skills');
  const meta = grading
    ? bi(
        'Nghe và Đọc đã có điểm; Viết và Nói cần vài giây.',
        'Listening and reading are marked; writing and speaking take a few seconds.',
      )
    : marks.overall === null
      ? bi(
          'Chưa có điểm Nói nên chưa tính điểm chung và bậc.',
          'Without a speaking mark there is no overall score or level.',
        )
      : level
        ? bi(
            `Đạt ${levelNames[level][0]} theo thang VSTEP bậc 3–5`,
            `${levelNames[level][1]} on the VSTEP 3–5 scale`,
          )
        : bi(
            'Chưa đạt bậc 3: cần điểm chung từ 4,0',
            'Below level 3: an overall score of 4.0 is needed',
          );
  const skippedText: Record<SkipReason, [string, string]> = {
    unsupported: [
      'Trình duyệt không nhận dạng được giọng nói',
      'This browser cannot recognise speech',
    ],
    denied: ['Không dùng được micro', 'The microphone could not be used'],
    network: ['Không kết nối được dịch vụ nhận dạng', 'The recognition service was unreachable'],
    failed: ['Máy không nghe được giọng nói', 'No speech could be recognised'],
  };

  return (
    <div className="focus-body">
      <div className="focus-col is-wide study-result vstep-results">
        <FocusResultHead
          id="vstep-result-title"
          headingRef={heading}
          emblem="chart"
          title={title}
          meta={meta}
        />
        <dl className="study-result-stats vstep-marks">
          <Mark
            name={bi(...skillNames.listening)}
            value={mark(marks.listening.score)}
            note={bi(
              `${marks.listening.correct}/${marks.listening.total} câu đúng`,
              `${marks.listening.correct} of ${marks.listening.total} right`,
            )}
          />
          <Mark
            name={bi(...skillNames.reading)}
            value={mark(marks.reading.score)}
            note={bi(
              `${marks.reading.correct}/${marks.reading.total} câu đúng`,
              `${marks.reading.correct} of ${marks.reading.total} right`,
            )}
          />
          <Mark
            name={bi(...skillNames.writing)}
            value={marks.writing === null ? '…' : mark(marks.writing)}
            note={
              grading || !grade
                ? bi('Đang chấm', 'Marking')
                : grade.source === 'ai'
                  ? bi('AI chấm', 'Marked by AI')
                  : bi('Ước lượng', 'Estimate')
            }
          />
          <Mark
            name={bi(...skillNames.speaking)}
            value={spoken === null ? '—' : marks.speaking === null ? '…' : mark(marks.speaking)}
            note={
              spoken === null
                ? bi(...skippedText[skipped ?? 'unsupported'])
                : grading || !grade
                  ? bi('Đang chấm', 'Marking')
                  : grade.source === 'ai'
                    ? bi('AI chấm', 'Marked by AI')
                    : bi('Ước lượng', 'Estimate')
            }
          />
        </dl>
        {marks.overall !== null && <BandScale score={marks.overall} />}

        {grade && !grading && (
          <Source grade={grade} kept={kept} onRegrade={onRegrade} onKeep={onKeep} />
        )}

        {grade && !grading && marks.writing !== null && (
          <section className="vstep-feedback" aria-labelledby="vstep-writing-title">
            <h3 id="vstep-writing-title">
              {bi(...skillNames.writing)} · {mark(marks.writing)}/10
            </h3>
            <p className="focus-meta">
              {bi(
                'Điểm Viết = (Bài 1 + 2 × Bài 2) / 3, làm tròn đến 0,5.',
                'Writing = (Task 1 + 2 × Task 2) / 3, rounded to the half point.',
              )}
            </p>
            {(['task1', 'task2'] as const).map((key, i) => (
              <div key={key} className="vstep-task-grade">
                <h4>
                  {bi(`Bài ${i + 1}`, `Task ${i + 1}`)} · {mark(taskScore(grade[key].criteria))}
                  <span className="focus-meta">
                    {bi(
                      ` · ${countWords(writing[key])} từ (tối thiểu ${exam.writing[key].minWords})`,
                      ` · ${countWords(writing[key])} words (at least ${exam.writing[key].minWords})`,
                    )}
                  </span>
                </h4>
                <Criteria part={grade[key]} />
              </div>
            ))}
          </section>
        )}

        {grade?.speaking && !grading && marks.speaking !== null && (
          <section className="vstep-feedback" aria-labelledby="vstep-speaking-title">
            <h3 id="vstep-speaking-title">
              {bi(...skillNames.speaking)} · {mark(marks.speaking)}/10
            </h3>
            <p className="focus-meta">
              {speakingMode === 'text'
                ? bi(
                    'Điểm Nói là trung bình 5 tiêu chí, ước lượng từ câu trả lời đã nhập do trình duyệt chưa bật nhận dạng giọng nói.',
                    'Speaking is the average of 5 criteria, estimated from your typed responses because browser speech recognition was unavailable.',
                  )
                : bi(
                    'Điểm Nói là trung bình 5 tiêu chí. Phát âm được ước lượng từ bản chép lời nên chỉ để tham khảo.',
                    'Speaking is the average of 5 criteria. Pronunciation is estimated from the transcript, so it is only a guide.',
                  )}
            </p>
            <Criteria part={grade.speaking} />
            {spoken && spoken.length > 0 && (
              <details className="vstep-review">
                <summary>
                  {bi('Lời bạn nói (máy chép lại)', 'What you said (as transcribed)')}
                </summary>
                <ol className="vstep-transcripts">
                  {spoken.map((answer) => (
                    <li key={`${answer.part}-${answer.question}`}>
                      <p className="focus-meta" lang="en">
                        {bi(`Phần ${answer.part}`, `Part ${answer.part}`)} ·{' '}
                        {askedFor(exam, answer)}
                      </p>
                      <p lang="en">
                        {answer.text || (
                          <span className="muted">
                            {bi('(không nghe được gì)', '(nothing heard)')}
                          </span>
                        )}
                      </p>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </section>
        )}

        <Review
          title={bi('Xem đáp án phần Nghe', 'Listening answers')}
          groups={exam.listening.map((r) => ({ questions: r.questions }))}
          answers={answers}
        />
        <Review
          title={bi('Xem đáp án phần Đọc', 'Reading answers')}
          groups={exam.reading}
          answers={answers}
        />
      </div>
    </div>
  );
}

function Mark({ name, value, note }: { name: string; value: string; note: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
      <dd className="vstep-mark-note">{note}</dd>
    </div>
  );
}

function Criteria({ part }: { part: GradedPart }) {
  const bi = useBi();
  const mark = useMark();
  return (
    <>
      <dl className="vstep-criteria">
        {part.criteria.map((c) => (
          <div key={c.key}>
            <dt>{criterionNames[c.key] ? bi(...criterionNames[c.key]) : c.key}</dt>
            <dd className="vstep-criterion-score">{mark(c.score)}</dd>
            {c.comment && <dd className="vstep-criterion-comment">{c.comment}</dd>}
          </div>
        ))}
      </dl>
      {part.summary && <p className="vstep-summary">{part.summary}</p>}
    </>
  );
}

function Source({
  grade,
  kept,
  onRegrade,
  onKeep,
}: {
  grade: ProductiveGrade;
  kept: boolean;
  onRegrade: () => void;
  onKeep: () => void;
}) {
  const bi = useBi();
  if (grade.source === 'ai')
    return (
      <p className="notice vstep-source-note">
        {bi(
          'Viết và Nói do AI chấm theo tiêu chí VSTEP; điểm chỉ để tham khảo, không thay cho kỳ thi thật.',
          'Writing and speaking were marked by AI against the VSTEP criteria; the marks are a guide, not an official result.',
        )}
        {typeof grade.gradesLeft === 'number' &&
          bi(
            ` Hôm nay còn ${grade.gradesLeft} lượt chấm AI.`,
            ` ${grade.gradesLeft} AI markings left today.`,
          )}
      </p>
    );
  const why =
    grade.fallback === 'signin'
      ? bi('Bạn cần đăng nhập để AI chấm bài', 'AI marking needs you to sign in')
      : grade.fallback === 'limit'
        ? bi('Hôm nay đã hết lượt chấm AI', "Today's AI markings are used up")
        : bi('Chưa kết nối được AI chấm bài', 'The AI marker could not be reached');
  return (
    <div className="notice vstep-source-note" role="status">
      <p>
        {why}
        {bi(
          '; đây là điểm ước lượng offline theo độ dài, từ nối và độ đa dạng từ vựng (tối đa 8,0).',
          '; these are offline estimates from length, linking words and word variety (8.0 at most).',
        )}
      </p>
      {grade.fallback === 'unavailable' && !kept && (
        <div className="vstep-actions">
          <button type="button" className="primary" onClick={onRegrade}>
            {bi('Chấm lại bằng AI', 'Mark again with AI')}
          </button>
          <button type="button" onClick={onKeep}>
            {bi('Giữ điểm ước lượng', 'Keep the estimate')}
          </button>
        </div>
      )}
    </div>
  );
}

function Review({
  title,
  groups,
  answers,
}: {
  title: string;
  groups: { questions: Question[] }[];
  answers: Answers;
}) {
  const bi = useBi();
  const numbers = questionNumbers(groups);
  const questions = groups.flatMap((g) => g.questions);
  const right = countCorrect(questions, answers);
  const listId = useId();
  return (
    <details className="vstep-review">
      <summary>
        {title}{' '}
        <span className="focus-meta">
          {bi(`${right}/${questions.length} câu đúng`, `${right} of ${questions.length} right`)}
        </span>
      </summary>
      <ol className="focus-review" id={listId}>
        {questions.map((q) => {
          const answer = answers[q.id];
          const ok = !!answer && q.answers.includes(answer);
          return (
            <li key={q.id} className={ok ? 'is-right' : 'is-wrong'}>
              <SkillIcon skill={ok ? 'check' : 'close'} size={20} />
              <div className="focus-review-body">
                <p lang="en">
                  <strong>{numbers.get(q.id)}.</strong> {q.prompt}
                </p>
                <p className="focus-review-answer">
                  {bi('Bạn chọn', 'Your answer')}:{' '}
                  <strong lang="en">{answer ?? bi('(bỏ trống)', '(blank)')}</strong>
                  {!ok && (
                    <>
                      {' · '}
                      {bi('Đáp án', 'Answer')}:{' '}
                      <span className="focus-review-key" lang="en">
                        {q.answers[0]}
                      </span>
                    </>
                  )}
                </p>
                {q.evidence && (
                  <p className="focus-review-note" lang="en">
                    <span className="focus-reveal-label">{bi('Trong bài', 'In the text')}:</span> “
                    {q.evidence}”
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
