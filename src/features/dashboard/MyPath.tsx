import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon from '../../components/SkillIcon';
import { roadmaps } from '../../data/content';
import { useBi } from '../../i18n';
import { useAuth } from '../../services/auth';
import { roadmapFor } from '../../services/placement';
import { nextTask, targets, type Task } from '../roadmap/targets';

/** The learner's own path, set by the level test: their level, progress and the next task. */
export function MyPath() {
  const bi = useBi();
  const navigate = useNavigate();
  const { settings, filter } = useApp();
  const email = useAuth((state) => state.email);
  if (!settings.placement) return null;
  // Results from before the test picked a path fall back to the path the level suggests.
  const id = settings.roadmap?.id ?? roadmapFor(settings.placement.level);
  const path = roadmaps.find((r) => r.id === id);
  if (!path) return null;
  const done = settings.roadmap?.done[path.id] ?? [];
  const total = path.stages.reduce((sum, stage) => sum + stage.tasks.length, 0);
  const finished = path.stages.flatMap((s) => s.tasks).filter((t) => done.includes(t.id)).length;
  const next = nextTask(path, done);
  const firstTask = path.stages[0]?.tasks[0];
  const lockedNext = Boolean(next && !email && firstTask && next.id !== firstTask.id);
  const onboarding = settings.onboarding;
  const purposeLabels = {
    communication: bi('Giao tiếp & du lịch', 'Speaking & travel'),
    work: bi('Công việc & sự nghiệp', 'Work & career'),
    exam: bi('Học tập & chứng chỉ', 'Study & exams'),
    personal: bi('Phát triển bản thân', 'Personal growth'),
  } as const;
  const selfLevelLabels = {
    beginner: bi('Mới bắt đầu', 'Beginner'),
    basic: bi('Nền tảng cơ bản', 'Basic'),
    intermediate: bi('Trung cấp', 'Intermediate'),
    advanced: bi('Khá tốt', 'Upper'),
  } as const;
  const open = (task: Task) => {
    // Practice pages share the level filter, so the lesson list opens at the task's level.
    filter(task.level, 'all');
    navigate(targets[task.skill].path(task));
  };
  return (
    <section className="dash-card dash-path" aria-labelledby="dash-path-title">
      <div className="dash-path-level">
        <strong>{settings.placement.level ?? bi('Dưới A1', 'Below A1')}</strong>
        <span>{bi('Trình độ', 'Level')}</span>
      </div>
      <div className="dash-path-text">
        <h2 id="dash-path-title" className="dash-title">
          {bi('Lộ trình của bạn', 'Your path')}: {path.from} → {path.to}
        </h2>
        {onboarding && (
          <div className="dash-path-tags">
            <span>{purposeLabels[onboarding.purpose]}</span>
            <span>{selfLevelLabels[onboarding.selfLevel]}</span>
            <span>
              {bi(`${onboarding.dailyMinutes} phút/ngày`, `${onboarding.dailyMinutes} min/day`)}
            </span>
          </div>
        )}
        <div className="dash-path-bar">
          <progress
            value={finished}
            max={total}
            aria-label={bi('Tiến độ lộ trình', 'Path progress')}
          />
          <span>{bi(`${finished}/${total} nhiệm vụ`, `${finished} of ${total} tasks`)}</span>
        </div>
      </div>
      <div className="dash-path-next">
        {next ? (
          <>
            <small>{bi('Nhiệm vụ tiếp theo', 'Next task')}</small>
            <span>{bi(next.vi, next.en)}</span>
            {lockedNext ? (
              <Link className="dash-button" to="/login?next=/roadmap">
                <SkillIcon skill="lock" size={16} />
                {bi('Đăng nhập để học tiếp', 'Sign in to continue')}
              </Link>
            ) : (
              <button type="button" className="dash-button" onClick={() => open(next)}>
                {!email
                  ? bi('Học thử bài đầu tiên', 'Try first lesson')
                  : bi('Làm ngay', 'Start now')}
                <SkillIcon skill="arrow" size={16} />
              </button>
            )}
          </>
        ) : (
          <span>{bi('Bạn đã xong lộ trình này!', 'You have finished this path!')}</span>
        )}
        <Link className="dash-path-all" to={`/roadmap?path=${path.id}`}>
          {bi('Xem cả lộ trình', 'See the whole path')}
        </Link>
      </div>
    </section>
  );
}
