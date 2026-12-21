// The last few things a screen can undo, newest first. An entry's `undo` returns false when it no
// longer applies (the set was already removed, the delete already went through), and the next
// older entry is tried instead, so a shake never silently does nothing while something older can be undone.

export type UndoEntry = { label: string; undo: () => boolean };

export const UNDO_STACK_MAX = 30;

export function createUndoStack(max: number = UNDO_STACK_MAX) {
  let entries: UndoEntry[] = [];
  return {
    push(entry: UndoEntry) {
      entries.push(entry);
      if (entries.length > max) entries = entries.slice(entries.length - max);
    },
    // Undoes the newest entry that still applies. Returns its label, or null when nothing was undone.
    undoLatest(): string | null {
      while (entries.length > 0) {
        const entry = entries.pop()!;
        if (entry.undo()) return entry.label;
      }
      return null;
    },
    clear() {
      entries = [];
    },
    get size() {
      return entries.length;
    },
  };
}
