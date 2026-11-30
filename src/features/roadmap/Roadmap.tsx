import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useBi } from '../../i18n';
import { Notice, PageTitle } from '../../components/shared';
import SkillIcon from '../../components/SkillIcon';
import { useApp } from '../../app/store';
import { useAuth } from '../../services/auth';
import { roadmaps } from '../../data/content';
import { quizCategories, roadmapSkillLabels, type QuizCategory } from '../../data/schema';
import { roadmapFor } from '../../services/placement';
import { nextTask, targets, type Task } from './targets';
import '../../styles/roadmap.css';

/** Learning paths from A1 to C2: pick the step you are on, then work through its stages and tasks. */
export default function Roadmap() {
  const bi = useBi();
  const navigate = useNavigate();
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.update);
  const filter = useApp((s) => s.filter);
  const refresh = useApp((s) => s.refresh);
  const email = useAuth((state) => state.email);
  const [params, setParams] = useSearchParams();
  const followed = settings.roadmap?.id;
  // The address wins, then the path being followed, then the one the level test points to.
  const suggested = settings.placement ? roadmapFor(settings.placement.level) : undefined;
  const id = params.get('path') ?? followed ?? suggested ?? roadmaps[0]?.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const path = useMemo(() => roadmaps.find((r) => r.id === id) ?? roadmaps[0], [id, refresh]);
  const doneList = settings.roadmap?.done[path?.id ?? ''];
  const summary = useMemo(() => {
    if (!path) return null;
    const done = new Set(doneList ?? []);
    const tasks = path.stages.flatMap((s) => s.tasks);
    const finished = tasks.filter((t) => done.has(t.id)).length;
    const share = tasks.length ? Math.round((finished / tasks.length) * 100) : 0;
    const upNext = nextTask(path, [...done])?.id;
    return { done, tasks, finished, share, upNext };
  }, [path, doneList]);

  const title = <PageTitle title={bi('Lộ trình học', 'Learning paths')} />;
  if (!path || !summary)
    return (
      <>
        {title}
        <Notice>{bi('Chưa có lộ trình nào.', 'There are no learning paths yet.')}</Notice>
      </>
    );

  const { done, tasks, finished, share, upNext } = summary;

  /** Ticks or unticks a task; ticking also makes this the path being followed. */
  function toggle(task: Task) {
    const next = new Set(done);
    if (next.has(task.id)) next.delete(task.id);
    else next.add(task.id);
    void update({
      roadmap: {
        id: path.id,
        done: { ...(settings.roadmap?.done ?? {}), [path.id]: [...next] },
      },
    });
  }

  function open(task: Task) {
    // The practice pages share the level filter, so the lessons match the task.
    filter(task.level, 'all');
    navigate(targets[task.skill].path(task));
  }

  return (
    <>
      {title}
      {!email && (
        <Notice>
          {bi(
            'Chế độ chưa đăng nhập: bạn có thể học thử bài đầu tiên trong lộ trình; các bài tiếp theo cần đăng nhập để tiếp tục.',
            'Guest mode: you can try the first lesson in the path; sign in to unlock all remaining lessons.',
          )}{' '}
          <Link to="/login?next=/roadmap">{bi('Đăng nhập ngay', 'Sign in now')}</Link>
        </Notice>
      )}
      <nav className="roadmap-ladder" aria-label={bi('Các lộ trình', 'Learning paths')}>
        {roadmaps.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-current={r.id === path.id ? 'step' : undefined}
            onClick={() => setParams({ path: r.id })}
          >
            <strong>
              {r.from} <SkillIcon skill="arrow" size={14} /> {r.to}
            </strong>
            <small>
              {r.id === followed
                ? bi('Đang theo', 'Following')
                : r.id === suggested
                  ? bi('Gợi ý cho bạn', 'Suggested')
                  : bi(`${r.weeks} tuần`, `${r.weeks} weeks`)}
            </small>
          </button>
        ))}
      </nav>

      <section className="panel roadmap-head" aria-labelledby="roadmap-title">
        <div className="roadmap-head-main">
          <span className="roadmap-step">
            {path.from} <SkillIcon skill="arrow" size={14} /> {path.to}
          </span>
          <h2 id="roadmap-title">{bi(path.title.vi, path.title.en)}</h2>
          <p className="roadmap-facts">
            <span>{bi(`Khoảng ${path.weeks} tuần`, `About ${path.weeks} weeks`)}</span>
            <span>{bi(`${path.stages.length} chặng`, `${path.stages.length} stages`)}</span>
            <span>{bi(`${tasks.length} nhiệm vụ`, `${tasks.length} tasks`)}</span>
          </p>
          {/* Every stage at a glance: how many of its tasks are ticked. */}
          <ol
            className="roadmap-stepper"
            aria-label={bi('Tiến độ từng chặng', 'Progress by stage')}
          >
            {path.stages.map((stage, index) => {
              const ticked = stage.tasks.filter((t) => done.has(t.id)).length;
              return (
                <li
                  key={stage.id}
                  data-stage={index + 1}
                  className={ticked === stage.tasks.length ? 'complete' : undefined}
                >
                  {bi(`Chặng ${index + 1}`, `Stage ${index + 1}`)}{' '}
                  <span>
                    {ticked}/{stage.tasks.length}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="roadmap-progress">
          <strong>{share}%</strong>
          <span>
            {bi(
              `${finished}/${tasks.length} nhiệm vụ xong`,
              `${finished} of ${tasks.length} tasks done`,
            )}
          </span>
          <progress
            value={finished}
            max={tasks.length}
            aria-label={bi('Tiến độ lộ trình', 'Path progress')}
          />
          {followed !== path.id && (
            <button
              type="button"
              className="primary"
              onClick={() =>
                void update({
                  roadmap: { id: path.id, done: settings.roadmap?.done ?? {} },
                })
              }
            >
              {bi('Theo lộ trình này', 'Follow this path')}
            </button>
          )}
        </div>
      </section>

      <ol className="roadmap-stages">
        {path.stages.map((stage, index) => {
          const stageDone = stage.tasks.filter((t) => done.has(t.id)).length;
          const complete = stageDone === stage.tasks.length;
          return (
            <li key={stage.id} data-stage={index + 1} className={complete ? 'complete' : undefined}>
              <section className="panel" aria-labelledby={`stage-${stage.id}`}>
                <header>
                  <span className="roadmap-stop" aria-hidden="true">
                    {complete ? <SkillIcon skill="check" size={18} /> : index + 1}
                  </span>
                  <h3 id={`stage-${stage.id}`}>
                    {bi(`Chặng ${index + 1}`, `Stage ${index + 1}`)}:{' '}
                    {bi(stage.title.vi, stage.title.en)}
                  </h3>
                  <span className="roadmap-count">
                    {stageDone}/{stage.tasks.length}
                    <span className="roadmap-count-bar" aria-hidden="true">
                      <span style={{ width: `${(stageDone / stage.tasks.length) * 100}%` }} />
                    </span>
                  </span>
                </header>
                <ul className="roadmap-tasks">
                  {stage.tasks.map((task, taskIndex) => {
                    const target = targets[task.skill];
                    const checked = done.has(task.id);
                    const isFirstLesson = index === 0 && taskIndex === 0;
                    const locked = !email && !isFirstLesson;
                    return (
                      <li
                        key={task.id}
                        data-skill={target.skill}
                        className={
                          checked
                            ? 'done'
                            : locked
                              ? 'locked'
                              : task.id === upNext
                                ? 'next'
                                : undefined
                        }
                      >
                        <label className="roadmap-check">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => toggle(task)}
                          />
                          <span className="sr-only">{bi('Đã xong', 'Done')}</span>
                        </label>
                        <span className="line-tile small" aria-hidden="true">
                          <SkillIcon skill={target.icon} size={16} />
                        </span>
                        <div className="roadmap-task-text">
                          <span>{bi(task.vi, task.en)}</span>
                          <small className="roadmap-pills">
                            <span className="roadmap-pill skill">
                              {bi(...roadmapSkillLabels[task.skill])}
                            </span>
                            <span className="roadmap-pill level">{task.level}</span>
                            {task.category && (
                              <span className="roadmap-pill topic">
                                {bi(
                                  quizCategories[task.category as QuizCategory][0],
                                  quizCategories[task.category as QuizCategory][1],
                                )}
                              </span>
                            )}
                            {!email && isFirstLesson && (
                              <span className="roadmap-pill trial">
                                {bi('Học thử miễn phí', 'Free trial')}
                              </span>
                            )}
                          </small>
                        </div>
                        {locked ? (
                          <button
                            type="button"
                            className="roadmap-signin"
                            onClick={() => navigate('/login?next=/roadmap')}
                          >
                            <SkillIcon skill="lock" size={15} />
                            {bi('Đăng nhập để học', 'Sign in to unlock')}
                          </button>
                        ) : (
                          <button type="button" className="roadmap-open" onClick={() => open(task)}>
                            {!email && isFirstLesson
                              ? bi('Học thử bài 1', 'Try lesson 1')
                              : bi('Mở bài luyện', 'Open')}
                            <SkillIcon skill="arrow" size={16} />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </li>
          );
        })}
      </ol>
    </>
  );
}
