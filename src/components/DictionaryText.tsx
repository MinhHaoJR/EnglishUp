import { useState } from 'react';
import { useApp } from '../app/store';
import { vocabulary } from '../data/content';
import { db } from '../services/storage';
import { useBi } from '../i18n';
import { useLive } from './shared';
import { SpeakButton } from './SpeakButton';
import type { EvidenceSegment } from '../services/evidence';
/**
 * A passage whose words open the dictionary. With `segments` (from evidenceSegments) the sentences that answer the
 * questions are marked, each with its question number.
 */
export function DictionaryText({ text, segments }: { text: string; segments?: EvidenceSegment[] }) {
  const bi = useBi();
  useApp((s) => s.refresh);
  const [selected, setSelected] = useState('');
  const seen = new Set<number>();
  /* Each word keeps its punctuation on the same line ("started." never wraps before the dot). */
  const words = (part: string) =>
    part.split(/(\s+)/).map((chunk, i) =>
      /^\s*$/.test(chunk) ? (
        chunk
      ) : (
        <span className="whitespace-nowrap" key={i}>
          {chunk.split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/).map((piece, j) =>
            /^[A-Za-z]/.test(piece) ? (
              <button
                className="word-button"
                key={j}
                onClick={() => setSelected(piece)}
                aria-label={`${bi('Tra từ', 'Look up')} ${piece}`}
              >
                {piece}
              </button>
            ) : (
              piece
            ),
          )}
        </span>
      ),
    );
  const { value: custom = [] } = useLive(() => db.words.toArray());
  const normalized = selected.toLowerCase();
  const word = [...custom, ...vocabulary].find((w) => w.word.toLowerCase() === normalized);
  return (
    <>
      <div className="prose">
        {segments
          ? segments.map((segment, i) => {
              if (!segment.marks.length) return <span key={i}>{words(segment.text)}</span>;
              const first = segment.marks.filter((m) => !seen.has(m.n));
              first.forEach((m) => seen.add(m.n));
              const right = segment.marks.every((m) => m.right);
              return (
                <mark
                  key={i}
                  className={`evidence-mark ${right ? 'right' : 'wrong'}`}
                  title={segment.marks.map((m) => `${bi('Câu', 'Question')} ${m.n}`).join(', ')}
                >
                  {first.map((m) => (
                    <span key={m.n} className={`evidence-tag ${m.right ? 'right' : 'wrong'}`}>
                      <span className="sr-only">{bi('Đáp án câu', 'Answer to question')} </span>
                      {m.n}
                    </span>
                  ))}
                  {words(segment.text)}
                </mark>
              );
            })
          : words(text)}
      </div>
      {selected && (
        <section className="dictionary-box" aria-label={bi('Tra từ', 'Dictionary')}>
          <div className="flex justify-between items-center">
            <h3>{selected}</h3>
            <button
              aria-label={bi('Đóng tra từ', 'Close dictionary')}
              onClick={() => setSelected('')}
            >
              ×
            </button>
          </div>
          {word ? (
            <>
              <p>
                {word.ipa} · {word.pos}
              </p>
              <strong>{word.meaning}</strong>
              <p>{word.definition}</p>
              <div className="actions">
                <SpeakButton text={word.word} />
              </div>
            </>
          ) : (
            <p className="muted">
              {bi('Chưa có trong từ điển của EnglishUp.', 'Not in the EnglishUp dictionary yet.')}
            </p>
          )}
        </section>
      )}
    </>
  );
}
