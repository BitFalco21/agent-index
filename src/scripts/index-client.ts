/** Asks the search thread. It starts on the first question, so pages that never search don't download the index. */
import type { Filters } from '../lib/search.ts';
import type { Answers, Question, Reply } from './search-worker.ts';

interface Waiting {
  resolve: (answer: never) => void;
  reject: (problem: Error) => void;
}
const waiting = new Map<number, Waiting>();
let worker: Worker | undefined;
let lastId = 0;

function start(): Worker {
  const started = new Worker(new URL('./search-worker.ts', import.meta.url), { type: 'module' });
  started.addEventListener('message', ({ data }: MessageEvent<Reply>) => {
    const asked = waiting.get(data.id);
    waiting.delete(data.id);
    if ('failed' in data) asked?.reject(new Error('The index could not be loaded'));
    else asked?.resolve(data.answer as never);
  });
  // The thread itself could not start. Forget it, so that the next question tries again.
  started.addEventListener('error', () => {
    started.terminate();
    worker = undefined;
    for (const { reject } of waiting.values()) reject(new Error('Search could not start'));
    waiting.clear();
  });
  return started;
}

function ask<K extends Question['kind']>(question: Extract<Question, { kind: K }>): Promise<Answers[K]> {
  return new Promise((resolve, reject) => {
    worker ??= start();
    const id = ++lastId;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, question });
  });
}

export function prepareIndex(): void {
  ask({ kind: 'prepare' }).catch(() => {});
}

export function searchIndex(filters: Filters, offset: number, limit: number, withCounts = false): Promise<Answers['search']> {
  return ask({ kind: 'search', filters, offset, limit, withCounts });
}

export function findTools(repos: string[]): Promise<Answers['find']> {
  return ask({ kind: 'find', repos });
}
