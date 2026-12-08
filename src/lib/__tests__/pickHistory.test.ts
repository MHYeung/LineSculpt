import { describe, expect, it } from "vitest";
import {
  appendPick,
  clearPicks,
  emptyPickHistory,
  redoPicks,
  removePickAt,
  undoPicks,
  type PickHistory,
} from "@/lib/pickHistory";

describe("pick history", () => {
  it("undoes and redoes add, remove, and clear", () => {
    let history: PickHistory<string> = emptyPickHistory();
    history = appendPick(history, "dog");
    history = appendPick(history, "person");
    expect(history.present).toEqual(["dog", "person"]);

    history = undoPicks(history);
    expect(history.present).toEqual(["dog"]);

    history = redoPicks(history);
    expect(history.present).toEqual(["dog", "person"]);

    history = removePickAt(history, 0);
    expect(history.present).toEqual(["person"]);
    expect(history.future).toEqual([]);

    history = clearPicks(history);
    expect(history.present).toEqual([]);

    history = undoPicks(history);
    expect(history.present).toEqual(["person"]);
  });

  it("ignores undo, redo, and clear when there is nothing to change", () => {
    const empty = emptyPickHistory<string>();
    expect(undoPicks(empty)).toBe(empty);
    expect(redoPicks(empty)).toBe(empty);
    expect(clearPicks(empty)).toBe(empty);
    expect(removePickAt(appendPick(empty, "a"), 4).present).toEqual(["a"]);
  });

  it("drops the oldest snapshot once history is full", () => {
    let history: PickHistory<number> = emptyPickHistory();
    history = appendPick(history, 0, 2);
    history = appendPick(history, 1, 2);
    history = appendPick(history, 2, 2);
    expect(history.past).toEqual([[0], [0, 1]]);
    expect(history.present).toEqual([0, 1, 2]);
  });
});