import { useEffect, useRef } from 'react';
import { useBi } from '../../../i18n';
import type { ExamLine, ExamReport } from '../../../services/speakingExam';

export interface ScriptLine extends ExamLine {
  /** The answer is still being heard. */
  pending?: boolean;
}

/**
 * The conversation as a script: who spoke, in which part, and what was said. After marking, each answer the
 * examiner commented on carries the comment and a better version. The server numbers only answers it heard.
 */
export function ExamTranscript({
  lines,
  report,
  live,
}: {
  lines: ScriptLine[];
  report?: ExamReport;
  /** During the test the script scrolls in its own box and follows the newest line. */
  live: boolean;
}) {
  const bi = useBi();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = box.current;
    if (live && element) element.scrollTop = element.scrollHeight;
  }, [lines, live]);
  let turn = 0;
  return (
    <section className="panel exam-script" aria-labelledby="exam-script-title">
      <h2 id="exam-script-title">{bi('Hội thoại', 'Conversation')}</h2>
      {lines.length === 0 ? (
        <p className="muted">
          {bi(
            'Câu hỏi của giám khảo và câu trả lời của bạn sẽ hiện ở đây.',
            "The examiner's questions and your answers appear here.",
          )}
        </p>
      ) : (
        <div
          className={live ? 'exam-script-box live' : 'exam-script-box'}
          ref={box}
          tabIndex={live ? 0 : undefined}
        >
          <ol className="exam-lines" aria-live={live ? 'polite' : 'off'} aria-relevant="additions">
            {lines.map((line, index) => {
              const heard = line.who === 'learner' && line.text.length > 0;
              if (heard) turn++;
              const note = heard ? report?.answers.find((a) => a.turn === turn) : undefined;
              const newPart = index === 0 || lines[index - 1].part !== line.part;
              return (
                <li key={index} className={`exam-line ${line.who}`}>
                  {newPart && (
                    <span className="exam-part-chip">
                      {bi(`Phần ${line.part}`, `Part ${line.part}`)}
                    </span>
                  )}
                  <span className="exam-who">
                    {line.who === 'examiner' ? bi('Giám khảo', 'Examiner') : bi('Bạn', 'You')}
                  </span>
                  <div className="exam-said">
                    {line.pending ? (
                      <p className="muted exam-pending">
                        {bi('Đang nghe lại câu trả lời…', 'Listening to your answer…')}
                      </p>
                    ) : line.who === 'learner' && !heard ? (
                      <p className="muted">
                        {bi('(Không nghe thấy câu trả lời)', '(No answer heard)')}
                      </p>
                    ) : (
                      <p lang="en">{line.text}</p>
                    )}
                    {line.seconds !== undefined && !line.pending && (
                      <small className="muted">{Math.round(line.seconds)} s</small>
                    )}
                    {note && (
                      <div className="exam-note">
                        {note.comment && <p>{note.comment}</p>}
                        {note.better && (
                          <details>
                            <summary>{bi('Xem câu trả lời gợi ý', 'See a better answer')}</summary>
                            <p lang="en">{note.better}</p>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
