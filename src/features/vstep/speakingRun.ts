import type { VstepExam } from '../../data/schema';
import type { Transcriber, TranscriberError } from '../../services/transcriber';
import { PART3_TALK_SECONDS, SPEAKING_PARTS, type SpokenAnswer } from '../../services/vstep';

/** One thing the examiner asks and the candidate answers. */
export interface SpeakingTurn {
  part: 1 | 2 | 3;
  /** The answer's question number, as the server knows it (Part 1: 0–5 over both topics). */
  question: number;
  /** What the examiner says. */
  line: string;
  /** A minute to prepare comes after the examiner's words (Parts 2 and 3). */
  prepare: boolean;
  /** The longest this answer may take, in seconds (the Part 3 talk). */
  limit: number | null;
}

/** The longest answer the server accepts. */
const MAX_TEXT = 4000;
const MAX_SECONDS = 300;

/** The turns of each part, in order: six social questions, the solution discussion, the talk and its follow-ups. */
export function speakingTurns(exam: VstepExam): SpeakingTurn[][] {
  const { part1, part2, part3 } = exam.speaking;
  return [
    part1.flatMap((topic, t) =>
      topic.questions.map((text, i) => ({
        part: 1 as const,
        question: t * topic.questions.length + i,
        line: i === 0 ? `Let's talk about ${topic.topic}. ${text}` : text,
        prepare: false,
        limit: null,
      })),
    ),
    [
      {
        part: 2,
        question: 0,
        line: `${part2.situation} The options are: ${part2.options.join(', ')}. ${part2.question} You have one minute to prepare.`,
        prepare: true,
        limit: null,
      },
    ],
    [
      {
        part: 3,
        question: 0,
        line: `Now you are going to talk about this topic: ${part3.topic} You have one minute to prepare, and then you can talk for up to two minutes.`,
        prepare: true,
        limit: PART3_TALK_SECONDS,
      },
      ...part3.followUps.map((text, i) => ({
        part: 3 as const,
        question: i + 1,
        line: text,
        prepare: false,
        limit: null,
      })),
    ],
  ];
}

export type SpeakingPhase = 'asking' | 'preparing' | 'answering' | 'saving' | 'done';
export interface SpeakingState {
  /** 0, 1 or 2: Parts 1 to 3. */
  part: number;
  turn: number;
  phase: SpeakingPhase;
  /** When the part's time is up (ms since the epoch). */
  partEnds: number;
  /** When the preparation, or the Part 3 talk, is up. */
  phaseEnds: number | null;
  /** What the recognizer has written down of this answer so far. */
  heard: string;
  error: TranscriberError | null;
}

export interface SpeakingRun {
  readonly state: SpeakingState;
  readonly turns: SpeakingTurn[][];
  start(): void;
  /** Called every quarter second: ends the preparation, the talk or the part when their time is up. */
  tick(): void;
  /** Stops the examiner and answers now, ends the preparation, or ends the answer and moves on. */
  next(): void;
  /** Ends the speaking test immediately, saving any answer currently being heard. */
  submit(): void;
  /** Listens again after the recognizer failed. */
  retry(): void;
  dispose(): void;
}

/**
 * Runs the 12-minute speaking test: the examiner asks (aloud, and the words are on screen), the candidate prepares
 * where the part allows it, then answers while the recognizer writes the answer down. Each part ends when its time is
 * up, whatever is happening; the answers then go to `onDone`.
 */
