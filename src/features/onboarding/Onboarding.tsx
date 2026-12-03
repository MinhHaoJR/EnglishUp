import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../app/store';
import { CURRENT_ONBOARDING_VERSION, hasCompletedMandatoryOnboarding } from '../../app/gate';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { roadmaps } from '../../data/content';
import type { Level } from '../../data/schema';
import { useBi } from '../../i18n';
import {
  nextPlacementQuestion,
  PLACEMENT_QUESTIONS,
  recommendOnboardingRoadmap,
  scorePlacement,
  type PlacementQuestion,
} from '../../services/placement';
import { useAuth } from '../../services/auth';
import { syncNow } from '../../services/sync';
import { logAttempt, type OnboardingProfile } from '../../services/storage';
import { TutorAvatar } from '../assistant/Chat';
import { LevelLadder } from '../roadmap/LevelLadder';
import { GateIcon, worldOf } from '../roadmap/worlds';

type Purpose = OnboardingProfile['purpose'];
type SelfLevel = OnboardingProfile['selfLevel'];

/**
 * What the level check found. It travels in the page's history entry, so the result stays on
 * screen when the app shell replaces the gate after the profile is saved, and after a reload.
 */
type PlacementOutcome = { level: Level | null; correct: number; total: number; roadmapId: string };

type ChoiceOption<T extends string | number> = {
  value: T;
  icon: IconName;
  skill: string;
  badge?: [string, string];
  viTitle: string;
  enTitle: string;
  viDesc: string;
  enDesc: string;
};

const purposeOptions: ChoiceOption<Purpose>[] = [
  {
    value: 'communication',
    icon: 'speaking',
    skill: 'speaking',
    badge: ['Phổ biến', 'Popular'],
    viTitle: 'Giao tiếp hằng ngày & du lịch',
    enTitle: 'Everyday speaking & travel',
    viDesc: 'Nghe nói tự nhiên trong cuộc sống và khi đi nước ngoài.',
    enDesc: 'Speak and understand naturally in daily life and travel.',
  },
  {
    value: 'work',
    icon: 'writing',
    skill: 'writing',
    viTitle: 'Công việc & sự nghiệp',
    enTitle: 'Work & career growth',
    viDesc: 'Viết email chuyên nghiệp, họp hành và thuyết trình tự tin.',
    enDesc: 'Handle emails, meetings and workplace communication clearly.',
  },
  {
    value: 'exam',
    icon: 'grammar',
    skill: 'grammar',
    viTitle: 'Học tập & chứng chỉ',
    enTitle: 'Study & proficiency exams',
    viDesc: 'Củng cố từ vựng học thuật, ngữ pháp và đọc viết chuẩn mực.',
    enDesc: 'Build academic vocabulary, grammar accuracy and test readiness.',
  },
  {
    value: 'personal',
    icon: 'reading',
    skill: 'reading',
    viTitle: 'Phát triển bản thân & giải trí',
    enTitle: 'Personal growth & media',
    viDesc: 'Đọc sách, xem phim và nghe podcast tiếng Anh dễ dàng.',
    enDesc: 'Enjoy books, films and podcasts directly in English.',
  },
];

const selfLevelOptions: ChoiceOption<SelfLevel>[] = [
  {
    value: 'beginner',
    icon: 'vocabulary',
    skill: 'vocabulary',
    viTitle: 'Mới bắt đầu hoàn toàn',
    enTitle: 'Complete beginner',
    viDesc: 'Chưa có nền tảng hoặc học lại từ đầu từ chữ cái, từ cơ bản.',
    enDesc: 'Starting from scratch or rebuilding core basics.',
  },
  {
    value: 'basic',
    icon: 'listening',
    skill: 'listening',
    viTitle: 'Biết tiếng Anh cơ bản',
    enTitle: 'Basic foundation',
    viDesc: 'Biết từ quen thuộc và mẫu câu đơn giản, giao tiếp ngắn.',
    enDesc: 'Know common words and simple everyday expressions.',
  },
  {
    value: 'intermediate',
    icon: 'reading',
    skill: 'reading',
    viTitle: 'Trung bình — Giao tiếp khá',
    enTitle: 'Intermediate',
    viDesc: 'Đọc hiểu ý chính tốt, muốn phản xạ nói và viết mạch lạc hơn.',
    enDesc: 'Follow main ideas well and want smoother speaking and writing.',
  },
  {
    value: 'advanced',
    icon: 'roadmap',
    skill: 'speaking',
    viTitle: 'Khá giỏi — Nâng cao',
    enTitle: 'Upper-intermediate / Advanced',
    viDesc: 'Đã nắm vững nền tảng, cần mở rộng sắc thái từ và lập luận sâu.',
    enDesc: 'Strong foundation, focusing on nuanced expression and fluency.',
  },
];

