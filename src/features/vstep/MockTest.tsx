import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../app/store';
import { PageTitle, useLive } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import type { VstepExam } from '../../data/schema';
import { useBi } from '../../i18n';
import { db } from '../../services/storage';
import {
  gradeProductive,
  logVstepAttempt,
  SECTION_MINUTES,
  speakingScore,
  taskScore,
  writingScore,
  type ProductiveGrade,
  type VstepSkill,
} from '../../services/vstep';
import BandScale from './BandScale';
import ExamRoom, { tryEnterFullscreen, type ExamSubmission } from './ExamRoom';
import { exams } from './exams';
import { skillNames, useMark } from './format';
import Results from './Results';
import '../../styles/vstep.css';

type PageView = 'hub' | 'exam' | 'results';

export default function MockTest() {
  const bi = useBi();
  const mark = useMark();
  const language = useApp((s) => s.settings.language);
  const [selectedId, setSelectedId] = useState(() => exams[0]?.id ?? '');
  const activeExam: VstepExam | undefined =
    exams.find((e) => e.id === selectedId) ?? exams[0];

  const [view, setView] = useState<PageView>('hub');
  const [runKey, setRunKey] = useState(0);
  const [submission, setSubmission] = useState<ExamSubmission | null>(null);
  const [grade, setGrade] = useState<ProductiveGrade | null>(null);
  const [grading, setGrading] = useState(false);
  const [kept, setKept] = useState(false);
  const recorded = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const { value: recentAttempts } = useLive(async () => {
    const all = await db.attempts.toArray();
    return all
      .filter((a) => a.label.startsWith('VSTEP · '))
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 12);
  }, [view, kept]);

  const recordMarks = (exam: VstepExam, sub: ExamSubmission, result: ProductiveGrade) => {
    if (recorded.current) return;
    recorded.current = true;
    setKept(true);
    const since = (s: VstepSkill) => {
      const t = sub.timing[s];
      return Date.now() - Math.max(1000, (t?.ended ?? 0) - (t?.started ?? 0));
    };
    const writingMark = writingScore(
      taskScore(result.task1.criteria),
      taskScore(result.task2.criteria),
    );
    void logVstepAttempt('writing', writingMark, since('writing'), exam).catch(() => undefined);
    if (sub.spoken && result.speaking) {
      void logVstepAttempt(
        'speaking',
        speakingScore(result.speaking.criteria),
        since('speaking'),
        exam,
      ).catch(() => undefined);
    }
  };

  const runGrading = async (exam: VstepExam, sub: ExamSubmission) => {
    setGrading(true);
    const result = await gradeProductive(
      exam,
      { task1: sub.writing.task1, task2: sub.writing.task2, speaking: sub.spoken },
      language,
    );
    if (!mounted.current) return;
    setGrade(result);
    setGrading(false);
    if (result.source === 'ai' || result.fallback !== 'unavailable') {
      recordMarks(exam, sub, result);
    }
  };

  const startExam = () => {
    if (!activeExam) return;
    tryEnterFullscreen();
    recorded.current = false;
    setSubmission(null);
    setGrade(null);
    setGrading(false);
    setKept(false);
    setRunKey((k) => k + 1);
    setView('exam');
  };

  const handleCompleteAllParts = (sub: ExamSubmission) => {
    setSubmission(sub);
    if (activeExam) void runGrading(activeExam, sub);
  };

  const handleFinishToScoreScreen = () => {
    setView('results');
    window.scrollTo?.(0, 0);
  };

  const handleLeaveToHub = () => {
    if (activeExam && submission && grade && !recorded.current) {
      recordMarks(activeExam, submission, grade);
    }
    setView('hub');
  };

  const sectionSpecs = useMemo(
    () => [
      {
        skill: 'listening' as const,
        minutes: SECTION_MINUTES.listening,
        title: bi('Nghe (Listening)', 'Listening'),
        detail: bi(
          '3 phần · 35 câu trắc nghiệm (8 thông báo ngắn, 3 hội thoại, 3 bài nói). Mỗi đoạn chỉ phát một lần.',
          '3 parts · 35 multiple-choice questions across announcements, conversations and talks. Each recording plays once.',
        ),
        formula: bi(
          'Tính điểm: (Số câu đúng / 35) × 10, làm tròn 0,5',
          'Score: (correct / 35) × 10, rounded to 0.5',
        ),
      },
      {
        skill: 'reading' as const,
        minutes: SECTION_MINUTES.reading,
        title: bi('Đọc (Reading)', 'Reading'),
        detail: bi(
          '4 bài đọc học thuật (~400–500 từ/bài) · 40 câu trắc nghiệm đọc hiểu và suy luận.',
          '4 academic passages (about 400–500 words each) · 40 comprehension questions.',
        ),
        formula: bi(
          'Tính điểm: (Số câu đúng / 40) × 10, làm tròn 0,5',
          'Score: (correct / 40) × 10, rounded to 0.5',
        ),
      },
      {
        skill: 'writing' as const,
        minutes: SECTION_MINUTES.writing,
        title: bi('Viết (Writing)', 'Writing'),
        detail: bi(
          'Bài 1 (~20 phút): viết thư/email tối thiểu 120 từ. Bài 2 (~40 phút): viết luận tối thiểu 250 từ.',
          'Task 1 (~20 min): letter or email (120+ words). Task 2 (~40 min): essay (250+ words).',
        ),
        formula: bi(
          'Tính điểm: (Bài 1 + 2 × Bài 2) / 3, làm tròn 0,5',
          'Score: (Task 1 + 2 × Task 2) / 3, rounded to 0.5',
        ),
      },
      {
        skill: 'speaking' as const,
        minutes: SECTION_MINUTES.speaking,
        title: bi('Nói (Speaking)', 'Speaking'),
        detail: bi(
          'Phần 1: Tương tác xã hội (3′) · Phần 2: Thảo luận giải pháp (4′, chuẩn bị 1′) · Phần 3: Phát triển chủ đề (5′, chuẩn bị 1′).',
          'Part 1: Social interaction (3′) · Part 2: Solution discussion (4′, 1′ prep) · Part 3: Topic development (5′, 1′ prep).',
        ),
        formula: bi(
          'Tính điểm: Trung bình 5 tiêu chí VSTEP, làm tròn 0,5',
          'Score: Average of 5 VSTEP criteria, rounded to 0.5',
        ),
      },
    ],
    [bi],
  );

  if (!activeExam) {
    return (
      <div className="vstep-hub">
        <PageTitle title={bi('Thi thử VSTEP', 'VSTEP Mock Test')} />
        <p className="notice">{bi('Chưa có đề thi thử nào.', 'No mock exams are available yet.')}</p>
      </div>
    );
  }

  // Full-screen exam room portal sits over the app shell while taking sections 1–4.
  if (view === 'exam') {
    return (
      <ExamRoom
        key={runKey}
        exam={activeExam}
        onComplete={handleCompleteAllParts}
        onFinishToResults={handleFinishToScoreScreen}
        onExit={handleLeaveToHub}
      />
    );
  }

  // Scoring screen ("Màn hình tính điểm") shown cleanly after clicking "Kết thúc bài thi".
  if (view === 'results' && submission) {
    return (
      <div className="vstep-score-shell">
        <PageTitle
          title={bi('Màn hình tính điểm VSTEP', 'VSTEP Score Report')}
          meta={activeExam.title}
        />
        <div className="vstep-score-topbar">
          <div>
            <strong>{bi('Kết quả bài thi thử 4 kỹ năng', 'Four-skill VSTEP results')}</strong>
            <p className="focus-meta">
              {bi(
                'Thang điểm 0–10 làm tròn đến 0,5 theo chuẩn Bộ GD&ĐT (QĐ 729/QĐ-BGDĐT).',
                '10-point scale rounded to 0.5 under official VSTEP rules (B1–C1).',
              )}
            </p>
          </div>
          <div className="vstep-score-topbar-actions">
            <button type="button" className="button" onClick={handleLeaveToHub}>
              {bi('Về trang Thi thử', 'Back to Mock test')}
            </button>
            <button
              type="button"
              className="button primary"
              disabled={grading}
              onClick={startExam}
            >
              {bi('Thi lại', 'Take the test again')}
            </button>
          </div>
        </div>

        <Results
          exam={activeExam}
          answers={submission.answers}
          writing={submission.writing}
          spoken={submission.spoken}
          skipped={submission.skipped}
          speakingMode={submission.speakingMode}
          grade={grade}
          grading={grading}
          kept={kept}
          onRegrade={() => void runGrading(activeExam, submission)}
          onKeep={() => grade && recordMarks(activeExam, submission, grade)}
        />
      </div>
    );
  }

  const totalMinutes =
    SECTION_MINUTES.listening +
    SECTION_MINUTES.reading +
    SECTION_MINUTES.writing +
    SECTION_MINUTES.speaking;

  return (
    <div className="vstep-hub">
      <PageTitle
        title={bi('Thi thử VSTEP', 'VSTEP Mock Test')}
        meta={bi(
          `4 kỹ năng · ${totalMinutes} phút · Thang điểm B1–C1`,
          `4 skills · ${totalMinutes} minutes · VSTEP 3–5 scale`,
        )}
      />

      <section className="vstep-hero" aria-labelledby="vstep-hero-heading">
        <div className="vstep-hero-top">
          <span className="vstep-hero-eyebrow">
            <SkillIcon skill="vstep" size={16} />
            {bi('Chuẩn định dạng VSTEP B1–C1 · QĐ 729/QĐ-BGDĐT', 'Official VSTEP 3–5 Format')}
          </span>
        </div>

        <div>
          <h2 id="vstep-hero-heading" className="vstep-hero-title">
            {bi(
              'Phòng thi thử toàn màn hình đủ 4 kỹ năng Nghe · Đọc · Viết · Nói',
              'Full-screen four-skill mock test: Listening, Reading, Writing & Speaking',
            )}
          </h2>
          <p className="vstep-hero-lead">
            {bi(
              'Mỗi phần thi có đồng hồ đếm ngược riêng theo đúng chuẩn thời gian VSTEP. Hoàn thành và bấm Nộp bài từng phần để sang kỹ năng tiếp theo; sau khi nộp đủ cả 4 phần, bấm Kết thúc bài thi để thoát ra màn hình tính điểm.',
              'Each section runs on its official VSTEP timer. Hand in one section to move straight to the next; after all four sections, click Finish test to exit to your score report.',
            )}
          </p>
        </div>

        <div className="vstep-hero-meta">
          <span className="vstep-hero-pill">
            <SkillIcon skill="clock" size={15} />
            {bi(`Tổng ${totalMinutes} phút`, `${totalMinutes} minutes total`)}
          </span>
          <span className="vstep-hero-pill">
            <SkillIcon skill="fullscreen" size={15} />
            {bi('Giao diện full màn hình', 'Full-screen mode')}
          </span>
          <span className="vstep-hero-pill">
            <SkillIcon skill="chart" size={15} />
            {bi('Quy đổi bậc 3–5 (B1 · B2 · C1)', 'Scaled B1 · B2 · C1 grading')}
          </span>
        </div>

        <div className="vstep-hero-actions">
          <div className="vstep-exam-picker" role="group" aria-label={bi('Chọn đề thi', 'Choose test')}>
            {exams.map((exam) => (
              <button
                key={exam.id}
                type="button"
                className="vstep-exam-choice"
                aria-pressed={exam.id === activeExam.id}
                onClick={() => setSelectedId(exam.id)}
              >
                <SkillIcon skill="vstep" size={16} />
                <span>{exam.title}</span>
              </button>
            ))}
          </div>

          <button type="button" className="vstep-start-btn" onClick={startExam}>
            <SkillIcon skill="play" size={18} />
            <span>{bi('Bắt đầu thi', 'Start test')}</span>
          </button>
        </div>
      </section>

      <section aria-labelledby="vstep-structure-title">
        <h2 id="vstep-structure-title" className="vstep-section-title">
          {bi('Cấu trúc thời gian và cách tính điểm từng phần', 'Section timers & VSTEP scoring')}
        </h2>
        <div className="vstep-blueprint">
          {sectionSpecs.map((spec) => (
            <article key={spec.skill} className="vstep-skill-card" data-skill={spec.skill}>
              <div className="vstep-skill-head">
                <span className="vstep-skill-badge">
                  <span className="vstep-tile" aria-hidden="true">
                    <SkillIcon skill={spec.skill} size={18} />
                  </span>
                  <span>{spec.title}</span>
                </span>
                <span className="vstep-time-pill">
                  {spec.minutes} {bi('phút', 'min')}
                </span>
              </div>
              <p>{spec.detail}</p>
              <div className="vstep-skill-formula">{spec.formula}</div>
            </article>
          ))}
        </div>
      </section>

      <div className="vstep-hub-grid">
        <section className="vstep-card" aria-labelledby="vstep-scale-title">
          <h3 id="vstep-scale-title">
            {bi('Quy đổi điểm tổng kết & Xếp bậc VSTEP', 'Overall score & VSTEP band scale')}
          </h3>
          <p className="muted" style={{ margin: 0 }}>
            {bi(
              'Điểm tổng kết = trung bình cộng 4 kỹ năng (Nghe + Đọc + Viết + Nói) / 4, làm tròn đến 0,5 gần nhất (ví dụ 6,25 → 6,5; 6,75 → 7,0).',
              'Overall mark = mean of Listening, Reading, Writing and Speaking, rounded to the nearest 0.5 (quarter points round up).',
            )}
          </p>
          <BandScale />
          <ol className="vstep-rules-list">
            <li>
              {bi(
                'Thi lần lượt 4 phần theo đúng thứ tự: Nghe (40′) → Đọc (60′) → Viết (60′) → Nói (12′).',
                'Take the four sections in order: Listening (40′) → Reading (60′) → Writing (60′) → Speaking (12′).',
              )}
            </li>
            <li>
              {bi(
                'Bấm Nộp bài (hoặc hết giờ tự nộp) để chuyển sang phần tiếp theo; phần đã nộp không quay lại sửa.',
                'Hand in each section (or finish on the clock) to move to the next; submitted sections lock.',
              )}
            </li>
            <li>
              {bi(
                'Khi đã đăng nhập, Viết và Nói được AI chấm theo tiêu chí VSTEP; khi chưa đăng nhập hoặc ngoại tuyến, hệ thống ước lượng offline tối đa 8,0.',
                'When signed in, AI marks Writing and Speaking on VSTEP rubrics; offline or as guest, rule-based estimates reach up to 8.0.',
              )}
            </li>
          </ol>
        </section>

        <section className="vstep-card" aria-labelledby="vstep-history-title">
          <h3 id="vstep-history-title">{bi('Kết quả thi thử gần đây', 'Recent mock test scores')}</h3>
          {recentAttempts && recentAttempts.length > 0 ? (
            <ul className="vstep-history-list">
              {recentAttempts.map((item) => (
                <li key={item.id} className="vstep-history-row">
                  <div>
                    <strong>{bi(...skillNames[item.skill as VstepSkill])}</strong>
                    <div className="muted" style={{ fontSize: '0.8125rem' }}>
                      {new Date(item.timestamp).toLocaleDateString(
                        language === 'vi' ? 'vi-VN' : 'en-US',
                      )}
                    </div>
                  </div>
                  <span className="vstep-history-mark">{mark(item.score / 10)}/10</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              {bi(
                'Chưa có lượt thi thử nào trên thiết bị này. Bấm “Bắt đầu thi” để làm bài thi thử đầu tiên.',
                'No mock test records on this device yet. Click “Start test” to take your first full exam.',
              )}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
