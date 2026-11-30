import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import SkillIcon from '../../../components/SkillIcon';
import { useBi } from '../../../i18n';
import {
  criterionNames,
  skillLinks,
  soundKindNames,
  type ExamMode,
  type ExamReport,
} from '../../../services/speakingExam';

/**
 * The marked test, laid out like a result form: the overall band beside the four criteria, then what to work on.
 * The bands are an estimate from a practice test, never an official IELTS score.
 */
export function ExamReportView({
  report,
  mode,
  answers,
  examsLeft,
  onRestart,
  onDownload,
}: {
  report: ExamReport;
  mode: ExamMode;
  answers: number;
  examsLeft: number | null;
  onRestart: () => void;
  onDownload: () => void;
}) {
  const bi = useBi();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const minutes = Math.floor(report.stats.speakingSeconds / 60);
  const seconds = Math.round(report.stats.speakingSeconds % 60);
  return (
    <section className="panel exam-report" aria-labelledby="exam-report-title">
      <div className="exam-report-head">
        <h2 id="exam-report-title" ref={heading} tabIndex={-1}>
          {bi('Kết quả bài thi nói', 'Your speaking result')}
        </h2>
        <p className="muted">
          {bi(
            `Ước lượng từ ${answers} câu trả lời (${mode === 'full' ? 'Phần 1–3' : 'Phần 1'}), không phải điểm IELTS chính thức.`,
            `Estimated from ${answers} answers (${mode === 'full' ? 'Parts 1–3' : 'Part 1'}); not an official IELTS score.`,
          )}
        </p>
      </div>

      <dl className="exam-bands">
        <div className="exam-band overall">
          <dt>{bi('Band tổng', 'Overall band')}</dt>
          <dd>{report.overall.toFixed(1)}</dd>
        </div>
        {report.criteria.map((criterion) => (
          <div className="exam-band" key={criterion.key}>
            <dt>{bi(...criterionNames[criterion.key])}</dt>
            <dd>{criterion.band}</dd>
          </div>
        ))}
      </dl>

      {report.summary && <p className="exam-summary">{report.summary}</p>}
      {report.strengths.length > 0 && (
        <div className="exam-block">
          <h3>{bi('Điểm mạnh', 'Strengths')}</h3>
          <ul className="exam-list">
            {report.strengths.map((strength) => (
              <li key={strength}>
                <SkillIcon skill="check" size={16} />
                {strength}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="exam-block">
        <h3>{bi('Nhận xét theo tiêu chí', 'Comments by criterion')}</h3>
        <dl className="exam-comments">
          {report.criteria.map((criterion) => (
            <div key={criterion.key}>
              <dt>
                {bi(...criterionNames[criterion.key])} · {criterion.band}
              </dt>
              <dd>{criterion.comment}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="exam-block">
        <h3>{bi('Phát âm', 'Pronunciation')}</h3>
        {report.pronunciation && <p>{report.pronunciation}</p>}
        {report.sounds.length > 0 ? (
          <div className="exam-table-wrap">
            <table className="exam-sounds">
              <caption className="sr-only">
                {bi(
                  'Những từ giám khảo nghe chưa đúng âm',
                  'Words whose sounds the examiner heard wrongly',
                )}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{bi('Từ', 'Word')}</th>
                  <th scope="col">{bi('Nghe thành', 'Heard as')}</th>
                  <th scope="col">{bi('Lỗi', 'Problem')}</th>
                  <th scope="col">{bi('Số lần', 'Times')}</th>
                </tr>
              </thead>
              <tbody>
                {report.sounds.map((sound) => (
                  <tr key={`${sound.word}-${sound.kind}`}>
                    <td lang="en">{sound.word}</td>
                    <td lang="en">“{sound.heard}”</td>
                    <td>
                      {soundKindNames[sound.kind] ? bi(...soundKindNames[sound.kind]) : sound.kind}
                    </td>
                    <td>{sound.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            {bi(
              'Giám khảo không nghe thấy lỗi âm rõ ràng nào.',
              'The examiner heard no clear sound errors.',
            )}
          </p>
        )}
      </div>

      {report.skills.length > 0 && (
        <div className="exam-block">
          <h3>{bi('Kỹ năng nên luyện tiếp', 'Skills to practise next')}</h3>
          <ul className="exam-skills">
            {report.skills.map((skill) => {
              const link = skillLinks[skill.key];
              return (
                <li key={skill.key}>
                  <div>
                    <strong>{link ? bi(link.vi, link.en) : skill.key}</strong>
                    {skill.why && <p>{skill.why}</p>}
                  </div>
                  {link && (
                    <Link className="button" to={link.path}>
                      {bi('Luyện ngay', 'Practise')}
                      <SkillIcon skill="arrow" size={16} />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <dl className="exam-stats">
        <div>
          <dt>{bi('Thời gian nói', 'Speaking time')}</dt>
          <dd>
            {minutes}:{String(seconds).padStart(2, '0')}
          </dd>
        </div>
        <div>
          <dt>{bi('Tốc độ', 'Pace')}</dt>
          <dd>
            {report.stats.wordsPerMinute} {bi('từ/phút', 'words/min')}
          </dd>
        </div>
        <div>
          <dt>{bi('Từ đệm (um, uh…)', 'Fillers (um, uh…)')}</dt>
          <dd>{report.stats.fillers}</dd>
        </div>
        <div>
          <dt>{bi('Ngừng từ 2 giây', 'Pauses of 2 s+')}</dt>
          <dd>{report.stats.longPauses}</dd>
        </div>
        {report.stats.facePresence !== undefined && (
          <div>
            <dt>{bi('Nhìn vào camera', 'Facing the camera')}</dt>
            <dd>{report.stats.facePresence}%</dd>
          </div>
        )}
      </dl>

      <div className="exam-actions">
        <button type="button" className="primary" onClick={onRestart} disabled={examsLeft === 0}>
          <SkillIcon skill="sync" size={18} />
          {bi('Thi lần nữa', 'Take another test')}
        </button>
        <button type="button" onClick={onDownload}>
          <SkillIcon skill="download" size={18} />
          {bi('Tải báo cáo', 'Download report')}
        </button>
        {examsLeft !== null && (
          <small className="muted">
            {examsLeft === 0
              ? bi('Bạn đã dùng hết lượt thi hôm nay.', 'You have used today’s tests.')
              : bi(`Còn ${examsLeft} lượt thi hôm nay.`, `${examsLeft} tests left today.`)}
          </small>
        )}
      </div>
    </section>
  );
}