const dailyTimeOptions: ChoiceOption<number>[] = [
  {
    value: 30,
    icon: 'clock',
    skill: 'reading',
    viTitle: 'Khoảng 30 phút / ngày',
    enTitle: 'Around 30 minutes / day',
    viDesc: 'Nhẹ nhàng duy trì thói quen (0.5 giờ/ngày).',
    enDesc: 'About 0.5 hours daily to keep a steady habit.',
  },
  {
    value: 60,
    icon: 'clock',
    skill: 'vocabulary',
    badge: ['Khuyên dùng', 'Recommended'],
    viTitle: '1 tiếng / ngày',
    enTitle: '1 hour / day',
    viDesc: 'Cân bằng đủ từ vựng, nghe, nói, đọc, viết mỗi ngày.',
    enDesc: 'Balanced daily practice across core English skills.',
  },
  {
    value: 90,
    icon: 'bolt',
    skill: 'listening',
    viTitle: '1.5 tiếng / ngày',
    enTitle: '1.5 hours / day',
    viDesc: 'Tăng tốc rõ rệt qua từng chặng lộ trình trong vài tuần.',
    enDesc: 'Accelerate progress through roadmap stages each week.',
  },
  {
    value: 120,
    icon: 'bolt',
    skill: 'speaking',
    viTitle: 'Từ 2 tiếng / ngày trở lên',
    enTitle: '2+ hours / day',
    viDesc: 'Luyện tập chuyên sâu với cường độ cao hằng ngày.',
    enDesc: 'Intensive daily immersion and rapid mastery.',
  },
];

/**
 * Duolingo-style mandatory onboarding wizard:
 * - Chunky glossy top progress bar & back navigation
 * - Animated Tutor Tom mascot with speech bubble prompt
 * - Tactile 3D option tiles for goal, self-level, and daily study time
 * - Followed by a mandatory 7-question adaptive level check that starts at the self-rated level,
 *   then the result: the level, the path it chose and a button that opens the overview (/).
 */
