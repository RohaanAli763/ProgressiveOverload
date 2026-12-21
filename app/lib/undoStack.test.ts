import { createUndoStack } from './undoStack';

describe('createUndoStack', () => {
  it('undoes the newest entry first', () => {
    const calls: string[] = [];
    const stack = createUndoStack();
    stack.push({ label: 'a', undo: () => (calls.push('a'), true) });
    stack.push({ label: 'b', undo: () => (calls.push('b'), true) });
    expect(stack.undoLatest()).toBe('b');
    expect(stack.undoLatest()).toBe('a');
    expect(calls).toEqual(['b', 'a']);
    expect(stack.undoLatest()).toBeNull();
  });

  it('skips entries that no longer apply', () => {
    const stack = createUndoStack();
    stack.push({ label: 'old', undo: () => true });
    stack.push({ label: 'stale', undo: () => false });
    expect(stack.undoLatest()).toBe('old');
    expect(stack.size).toBe(0);
  });

  it('keeps only the newest entries', () => {
    const stack = createUndoStack(2);
    stack.push({ label: '1', undo: () => true });
    stack.push({ label: '2', undo: () => true });
    stack.push({ label: '3', undo: () => true });
    expect(stack.size).toBe(2);
    expect(stack.undoLatest()).toBe('3');
    expect(stack.undoLatest()).toBe('2');
    expect(stack.undoLatest()).toBeNull();
  });

  it('can be cleared', () => {
    const stack = createUndoStack();
    stack.push({ label: 'a', undo: () => true });
    stack.clear();
    expect(stack.undoLatest()).toBeNull();
  });
});
