import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SkillIcon from '../components/SkillIcon';
import { Flame, FlameMark } from '../features/dashboard/Flame';
import { useBi } from '../i18n';
import { useDailySummary } from '../services/useDailySummary';
import { useApp } from './store';

const WEEKDAYS = {
  vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

/**
 * Compact streak indicator positioned at the start of the topbar actions beside language and theme controls.
 * Clicking reveals a popover with today's completion requirement, weekly flames, best record, and milestone info.
 */
export function TopbarStreak() {
  const bi = useBi();
  const language = useApp((s) => (s.settings.language === 'vi' ? 'vi' : 'en'));
  const learningLanguage = useApp((s) => s.settings.learningLanguage);
  const { streak, week, tasks } = useDailySummary(learningLanguage);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const { pathname } = useLocation();

  const doneCount = tasks.filter((t) => t.done).length;
  const remaining = tasks.length - doneCount;
  const flameState = streak.lit ? 'lit' : streak.current > 0 ? 'ember' : 'out';
  const locale = language === 'vi' ? 'vi-VN' : 'en-US';
  const dayName = (time: number) => new Date(time).toLocaleDateString(locale, { weekday: 'long' });

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const ruleNote = streak.lit
    ? bi(
        `Đã hoàn thành hết ${tasks.length}/${tasks.length} nhiệm vụ — đã giữ lửa hôm nay!`,
        `All ${tasks.length}/${tasks.length} tasks done — flame kept for today!`,
      )
    : streak.current > 0
      ? bi(
          `Hoàn thành hết ${remaining} nhiệm vụ còn lại trước nửa đêm để giữ chuỗi ${streak.current} ngày`,
          `Finish the remaining ${remaining} ${remaining === 1 ? 'task' : 'tasks'} before midnight to keep your ${streak.current}-day streak`,
        )
      : bi(
          `Hoàn thành hết ${tasks.length} nhiệm vụ trong ngày để bắt đầu chuỗi streak`,
          `Complete all ${tasks.length} daily tasks to start your streak`,
        );

  const ariaLabel = bi(
    `Chuỗi ${streak.current} ngày liên tiếp (${doneCount}/${tasks.length} nhiệm vụ hôm nay)`,
    `${streak.current}-day streak (${doneCount} of ${tasks.length} daily tasks done)`,
  );

  return (
    <div className="topbar-streak-wrap" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className={`topbar-chip topbar-streak is-${flameState}`}
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={ariaLabel}
        title={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="topbar-streak-fire" aria-hidden="true">
          <FlameMark size={14} />
        </span>
        <span className="topbar-streak-num">{streak.current}</span>
        <span className="topbar-streak-unit">{bi('ngày', 'd')}</span>
      </button>

      {open && (
        <div
          id={popoverId}
          className="topbar-streak-pop"
          role="dialog"
          aria-label={bi('Chi tiết chuỗi học tập', 'Streak details')}
        >
          <div className="topbar-streak-hero">
            <Flame key={flameState} lit={streak.lit} alive={streak.current > 0} />
            <div className="topbar-streak-copy">
              <strong>
                {streak.current} {bi('ngày liên tiếp', 'days in a row')}
              </strong>
              <p>{ruleNote}</p>
            </div>
          </div>

          <div className="topbar-streak-progress">
            <div className="topbar-streak-progress-head">
              <span>{bi('Nhiệm vụ giữ streak hôm nay', 'Streak tasks today')}</span>
              <strong>
                {doneCount}/{tasks.length}
              </strong>
            </div>
            <progress
              value={doneCount}
              max={Math.max(1, tasks.length)}
              aria-label={bi('Tiến độ nhiệm vụ giữ chuỗi', 'Streak task progress')}
            />
          </div>

          <ol className="topbar-streak-week" aria-label={bi('Lửa trong tuần', 'Flames this week')}>
            {week.days.map((day, i) => (
              <li
                key={day.key}
                data-state={day.tasksDone ? 'lit' : day.future ? 'future' : 'missed'}
                aria-current={day.today ? 'date' : undefined}
                title={`${dayName(day.time)}: ${
                  day.tasksDone
                    ? bi('hoàn thành hết nhiệm vụ', 'all daily tasks done')
                    : day.future
                      ? bi('chưa tới', 'upcoming')
                      : bi('chưa đủ nhiệm vụ', 'daily tasks incomplete')
                }`}
              >
                <span className="topbar-streak-dot" aria-hidden="true">
                  {day.tasksDone && <FlameMark size={11} />}
                </span>
                <small>{WEEKDAYS[language][i]}</small>
                <span className="topbar-sr">
                  {dayName(day.time)}:{' '}
                  {day.tasksDone
                    ? bi('đã giữ streak', 'streak kept')
                    : day.future
                      ? bi('chưa tới', 'upcoming')
                      : bi('chưa giữ streak', 'streak missed')}
                </span>
              </li>
            ))}
          </ol>

          <div className="topbar-streak-foot">
            <span>
              {bi(`Kỷ lục ${streak.best} ngày`, `Best ${streak.best}d`)}
              {streak.next !== null &&
                ` · ${bi(
                  `còn ${streak.next - streak.current} ngày tới mốc ${streak.next}`,
                  `${streak.next - streak.current} to ${streak.next}d mark`,
                )}`}
            </span>
            <Link
              to="/#dash-tasks-title"
              onClick={() => {
                setOpen(false);
                if (pathname === '/') {
                  requestAnimationFrame(() =>
                    document
                      .getElementById('dash-tasks-title')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                  );
                }
              }}
            >
              {bi('Nhiệm vụ', 'Tasks')}
              <SkillIcon skill="chevron" size={14} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