export default function Onboarding() {
  const bi = useBi();
  const navigate = useNavigate();
  const location = useLocation();
  const outcome = (location.state as { placementOutcome?: PlacementOutcome } | null)
    ?.placementOutcome;
  const { settings, update } = useApp();
  const authEmail = useAuth((state) => state.email);
  const currentOnboarding =
    settings.onboarding?.version === CURRENT_ONBOARDING_VERSION ? settings.onboarding : undefined;

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [purpose, setPurpose] = useState<Purpose | null>(currentOnboarding?.purpose ?? null);
  const [selfLevel, setSelfLevel] = useState<SelfLevel | null>(
    currentOnboarding?.selfLevel ?? null,
  );
  const [dailyMinutes, setDailyMinutes] = useState<number | null>(
    currentOnboarding?.dailyMinutes ?? null,
  );

  const [questions, setQuestions] = useState<PlacementQuestion[] | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [saving, setSaving] = useState(false);

  // If a synced profile with completed current onboarding arrives from another device while idle, enter app.
  const initiallyOnboarded = hasCompletedMandatoryOnboarding(settings, authEmail);
  const firstTime = useRef(!initiallyOnboarded);
  useEffect(() => {
    if (firstTime.current && initiallyOnboarded && !questions && !saving) {
      navigate('/', { replace: true });
    }
  }, [initiallyOnboarded, questions, saving, navigate]);

  const surveySteps = [
    {
      title: bi('Bạn học tiếng Anh để làm gì?', 'Why are you learning English?'),
      hint: bi(
        'Tom sẽ ưu tiên chủ đề phù hợp với mục tiêu của bạn!',
        'Tom will prioritize topics that match your goal!',
      ),
      options: purposeOptions,
      value: purpose,
    },
    {
      title: bi('Trình độ hiện tại của bạn ở mức nào?', 'How much English do you know?'),
      hint: bi(
        'Chọn mức gần đúng nhất để Tom bắt đầu chuỗi câu hỏi phù hợp.',
        'Pick the closest match before your quick assessment questions.',
      ),
      options: selfLevelOptions,
      value: selfLevel,
    },
    {
      title: bi(
        'Bạn có thể học bao nhiêu tiếng một ngày?',
        'How much time can you study each day?',
      ),
      hint: bi(
        'Mục tiêu mỗi ngày sẽ giữ chuỗi streak luyện tập cho bạn!',
        'Your daily goal powers your study streak!',
      ),
      options: dailyTimeOptions,
      value: dailyMinutes,
    },
  ] as const;

  function beginQuiz() {
    if (!purpose || !selfLevel || !dailyMinutes) return;
    setQuestions([nextPlacementQuestion([], [], selfLevel)]);
    setAnswers([]);
    setStartedAt(Date.now());
  }

  async function answerQuiz(choice: number) {
    if (!questions || saving || !purpose || !selfLevel || !dailyMinutes) return;
    const nextAnswers = [...answers, choice];
    if (nextAnswers.length < PLACEMENT_QUESTIONS) {
      // Each answer decides the next question's level, so the questions are drawn one at a time.
      setQuestions([...questions, nextPlacementQuestion(questions, nextAnswers, selfLevel)]);
      setAnswers(nextAnswers);
      return;
    }

    const scored = scorePlacement(questions, nextAnswers);
    const recommendation = recommendOnboardingRoadmap(scored, selfLevel);
    const placementOutcome: PlacementOutcome = {
      level: recommendation.level,
      correct: scored.correct,
      total: scored.total,
      roadmapId: recommendation.roadmapId,
    };
    // The result shows at once and stays on screen while the profile is saved.
    navigate(location.pathname, { replace: true, state: { placementOutcome } });
    const signedInEmail = useAuth.getState().email;
    setSaving(true);
    try {
      const now = Date.now();
      await logAttempt(
        'grammar',
        scored.score,
        startedAt || now,
        `Đánh giá đầu vào / Initial assessment: ${recommendation.level ?? '< A1'}`,
      );
      await update({
        accountEmail: signedInEmail ? signedInEmail.trim().toLowerCase() : undefined,
        dailyGoal: Math.min(120, Math.max(10, dailyMinutes)),
        onboarding: {
          purpose,
          selfLevel,
          dailyMinutes,
          completedAt: now,
          version: CURRENT_ONBOARDING_VERSION,
        },
        placement: { level: recommendation.level, score: scored.score, at: now },
        roadmap: { id: recommendation.roadmapId, done: settings.roadmap?.done ?? {} },
      });
    } finally {
      setSaving(false);
    }
    // The account copy and points follow in the background; syncNow reports its own errors.
    if (signedInEmail) void syncNow();
  }

  if (outcome)
    return (
      <PlacementResult
        outcome={outcome}
        saving={saving}
        onStart={() => navigate('/', { replace: true })}
      />
    );

  if (questions) {
    const index = answers.length;
    const question = questions[index];
    const [before, after] = question.prompt.split('___');
    const totalSteps = 3 + PLACEMENT_QUESTIONS;
    const fillPct = Math.round(((3 + index + 0.5) / totalSteps) * 100);
    const cheer =
      index === PLACEMENT_QUESTIONS - 1
        ? bi('Sắp hoàn tất rồi! Chọn đáp án cuối cùng nào!', 'Almost there! Keep going!')
        : index >= Math.floor(PLACEMENT_QUESTIONS / 2)
          ? bi('Bạn làm tốt lắm! Tiếp tục giữ nhịp nhé!', 'Great pace! Keep going!')
          : bi(
              'Chọn đáp án đúng nhất để Tom đo chính xác trình độ nha!',
              'Pick the best answer so Tom can gauge your level!',
            );

    return (
      <section className="duo-stage" aria-labelledby="onboarding-quiz-prompt" key={`quiz-${index}`}>
        {/* Top bar: glossy Duolingo progress track */}
        <div className="duo-top">
          <span className="duo-phase-tag">{bi('Phần 2/2 · Đánh giá', 'Part 2/2 · Check')}</span>
          <div
            className="duo-track"
            role="progressbar"
            aria-valuenow={index + 1}
            aria-valuemin={1}
            aria-valuemax={PLACEMENT_QUESTIONS}
          >
            <div className="duo-fill" style={{ width: `${fillPct}%` }} />
          </div>
          <span className="duo-counter">
            {bi('Câu', 'Question')} {index + 1}/{PLACEMENT_QUESTIONS}
          </span>
        </div>

        {/* Mascot Tom + Speech bubble */}
        <div className="duo-mascot-row">
          <div className="duo-mascot">
            <TutorAvatar size={74} busy interactive />
          </div>
          <div className="duo-bubble">
            <p className="duo-bubble-sub">{cheer}</p>
            <span className="duo-prompt-tag">
              {question.kind === 'grammar'
                ? bi('Hoàn thành câu', 'Complete the sentence')
                : bi('Chọn nghĩa của từ', 'Choose the meaning')}
            </span>
          </div>
        </div>

        {/* Question card + chunky 3D options */}
        <div className="duo-quiz-body">
          <h2 id="onboarding-quiz-prompt" lang="en" className="duo-quiz-sentence">
            {question.kind === 'grammar' ? (
              <>
                {before}
                <span className="duo-blank">
                  <span className="sr-only">___</span>
                </span>
                {after}
              </>
            ) : (
              question.prompt
            )}
          </h2>

          <div className="duo-choices">
            {question.options.map((option, i) => (
              <button
                key={`${index}-${i}`}
                type="button"
                className="duo-choice"
                disabled={saving}
                lang={question.kind === 'grammar' ? 'en' : undefined}
                onClick={() => void answerQuiz(i)}
              >
                <span className="duo-key" aria-hidden="true">
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="duo-choice-text">{option}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="duo-foot">
          <span className="duo-foot-hint">
            {bi(
              'Câu hỏi bắt buộc — chọn 1 đáp án để tiếp tục',
              'Mandatory step — choose one option',
            )}
          </span>
        </div>
      </section>
    );
  }

  const current = surveySteps[step];
  const hasChoice = current.value !== null;
  const surveyFill = Math.round(((step + (hasChoice ? 1 : 0.35)) / 9) * 100);

  return (
    <section className="duo-stage" aria-labelledby="onboarding-survey-title" key={`step-${step}`}>
      {/* Top progress bar like Duolingo */}
      <div className="duo-top">
        {step > 0 ? (
          <button
            type="button"
            className="duo-back"
            aria-label={bi('Quay lại', 'Back')}
            onClick={() => setStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2) : s))}
          >
            <SkillIcon skill="arrow" size={18} />
          </button>
        ) : (
          <span className="duo-phase-tag">{bi('Phần 1/2 · Khảo sát', 'Part 1/2 · Profile')}</span>
        )}
        <div
          className="duo-track"
          role="progressbar"
          aria-valuenow={step + 1}
          aria-valuemin={1}
          aria-valuemax={3}
        >
          <div className="duo-fill" style={{ width: `${surveyFill}%` }} />
        </div>
        <span className="duo-counter">
          {bi('Bước', 'Step')} {step + 1}/3
        </span>
      </div>

      {/* Tutor Tom mascot + Comic speech bubble */}
      <div className="duo-mascot-row">
        <div className="duo-mascot">
          <TutorAvatar size={78} interactive />
        </div>
        <div className="duo-bubble">
          <h1 id="onboarding-survey-title">{current.title}</h1>
          <p className="duo-bubble-sub">{current.hint}</p>
        </div>
      </div>

      {/* Tactile 3D Duolingo option tiles */}
      <div className="duo-options" role="radiogroup" aria-labelledby="onboarding-survey-title">
        {current.options.map((opt) => {
          const picked = current.value === opt.value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              role="radio"
              aria-checked={picked}
              data-skill={opt.skill}
              className={picked ? 'duo-option picked' : 'duo-option'}
              onClick={() => {
                if (step === 0) setPurpose(opt.value as Purpose);
                else if (step === 1) setSelfLevel(opt.value as SelfLevel);
                else setDailyMinutes(opt.value as number);
              }}
            >
              <span className="line-tile" aria-hidden="true">
                <SkillIcon skill={opt.icon} size={20} />
              </span>
              <span className="duo-option-copy">
                <span className="duo-option-top">
                  <strong>{bi(opt.viTitle, opt.enTitle)}</strong>
                  {opt.badge && <span className="duo-badge">{bi(...opt.badge)}</span>}
                </span>
                <small>{bi(opt.viDesc, opt.enDesc)}</small>
              </span>
              <span className="duo-check" aria-hidden="true">
                {picked && <SkillIcon skill="check" size={14} />}
              </span>
            </button>
          );
        })}
      </div>

      {/* Duolingo tactile Continue footer bar */}
      <div className="duo-foot">
        <span className="duo-foot-hint">
          {hasChoice
            ? bi('Tuyệt vời! Bấm Tiếp tục nhé.', 'Awesome! Tap Continue.')
            : bi('Chọn 1 phương án để mở khoá bước tiếp theo', 'Pick an option to continue')}
        </span>
        <button
          type="button"
          className="duo-continue"
          disabled={!hasChoice}
          onClick={() => {
            if (step < 2) setStep((s) => (s + 1) as 0 | 1 | 2);
            else beginQuiz();
          }}
        >
          {step < 2
            ? bi('Tiếp tục', 'Continue')
            : bi('Làm câu hỏi đánh giá bắt buộc', 'Start assessment questions')}
          <SkillIcon skill="arrow" size={16} />
        </button>
      </div>
    </section>
  );
}

