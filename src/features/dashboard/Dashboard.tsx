import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { Notice } from '../../components/shared';
import { useBi, useT } from '../../i18n';
import type { Period } from '../../services/community';
import type { DailyTask } from '../../services/daily';
import type { Reason } from '../../services/recommend';
import { dayKey } from '../../services/srs';
import { useSync } from '../../services/sync';
import { useDailySummary } from '../../services/useDailySummary';
import { League, useBoard } from './League';
import { MyPath } from './MyPath';
import '../../styles/dashboard.css';

const WEEKDAYS = {
  vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};
/** The day the confetti last played in this tab, so it celebrates once and not on every visit. */
const CELEBRATED = 'englishup.dashboard.celebrated';
const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  x: Math.round(Math.sin(i * 2.4) * 170),
  y: -Math.round(70 + ((i * 37) % 80)),
  r: (i * 67) % 360,
  c: ['#f5b82e', '#1860c2', '#16a34a', '#ec4a13', '#0e8581', '#be185d'][i % 6],
  d: (i % 6) * 45,
}));

type TaskView = {
  key: string;
  skill: string;
  icon: IconName;
  category: string;
  title: string;
  meta: string;
  detail: string;
  estimate: string | null;
  side: string;
  meter: number;
  to: string;
};

export default function Dashboard() {
  const t = useT();
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const points = useSync((state) => state.points);

  const { attempts, error, goal, signedIn, progress, streak, week, plan, tasks } =
    useDailySummary('en');

  const doneCount = tasks.filter((task) => task.done).length;
  const remainingCount = tasks.length - doneCount;
  const allDone = doneCount === tasks.length;
  const nextSkill = tasks.find(
    (task): task is Extract<DailyTask, { kind: 'skill' }> => task.kind === 'skill' && !task.done,
  )?.step.skill;
  const practiceTo = `/${nextSkill ?? plan[0]?.skill ?? 'vocabulary'}`;
  const nextIndex = tasks.findIndex((task) => !task.done);

  const [period, setPeriod] = useState<Period>('week');
  const weekBoard = useBoard(signedIn, 'week');
  const allBoard = useBoard(signedIn && period === 'all', 'all');
  const shownBoard = period === 'week' ? weekBoard : allBoard;
  const weekLoad = weekBoard.load;
  const myWeek =
    weekLoad?.status === 'ready' ? weekLoad.board.entries.find((e) => e.isMe) : undefined;

  const today = dayKey();
  const [celebrate] = useState(() => {
    try {
      return sessionStorage.getItem(CELEBRATED) !== today;
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (!allDone) return;
    try {
      sessionStorage.setItem(CELEBRATED, today);
    } catch {
      // Private windows may refuse storage; the confetti then simply plays again.
    }
  }, [allDone, today]);

  const language = settings.language === 'vi' ? 'vi' : 'en';
  const locale = language === 'vi' ? 'vi-VN' : 'en-US';
  const hour = new Date().getHours();
  const greetingVi =
    hour >= 4 && hour < 11
      ? 'Chào buổi sáng'
      : hour >= 11 && hour < 14
        ? 'Chào buổi trưa'
        : hour >= 14 && hour < 18
          ? 'Chào buổi chiều'
          : 'Chào buổi tối';
  const greetingEn =
    hour >= 4 && hour < 12
      ? 'Good morning'
      : hour >= 12 && hour < 18
        ? 'Good afternoon'
        : 'Good evening';
  const name = myWeek?.displayName;
  const date = new Date().toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const minutesToday = Math.floor(progress.todaySeconds / 60);
  const goalShare = goal > 0 ? Math.min(1, progress.todaySeconds / (goal * 60)) : 0;

  const why = (reason: Reason) => {
    switch (reason.kind) {
      case 'due':
        return bi(
          `${reason.cards} thẻ đã đến hạn ôn`,
          `${reason.cards} ${reason.cards === 1 ? 'card' : 'cards'} due for review`,
        );
      case 'new':
        return bi('Bạn chưa thử kỹ năng này', 'You have not tried this skill yet');
      case 'weak':
        return bi(
          `Điểm gần đây ${reason.average}%, luyện thêm sẽ tiến bộ`,
          `Recent score ${reason.average}%, more practice will help`,
        );
      case 'stale':
        return bi(`${reason.days} ngày chưa luyện`, `Not practised for ${reason.days} days`);
      case 'keep':
        return bi(`Giữ phong độ ${reason.average}%`, `Keep up your ${reason.average}%`);
    }
  };

  const taskView = (task: DailyTask): TaskView => {
    switch (task.kind) {
      case 'skill':
        return {
          key: task.step.skill,
          skill: task.step.skill,
          icon: task.step.skill,
          category: bi('Kỹ năng ưu tiên', 'Priority skill'),
          title: t(task.step.skill),
          meta: task.done ? bi('Đã luyện hôm nay', 'Practised today') : why(task.step.reason),
          detail: task.done
            ? bi(
                `Hôm nay: ${task.sessions} bài · cao nhất ${task.bestScore ?? 0}% · ${task.minutesSpent} phút`,
                `Today: ${task.sessions} ${task.sessions === 1 ? 'session' : 'sessions'} · best ${task.bestScore ?? 0}% · ${task.minutesSpent}m`,
              )
            : bi(
                `Mục tiêu: hoàn thành ${task.targetSessions} bài luyện`,
                `Target: finish ${task.targetSessions} practice lesson`,
              ),
          estimate: `~${task.step.minutes} ${t('minutes')}`,
          side: `${task.done ? task.targetSessions : task.sessions}/${task.targetSessions}`,
          meter: task.done ? 1 : 0,
          to: `/${task.step.skill}`,
        };
      case 'score': {
        const gap = Math.max(0, task.target - task.best);
        return {
          key: 'score',
          skill: 'score',
          icon: 'star',
          category: bi('Độ chính xác', 'Accuracy'),
          title: bi(
            `Đạt từ ${task.target}% trong một bài`,
            `Score ${task.target}% or more in a lesson`,
          ),
          meta: task.best
            ? bi(`Cao nhất hôm nay ${task.best}%`, `Best today ${task.best}%`)
            : bi('Chưa có bài nào hôm nay', 'No lesson yet today'),
          detail: task.done
            ? bi(
                `Đã có ${task.qualifyingCount} bài đạt ≥${task.target}% trong hôm nay`,
                `${task.qualifyingCount} ${task.qualifyingCount === 1 ? 'lesson' : 'lessons'} at ≥${task.target}% today`,
              )
            : task.lessonsToday > 0
              ? bi(
                  `Cần thêm ${gap}% ở một lượt luyện bất kỳ để đạt mốc ${task.target}%`,
                  `Need ${gap}% more on any lesson to reach ${task.target}%`,
                )
              : bi(
                  `Hoàn thành 1 bài luyện bất kỳ với điểm từ ${task.target}%`,
                  `Finish any lesson with a score of ${task.target}% or higher`,
                ),
          estimate: bi(`Mốc ${task.target}%`, `Target ${task.target}%`),
          side: `${task.best}/${task.target}%`,
          meter: Math.min(1, task.best / task.target),
          to: practiceTo,
        };
      }
      case 'goal': {
        const remainingMinutes = Math.max(1, task.target - task.minutes);
        return {
          key: 'goal',
          skill: 'goal',
          icon: 'goal',
          category: bi('Thời lượng ngày', 'Daily study time'),
          title: bi(`Học đủ ${task.target} phút`, `Study for ${task.target} minutes`),
          meta: task.done
            ? bi(`Đã học ${task.minutes} phút hôm nay`, `${task.minutes} minutes today`)
            : bi(
                `Đã học ${task.minutes}/${task.target} phút`,
                `${task.minutes} of ${task.target} minutes done`,
              ),
          detail: task.done
            ? bi(
                `Hoàn thành qua ${task.lessonsToday} lượt luyện hôm nay`,
                `Completed across ${task.lessonsToday} ${task.lessonsToday === 1 ? 'session' : 'sessions'} today`,
              )
            : task.lessonsToday > 0
              ? bi(
                  `Còn khoảng ${remainingMinutes} phút luyện tập nữa để giữ streak`,
                  `About ${remainingMinutes} min remaining to complete today’s goal`,
                )
              : bi(
                  `Tính tổng thời gian từ lộ trình học và các bài luyện kỹ năng`,
                  `Counts study time across your roadmap and skill lessons`,
                ),
          estimate: `${task.target} ${t('minutes')}`,
          side: `${task.minutes}/${task.target}m`,
          meter: task.target ? Math.min(1, task.seconds / (task.target * 60)) : 0,
          to: practiceTo,
        };
      }
    }
  };

  const weekMax = Math.max(60, goal * 60, ...week.days.map((d) => d.seconds));
  const weekMinutes = Math.round(week.seconds / 60);
  const delta =
    week.lastWeekSeconds > 0
      ? Math.round(((week.seconds - week.lastWeekSeconds) / week.lastWeekSeconds) * 100)
      : null;
  const dayName = (time: number) => new Date(time).toLocaleDateString(locale, { weekday: 'long' });
  const todaysCount = attempts.filter((a) => dayKey(a.timestamp) === today).length;

  return (
    <div className="dash">
      <header className="dash-head" aria-labelledby="dash-greeting">
        <div className="dash-head-main">
          <span className="dash-tom" aria-hidden="true">
            <img src="/tutor/tom-avatar.webp" width={44} height={44} alt="" draggable={false} />
          </span>
          <div className="dash-hello">
            <h1 id="dash-greeting">
              {bi(greetingVi, greetingEn)}
              {name ? `, ${name}` : ''}
            </h1>
            <p>
              {date} ·{' '}
              {allDone
                ? bi('Đã xong hết nhiệm vụ hôm nay', 'All daily tasks done')
                : bi(
                    `Còn ${remainingCount}/${tasks.length} nhiệm vụ để giữ chuỗi streak`,
                    `${remainingCount} of ${tasks.length} tasks left to keep your streak`,
                  )}
            </p>
          </div>
        </div>

        <div className="dash-head-summary">
          <div className="dash-head-goal">
            <div className="dash-head-goal-text">
              <span>{t('daily')}</span>
              <strong>
                {minutesToday}/{goal} {t('minutes')}
              </strong>
            </div>
            <progress
              className="dash-head-meter"
              value={Math.round(goalShare * 100)}
              max={100}
              aria-label={t('daily')}
              data-done={goalShare >= 1 || undefined}
            />
          </div>

          {signedIn && points && (
            <div
              className="dash-head-stat"
              title={bi(`Tổng ${points.total} điểm`, `${points.total} total points`)}
            >
              <span>{bi('Điểm hôm nay', 'Today')}</span>
              <strong>+{points.today}</strong>
            </div>
          )}

          {nextSkill ? (
            <Link className="dash-cta" to={`/${nextSkill}`}>
              <SkillIcon skill="play" size={16} />
              {bi('Tiếp tục', 'Continue')}: {t(nextSkill)}
            </Link>
          ) : !allDone ? (
            <Link className="dash-cta" to={practiceTo}>
              <SkillIcon skill="play" size={16} />
              {bi('Luyện thêm', 'Practise more')}
            </Link>
          ) : (
            <p className="dash-cta is-done">
              <SkillIcon skill="check" size={16} />
              {bi('Xong mọi nhiệm vụ hôm nay', 'All of today’s tasks done')}
            </p>
          )}
        </div>
      </header>

      {error && <Notice error>{error}</Notice>}

      <MyPath />

      <div className="dash-layout">
        <section className="dash-card dash-tasks is-primary" aria-labelledby="dash-tasks-title">
          <div className="dash-card-head">
            <h2 id="dash-tasks-title" className="dash-title">
              <SkillIcon skill="goal" size={20} />
              {bi('Nhiệm vụ hôm nay', 'Today’s tasks')}
            </h2>
            <span className="dash-tasks-count" data-done={allDone || undefined}>
              {bi(`${doneCount}/${tasks.length} đã xong`, `${doneCount} of ${tasks.length} done`)}
            </span>
          </div>

          <div className="dash-tasks-rule" data-done={allDone || undefined}>
            <div className="dash-tasks-rule-top">
              <p>
                {allDone
                  ? bi(
                      `Đã hoàn thành cả ${tasks.length}/${tasks.length} nhiệm vụ — chuỗi ${streak.current} ngày đã được giữ!`,
                      `All ${tasks.length}/${tasks.length} tasks done — your ${streak.current}-day streak is kept!`,
                    )
                  : streak.current > 0
                    ? bi(
                        `Hoàn thành hết ${tasks.length} nhiệm vụ ngày để giữ chuỗi ${streak.current} ngày (còn ${remainingCount} nhiệm vụ).`,
                        `Finish all ${tasks.length} daily tasks to keep your ${streak.current}-day streak (${remainingCount} left).`,
                      )
                    : bi(
                        `Hoàn thành hết ${tasks.length} nhiệm vụ hôm nay để bắt đầu chuỗi streak (${todaysCount} bài đã làm hôm nay).`,
                        `Complete all ${tasks.length} daily tasks today to start a streak (${todaysCount} done today).`,
                      )}
              </p>
              <span className="dash-tasks-pct">
                {Math.round((doneCount / Math.max(1, tasks.length)) * 100)}%
              </span>
            </div>
            <progress
              className="dash-tasks-rule-bar"
              value={doneCount}
              max={Math.max(1, tasks.length)}
              aria-label={bi('Tiến độ nhiệm vụ giữ streak', 'Daily streak task progress')}
            />
          </div>

          <ol className="dash-task-list">
            {tasks.map((task, i) => {
              const view = taskView(task);
              const state = task.done ? 'done' : i === nextIndex ? 'next' : 'todo';
              return (
                <li key={view.key} className="dash-task" data-state={state} data-skill={view.skill}>
                  <Link to={view.to} aria-current={state === 'next' ? 'step' : undefined}>
                    <span className="dash-lamp" aria-hidden="true">
                      {task.done && (
                        <svg viewBox="0 0 16 16" focusable="false">
                          <path d="M3.5 8.5l3 3 6-7" />
                        </svg>
                      )}
                    </span>
                    <span className="dash-tile" aria-hidden="true">
                      <SkillIcon skill={view.icon} size={18} />
                    </span>
                    <span className="dash-task-text">
                      <span className="dash-task-badges">
                        <span className="dash-task-kind">{view.category}</span>
                        <span className="dash-task-status">
                          {state === 'done'
                            ? bi('Hoàn thành', 'Done')
                            : state === 'next'
                              ? bi('Ưu tiên tiếp theo', 'Up next')
                              : bi('Chưa xong', 'To do')}
                        </span>
                        {view.estimate && <span className="dash-task-est">{view.estimate}</span>}
                      </span>
                      <strong>{view.title}</strong>
                      <small className="dash-task-reason">{view.meta}</small>
                      <span className="dash-task-detail">{view.detail}</span>
                    </span>
                    <span className="dash-task-side">
                      <span className="dash-sr">
                        {state === 'done'
                          ? bi('Đã xong.', 'Done.')
                          : state === 'next'
                            ? bi('Làm tiếp theo.', 'Up next.')
                            : bi('Chưa làm.', 'To do.')}
                      </span>
                      <span className="dash-task-ratio">{view.side}</span>
                      <span
                        className="dash-task-meter"
                        aria-hidden="true"
                        style={{ '--share': view.meter } as CSSProperties}
                      />
                    </span>
                    <SkillIcon skill="chevron" size={16} />
                  </Link>
                </li>
              );
            })}
          </ol>

          {allDone && (
            <div className="dash-tasks-done" role="status">
              {celebrate && (
                <span className="dash-confetti" aria-hidden="true">
                  {CONFETTI.map((piece, i) => (
                    <i
                      key={i}
                      style={
                        {
                          '--x': `${piece.x}px`,
                          '--y': `${piece.y}px`,
                          '--r': `${piece.r}deg`,
                          '--c': piece.c,
                          '--delay': `${piece.d}ms`,
                        } as CSSProperties
                      }
                    />
                  ))}
                </span>
              )}
              <SkillIcon skill="achievements" size={20} />
              <p>
                {bi(
                  `Hoàn thành cả ${tasks.length} nhiệm vụ. Chuỗi streak hôm nay đã được giữ — hẹn bạn ngày mai!`,
                  `All ${tasks.length} tasks done. Your streak is kept for today — see you tomorrow!`,
                )}
              </p>
            </div>
          )}
          {!signedIn && (
            <p className="dash-tasks-hint">
              <SkillIcon skill="lock" size={14} />
              {bi(
                'Khách luyện được từ vựng. Đăng nhập để nhận thêm nhiệm vụ nghe, nói, đọc, viết và ngữ pháp.',
                'Guests can practise vocabulary. Sign in for listening, speaking, reading, writing and grammar tasks.',
              )}
            </p>
          )}
        </section>

        <div className="dash-secondary">
          <section className="dash-card dash-week is-secondary" aria-labelledby="dash-week-title">
            <div className="dash-card-head">
              <h2 id="dash-week-title" className="dash-title">
                <SkillIcon skill="calendar" size={20} />
                {bi('Tiến độ tuần', 'This week')}
              </h2>
              {delta !== null && (
                <span
                  className="dash-trend"
                  data-trend={delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'}
                >
                  <SkillIcon skill="arrow" size={14} />
                  {delta > 0
                    ? bi(
                        `Tăng ${delta}% so với cùng kỳ tuần trước`,
                        `Up ${delta}% on the same days last week`,
                      )
                    : delta < 0
                      ? bi(
                          `Giảm ${-delta}% so với cùng kỳ tuần trước`,
                          `Down ${-delta}% on the same days last week`,
                        )
                      : bi('Bằng cùng kỳ tuần trước', 'Level with the same days last week')}
                </span>
              )}
            </div>
            <div
              className="dash-chart"
              role="img"
              aria-label={week.days
                .map(
                  (day) =>
                    `${dayName(day.time)}: ${Math.round(day.seconds / 60)} ${t('minutes')}${day.goalMet ? ` (${bi('đạt mục tiêu', 'goal reached')})` : ''}`,
                )
                .join(', ')}
            >
              {goal > 0 && (
                <span
                  className="dash-goal-line"
                  style={{ '--at': (goal * 60) / weekMax } as CSSProperties}
                  aria-hidden="true"
                >
                  <small>{bi(`Mục tiêu ${goal} phút`, `Goal ${goal} min`)}</small>
                </span>
              )}
              <ol aria-hidden="true">
                {week.days.map((day, i) => (
                  <li
                    key={day.key}
                    className="dash-day"
                    data-state={
                      day.future ? 'future' : day.goalMet ? 'goal' : day.practised ? 'some' : 'none'
                    }
                    data-today={day.today || undefined}
                    style={{ '--h': day.seconds / weekMax, '--i': i } as CSSProperties}
                  >
                    <span className="dash-day-value">
                      {day.seconds > 0 ? Math.max(1, Math.round(day.seconds / 60)) : ''}
                    </span>
                    <span className="dash-day-bar">
                      <i />
                    </span>
                    <small>{WEEKDAYS[language][i]}</small>
                  </li>
                ))}
              </ol>
            </div>
            <dl className="dash-week-stats">
              <div>
                <dt>{bi('Ngày có học', 'Days practised')}</dt>
                <dd>{week.activeDays}/7</dd>
              </div>
              <div>
                <dt>{bi('Ngày đạt mục tiêu', 'Days at goal')}</dt>
                <dd>{week.goalDays}</dd>
              </div>
              <div>
                <dt>{bi('Phút cả tuần', 'Minutes this week')}</dt>
                <dd>{weekMinutes}</dd>
              </div>
            </dl>
          </section>

          <aside className="dash-rail is-secondary" aria-label={bi('Bảng xếp hạng', 'Leaderboard')}>
            <League
              signedIn={signedIn}
              period={period}
              onPeriod={setPeriod}
              load={shownBoard.load}
              retry={shownBoard.retry}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
