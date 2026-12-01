/*
 * Direction contract, overview page (/)
 * THESIS: today is a match day. A scoreboard tells at a glance whether the flame still burns, how many
 *   tasks are left and where the learner stands; it refuses an even grid of look-alike stat cards.
 * OWN-WORLD: EnglishUp tokens and Be Vietnam Pro; a navy scoreboard band of fixed cells with rolling
 *   tabular numerals and lamp states; white cards with one border; amber only for fire and "up next".
 * STORY: the learner sees the flame lit or about to go out, does the next task, reads the week's form
 *   and checks their place in the league.
 * FIRST VIEWPORT: full-width navy scoreboard (flame and streak first, then four score cells, "Continue"
 *   at the top right); below it today's tasks, with the league in a sticky rail beside them.
 * FORM: Scoreboard, candidate #6 of 7 in a marginalia composition; roll key a33d7f80.
 * FINISH: unreviewed is unfinished; checked at desktop and phone widths in light and dark.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon from '../../components/SkillIcon';
import { Notice, useLive } from '../../components/shared';
import {
  listenings,
  readings,
  speakingPrompts,
  structures,
  vocabulary,
  writingPrompts,
} from '../../data/content';
import type { Skill } from '../../data/schema';
import { useBi, useT } from '../../i18n';
import { useAuth } from '../../services/auth';
import type { Period } from '../../services/community';
import { dailyTasks, streakOf, weekOf, type DailyTask } from '../../services/daily';
import { getProgress, GUEST_LOCKED, openSkills, skills } from '../../services/progress';
import { recommend, type Reason } from '../../services/recommend';
import { dayKey } from '../../services/srs';
import { db } from '../../services/storage';
import { useSync } from '../../services/sync';
import { Flame, FlameMark } from './Flame';
import { League, useBoard } from './League';
import { MyPath } from './MyPath';
import { Odometer } from './Odometer';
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

export default function Dashboard() {
  const t = useT();
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const refresh = useApp((s) => s.refresh);
  const email = useAuth((state) => state.email);
  const signedIn = Boolean(email);
  const points = useSync((state) => state.points);
  const { value: attempts = [], error } = useLive(() =>
    db.attempts
      .orderBy('timestamp')
      .reverse()
      .filter((a) => (a.learningLanguage ?? 'en') === 'en')
      .toArray(),
  );
  const { value: reviews = [] } = useLive(() => db.reviews.toArray());
  const { value: custom = [] } = useLive(() => db.words.toArray());
  const dueCards = useMemo(() => {
    if (reviews.length === 0) return 0;
    const now = Date.now();
    const dueIds = new Set<string>();
    for (const review of reviews) {
      if (review.due <= now) dueIds.add(review.id);
    }
    if (dueIds.size === 0) return 0;
    let count = 0;
    for (const word of vocabulary) {
      if (dueIds.has(word.id)) count++;
    }
    for (const word of custom) {
      if (dueIds.has(word.id)) count++;
    }
    return count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviews, custom, refresh]);

  const goal = settings.dailyGoal;
  const progress = useMemo(() => getProgress(attempts), [attempts]);
  const streak = useMemo(() => streakOf(attempts), [attempts]);
  const week = useMemo(() => weekOf(attempts, goal), [attempts, goal]);
  const plan = useMemo(
    () => recommend(attempts, dueCards, Date.now(), 3, openSkills(signedIn)),
    [attempts, dueCards, signedIn],
  );
  const tasks = useMemo(() => dailyTasks(attempts, plan, goal), [attempts, plan, goal]);
  const doneCount = tasks.filter((task) => task.done).length;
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
  const flameState = streak.lit ? 'lit' : streak.current > 0 ? 'ember' : 'out';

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

  const taskView = (task: DailyTask) => {
    switch (task.kind) {
      case 'skill':
        return {
          key: task.step.skill,
          skill: task.step.skill as string,
          icon: task.step.skill,
          title: t(task.step.skill),
          meta: task.done ? bi('Đã luyện hôm nay', 'Practised today') : why(task.step.reason),
          side: `${task.step.minutes} ${t('minutes')}`,
          meter: null,
          to: `/${task.step.skill}`,
        };
      case 'score':
        return {
          key: 'score',
          skill: 'score',
          icon: 'star' as const,
          title: bi(
            `Đạt từ ${task.target}% trong một bài`,
            `Score ${task.target}% or more in a lesson`,
          ),
          meta: task.best
            ? bi(`Cao nhất hôm nay ${task.best}%`, `Best today ${task.best}%`)
            : bi('Chưa có bài nào hôm nay', 'No lesson yet today'),
          side: `${task.best}%`,
          meter: Math.min(1, task.best / task.target),
          to: practiceTo,
        };
      case 'goal':
        return {
          key: 'goal',
          skill: 'goal',
          icon: 'goal' as const,
          title: bi(`Học đủ ${task.target} phút`, `Study for ${task.target} minutes`),
          meta: task.done
            ? bi(`Đã học ${task.minutes} phút hôm nay`, `${task.minutes} minutes today`)
            : bi(
                `Đã học ${task.minutes}/${task.target} phút`,
                `${task.minutes} of ${task.target} minutes done`,
              ),
          side: `${task.minutes}/${task.target}`,
          meter: task.target ? Math.min(1, task.minutes / task.target) : 0,
          to: practiceTo,
        };
    }
  };

  const lineFacts: Record<Skill, string> = {
    vocabulary: bi(`${vocabulary.length} từ`, `${vocabulary.length} words`),
    listening: bi(`${listenings.length} bài`, `${listenings.length} lessons`),
    speaking: bi(`${speakingPrompts.length} đề`, `${speakingPrompts.length} prompts`),
    reading: bi(`${readings.length} bài`, `${readings.length} passages`),
    writing: bi(`${writingPrompts.length} đề`, `${writingPrompts.length} prompts`),
    grammar: bi(`${structures.length} mẫu`, `${structures.length} patterns`),
  };

  const weekMax = Math.max(60, goal * 60, ...week.days.map((d) => d.seconds));
  const weekMinutes = Math.round(week.seconds / 60);
  const delta =
    week.lastWeekSeconds > 0
      ? Math.round(((week.seconds - week.lastWeekSeconds) / week.lastWeekSeconds) * 100)
      : null;
  const dayName = (time: number) => new Date(time).toLocaleDateString(locale, { weekday: 'long' });

  return (
    <div className="dash">
      <section className="dash-board" aria-labelledby="dash-greeting">
        <header className="dash-board-head">
          <span className="dash-tom" aria-hidden="true">
            <img src="/tutor/tom-avatar.webp" width={48} height={48} alt="" draggable={false} />
          </span>
          <div className="dash-hello">
            <h1 id="dash-greeting">
              {bi(greetingVi, greetingEn)}
              {name ? `, ${name}` : ''}
            </h1>
            <p>{date}</p>
          </div>
          {nextSkill ? (
            <Link className="dash-cta" to={`/${nextSkill}`}>
              <SkillIcon skill="play" size={18} />
              {bi('Tiếp tục', 'Continue')}: {t(nextSkill)}
            </Link>
          ) : !allDone ? (
            <Link className="dash-cta" to={practiceTo}>
              <SkillIcon skill="play" size={18} />
              {bi('Luyện thêm', 'Practise more')}
            </Link>
          ) : (
            <p className="dash-cta is-done">
              <SkillIcon skill="check" size={18} />
              {bi('Xong mọi nhiệm vụ hôm nay', 'All of today’s tasks done')}
            </p>
          )}
        </header>

        <div className="dash-cells">
          <div className="dash-cell dash-streak" data-state={flameState}>
            <div className="dash-streak-main">
              <Flame key={flameState} lit={streak.lit} alive={streak.current > 0} />
              <p className="dash-streak-count">
                <strong className="dash-num">
                  <Odometer value={streak.current} />
                </strong>
                <span>{bi('ngày liên tiếp', 'days in a row')}</span>
              </p>
            </div>
            <p className="dash-streak-note">
              {streak.lit
                ? bi('Đã giữ lửa hôm nay', 'Flame kept for today')
                : streak.current > 0
                  ? bi(
                      `Học một bài trước nửa đêm để giữ chuỗi ${streak.current} ngày`,
                      `Do one lesson before midnight to keep your ${streak.current}-day streak`,
                    )
                  : bi('Học một bài để nhóm lửa', 'Do one lesson to light the flame')}
            </p>
            <ol className="dash-flames" aria-label={bi('Lửa trong tuần', 'Flames this week')}>
              {week.days.map((day, i) => (
                <li
                  key={day.key}
                  data-state={day.practised ? 'lit' : day.future ? 'future' : 'missed'}
                  aria-current={day.today ? 'date' : undefined}
                  title={dayName(day.time)}
                >
                  <span className="dash-flames-dot">
                    {day.practised && <FlameMark size={12} />}
                  </span>
                  <small>{WEEKDAYS[language][i]}</small>
                  <span className="dash-sr">
                    {dayName(day.time)}:{' '}
                    {day.practised
                      ? bi('đã học', 'practised')
                      : day.future
                        ? bi('chưa tới', 'still to come')
                        : bi('không học', 'no practice')}
                  </span>
                </li>
              ))}
            </ol>
            <p className="dash-streak-meta">
              {bi(`Kỷ lục ${streak.best} ngày`, `Best ${streak.best} days`)}
              {streak.next !== null && (
                <>
                  {' · '}
                  {bi(
                    `còn ${streak.next - streak.current} ngày tới mốc ${streak.next}`,
                    `${streak.next - streak.current} to the ${streak.next}-day mark`,
                  )}
                </>
              )}
            </p>
          </div>

          <div className="dash-cell">
            <p className="dash-figure">
              <strong className="dash-num">
                <Odometer value={minutesToday} delay={120} />
              </strong>
              <span className="dash-of">/{goal}</span>
            </p>
            <p className="dash-cell-label">{bi('phút hôm nay', 'minutes today')}</p>
            <progress
              className="dash-meter"
              value={Math.round(goalShare * 100)}
              max={100}
              aria-label={t('daily')}
              data-done={goalShare >= 1 || undefined}
            />
          </div>

          <div className="dash-cell">
            <p className="dash-figure">
              <strong className="dash-num">
                <Odometer value={doneCount} delay={200} />
              </strong>
              <span className="dash-of">/{tasks.length}</span>
            </p>
            <p className="dash-cell-label">{bi('nhiệm vụ xong', 'tasks done')}</p>
            <span className="dash-lamps" aria-hidden="true">
              {tasks.map((task, i) => (
                <i key={i} data-on={task.done || undefined} />
              ))}
            </span>
          </div>

          {signedIn ? (
            <>
              <div className="dash-cell">
                <p className="dash-figure">
                  {points ? (
                    <>
                      <strong className="dash-num">
                        <span className="dash-sign" aria-hidden="true">
                          +
                        </span>
                        <Odometer value={points.today} delay={280} />
                      </strong>
                      <span className="dash-of">/{points.dailyCap}</span>
                    </>
                  ) : (
                    <strong className="dash-num is-empty">–</strong>
                  )}
                </p>
                <p className="dash-cell-label">{bi('điểm hôm nay', 'points today')}</p>
                {points && (
                  <p className="dash-cell-note">
                    {bi(`Tổng ${points.total} điểm`, `${points.total} points in total`)}
                  </p>
                )}
              </div>
              <div className="dash-cell">
                <p className="dash-figure">
                  {myWeek ? (
                    <strong className="dash-num">
                      <span className="dash-sign" aria-hidden="true">
                        #
                      </span>
                      <Odometer value={myWeek.rank} delay={360} />
                    </strong>
                  ) : (
                    <strong className="dash-num is-empty">–</strong>
                  )}
                </p>
                <p className="dash-cell-label">{bi('hạng tuần này', 'rank this week')}</p>
                {weekLoad?.status === 'ready' && !myWeek && (
                  <p className="dash-cell-note">
                    {weekLoad.board.myRowShown
                      ? bi('Ghi điểm để vào bảng', 'Score to join the board')
                      : bi('Bạn đang ẩn khỏi bảng', 'You are hidden from the board')}
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="dash-cell dash-cell-join">
              <p>
                {bi(
                  'Đăng nhập để mỗi bài luyện được cộng điểm và có tên trên bảng xếp hạng.',
                  'Sign in so every lesson earns points and you appear on the leaderboard.',
                )}
              </p>
              <Link className="dash-cta is-quiet" to="/login?next=/">
                <SkillIcon skill="user" size={16} />
                {bi('Đăng nhập', 'Sign in')}
              </Link>
            </div>
          )}
        </div>
      </section>

      <div className="dash-layout">
        <section className="dash-card dash-tasks" aria-labelledby="dash-tasks-title">
          <div className="dash-card-head">
            <h2 id="dash-tasks-title" className="dash-title">
              <SkillIcon skill="goal" size={20} />
              {bi('Nhiệm vụ hôm nay', 'Today’s tasks')}
            </h2>
            <span className="dash-tasks-count">
              {bi(`${doneCount}/${tasks.length} đã xong`, `${doneCount} of ${tasks.length} done`)}
            </span>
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
                      <strong>{view.title}</strong>
                      <small>{view.meta}</small>
                    </span>
                    <span className="dash-task-side">
                      <span className="dash-sr">
                        {state === 'done'
                          ? bi('Đã xong.', 'Done.')
                          : state === 'next'
                            ? bi('Làm tiếp theo.', 'Up next.')
                            : bi('Chưa làm.', 'To do.')}
                      </span>
                      {view.side}
                      {view.meter !== null && (
                        <span
                          className="dash-task-meter"
                          aria-hidden="true"
                          style={{ '--share': view.meter } as CSSProperties}
                        />
                      )}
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
                  `Hoàn thành cả ${tasks.length} nhiệm vụ. Hẹn bạn ngày mai để giữ lửa!`,
                  `All ${tasks.length} tasks done. See you tomorrow to keep the flame going!`,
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

        <aside className="dash-rail" aria-label={bi('Bảng xếp hạng', 'Leaderboard')}>
          <League
            signedIn={signedIn}
            period={period}
            onPeriod={setPeriod}
            load={shownBoard.load}
            retry={shownBoard.retry}
          />
        </aside>

        <section className="dash-card dash-week" aria-labelledby="dash-week-title">
          <div className="dash-card-head">
            <h2 id="dash-week-title" className="dash-title">
              <SkillIcon skill="calendar" size={20} />
              {bi('Tuần này', 'This week')}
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

        <MyPath />

        <section className="dash-card dash-skills" aria-labelledby="dash-skills-title">
          <div className="dash-card-head">
            <h2 id="dash-skills-title" className="dash-title">
              <SkillIcon skill="chart" size={20} />
              {bi('Kỹ năng', 'Skills')}
            </h2>
            <span className="dash-card-note">{bi('Điểm trung bình', 'Average score')}</span>
          </div>
          <ul className="dash-skill-list">
            {skills.map((skill) => {
              const stats = progress.perSkill.find((p) => p.skill === skill)!;
              const locked = !signedIn && GUEST_LOCKED.has(skill);
              return (
                <li key={skill} data-skill={skill}>
                  <Link to={`/${skill}`}>
                    <span className="dash-tile" aria-hidden="true">
                      <SkillIcon skill={skill} size={18} />
                    </span>
                    <span className="dash-skill-name">
                      <strong>{t(skill)}</strong>
                      <small>
                        {lineFacts[skill]}
                        {stats.count > 0 &&
                          ` · ${bi(`${stats.count} lần luyện`, `${stats.count} ${stats.count === 1 ? 'session' : 'sessions'}`)}`}
                      </small>
                    </span>
                    {locked ? (
                      <small className="dash-lock">
                        <SkillIcon skill="lock" size={12} />
                        {bi('Đăng nhập', 'Sign in')}
                      </small>
                    ) : (
                      <span className="dash-skill-score">
                        <span
                          className="dash-skill-meter"
                          aria-hidden="true"
                          style={{ '--share': stats.average / 100 } as CSSProperties}
                        />
                        <strong>{stats.average}%</strong>
                      </span>
                    )}
                    <SkillIcon skill="chevron" size={16} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="dash-card dash-recent" aria-labelledby="dash-recent-title">
          <div className="dash-card-head">
            <h2 id="dash-recent-title" className="dash-title">
              <SkillIcon skill="history" size={20} />
              {t('recent')}
            </h2>
          </div>
          {attempts.length ? (
            <ul className="dash-recent-list">
              {attempts.slice(0, 4).map((a) => (
                <li key={a.id} data-skill={a.skill}>
                  <span className="dash-tile" aria-hidden="true">
                    <SkillIcon skill={a.skill} size={16} />
                  </span>
                  <span className="dash-recent-text">
                    <strong>{a.label}</strong>
                    <small>
                      {new Date(a.timestamp).toLocaleString(locale, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </small>
                  </span>
                  <span className="dash-score">{Math.round(a.score)}%</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dash-empty">{t('noActivity')}</p>
          )}
          {error && <Notice error>{error}</Notice>}
        </section>
      </div>
    </div>
  );
}