export function createSpeakingRun(options: {
  exam: VstepExam;
  makeTranscriber: (handlers: {
    onText: (text: string) => void;
    onError: (error: TranscriberError) => void;
  }) => Transcriber;
  /** Says a line; `done` runs once it has been said (or could not be). */
  ask: (line: string, done: () => void) => { stop(): void };
  onChange: (state: SpeakingState) => void;
  onDone: (answers: SpokenAnswer[]) => void;
  now?: () => number;
}): SpeakingRun {
  const now = options.now ?? Date.now;
  const turns = speakingTurns(options.exam);
  const answers: SpokenAnswer[] = [];
  let state: SpeakingState = {
    part: 0,
    turn: 0,
    phase: 'asking',
    partEnds: 0,
    phaseEnds: null,
    heard: '',
    error: null,
  };
  let asking: { stop(): void } | null = null;
  let answerStart = 0;
  let disposed = false;
  const set = (change: Partial<SpeakingState>) => {
    state = { ...state, ...change };
    if (!disposed) options.onChange(state);
  };
  const transcriber = options.makeTranscriber({
    onText: (heard) => {
      if (state.phase === 'answering') set({ heard });
    },
    onError: (error) => set({ error }),
  });
  const current = () => turns[state.part][state.turn];

  function ask() {
    set({ phase: 'asking', phaseEnds: null, heard: '', error: null });
    const { part, turn } = state;
    asking = options.ask(current().line, () => {
      if (!disposed && state.phase === 'asking' && state.part === part && state.turn === turn)
        asked();
    });
  }
  function asked() {
    asking = null;
    if (current().prepare)
      set({ phase: 'preparing', phaseEnds: now() + SPEAKING_PARTS[state.part].prep * 1000 });
    else listen();
  }
  function listen() {
    answerStart = now();
    const limit = current().limit;
    set({
      phase: 'answering',
      phaseEnds: limit ? answerStart + limit * 1000 : null,
      heard: '',
      error: null,
    });
    transcriber.start();
  }
  /** Ends the answer and keeps it; then the next turn, next part, or finishes the whole run when ending early. */
  async function save(partOver: boolean, endRun = false) {
    const { part, turn } = state;
    set({ phase: 'saving', phaseEnds: null });
    const text = (await transcriber.stop()).slice(0, MAX_TEXT);
    if (disposed) return;
    const { part: number, question } = turns[part][turn];
    answers.push({
      part: number,
      question,
      text,
      seconds: Math.min(MAX_SECONDS, Math.max(0, Math.round((now() - answerStart) / 100) / 10)),
    });
    if (endRun) {
      set({ phase: 'done', phaseEnds: null });
      if (!disposed) options.onDone([...answers]);
    } else if (partOver || now() >= state.partEnds || turn + 1 >= turns[part].length) {
      nextPart();
    } else {
      set({ turn: turn + 1 });
      ask();
    }
  }
  function startPart(part: number) {
    set({ part, turn: 0, partEnds: now() + SPEAKING_PARTS[part].seconds * 1000 });
    ask();
  }
  function nextPart() {
    if (state.part + 1 < turns.length) startPart(state.part + 1);
    else {
      set({ phase: 'done', phaseEnds: null });
      if (!disposed) options.onDone([...answers]);
    }
  }

  return {
    get state() {
      return state;
    },
    turns,
    start: () => startPart(0),
    tick() {
      if (disposed || state.phase === 'saving' || state.phase === 'done') return;
      const at = now();
      if (at >= state.partEnds) {
        if (state.phase === 'answering') void save(true);
        else {
          asking?.stop();
          asking = null;
          nextPart();
        }
      } else if (state.phaseEnds !== null && at >= state.phaseEnds) {
        if (state.phase === 'preparing') listen();
        else if (state.phase === 'answering') void save(false);
      }
    },
    next() {
      if (state.phase === 'asking') {
        asking?.stop();
        asked();
      } else if (state.phase === 'preparing') listen();
      else if (state.phase === 'answering') void save(false);
    },
    submit() {
      if (disposed || state.phase === 'saving' || state.phase === 'done') return;
      if (state.phase === 'answering') {
        void save(true, true);
        return;
      }
      asking?.stop();
      asking = null;
      set({ phase: 'done', phaseEnds: null });
      if (!disposed) options.onDone([...answers]);
    },
    retry() {
      if (state.phase !== 'answering' || !state.error) return;
      set({ error: null });
      transcriber.start();
    },
    dispose() {
      disposed = true;
      asking?.stop();
      transcriber.dispose();
    },
  };
}
