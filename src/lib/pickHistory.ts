export interface PickHistory<T> {
  past: T[][];
  present: T[];
  future: T[][];
}

export function emptyPickHistory<T>(): PickHistory<T> {
  return { past: [], present: [], future: [] };
}

const DEFAULT_MAX_PICK_HISTORY = 40;

function withPast<T>(
  history: PickHistory<T>,
  present: T[],
  max: number
): PickHistory<T> {
  const past = [...history.past, history.present];
  return {
    past: past.length > max ? past.slice(past.length - max) : past,
    present,
    future: [],
  };
}

export function appendPick<T>(
  history: PickHistory<T>,
  pick: T,
  max = DEFAULT_MAX_PICK_HISTORY
): PickHistory<T> {
  return withPast(history, [...history.present, pick], max);
}

export function removePickAt<T>(
  history: PickHistory<T>,
  index: number,
  max = DEFAULT_MAX_PICK_HISTORY
): PickHistory<T> {
  if (index < 0 || index >= history.present.length) return history;
  return withPast(
    history,
    history.present.filter((_, i) => i !== index),
    max
  );
}

export function clearPicks<T>(
  history: PickHistory<T>,
  max = DEFAULT_MAX_PICK_HISTORY
): PickHistory<T> {
  if (history.present.length === 0) return history;
  return withPast(history, [], max);
}

export function undoPicks<T>(history: PickHistory<T>): PickHistory<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoPicks<T>(history: PickHistory<T>): PickHistory<T> {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}