/** The end of the level check: the level found, where it sits from A1 to C2, and the path it chose. */
function PlacementResult({
  outcome,
  saving,
  onStart,
}: {
  outcome: PlacementOutcome;
  saving: boolean;
  onStart: () => void;
}) {
  const bi = useBi();
  const title = useRef<HTMLHeadingElement>(null);
  // The answer button that had focus is gone, so focus moves to the result.
  useEffect(() => {
    title.current?.focus();
  }, []);
  const path = roadmaps.find((r) => r.id === outcome.roadmapId);
  const world = worldOf(outcome.roadmapId);

  return (
    <section className="duo-stage duo-result" aria-labelledby="onboarding-result-title">
      <div className="duo-top">
        <span className="duo-phase-tag">{bi('Hoàn tất', 'Done')}</span>
        <div className="duo-track" aria-hidden="true">
          <div className="duo-fill" style={{ width: '100%' }} />
        </div>
        <span className="duo-counter">
          {bi(
            `Đúng ${outcome.correct}/${outcome.total} câu`,
            `${outcome.correct}/${outcome.total} right`,
          )}
        </span>
      </div>

      <div className="duo-mascot-row">
        <div className="duo-mascot">
          <TutorAvatar size={74} interactive />
        </div>
        <div className="duo-bubble">
          <h1 id="onboarding-result-title" ref={title} tabIndex={-1}>
            {bi('Trình độ của bạn', 'Your level')}: {outcome.level ?? bi('Dưới A1', 'Below A1')}
          </h1>
          <p className="duo-bubble-sub">
            {bi(
              'Tom đã chọn lộ trình hợp với trình độ này. Bấm Bắt đầu lộ trình để vào trang Tổng quan.',
              'Tom picked the path that fits this level. Press Start my path to open your overview.',
            )}
          </p>
        </div>
      </div>

      {path && (
        <>
          <LevelLadder level={outcome.level} from={path.from} to={path.to} />
          <div className="duo-result-path">
            <span className="duo-result-emblem" aria-hidden="true">
              <GateIcon theme={world.theme} size={30} />
            </span>
            <span className="duo-result-copy">
              <strong>{bi(path.title.vi, path.title.en)}</strong>
              <span>
                {bi(`Thế giới ${world.number}`, `World ${world.number}`)}: {bi(...world.name)} ·{' '}
                {bi(`${path.weeks} tuần`, `${path.weeks} weeks`)}
              </span>
            </span>
          </div>
        </>
      )}

      <div className="duo-foot">
        <span className="duo-foot-hint" role="status">
          {saving
            ? bi('Đang lưu kết quả…', 'Saving your result…')
            : bi('Đã lưu kết quả vào hồ sơ của bạn', 'Your result is saved')}
        </span>
        <button type="button" className="duo-continue" disabled={saving} onClick={onStart}>
          {bi('Bắt đầu lộ trình', 'Start my path')}
          <SkillIcon skill="arrow" size={16} />
        </button>
      </div>
    </section>
  );
}
