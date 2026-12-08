import {describe, expect, it} from 'vitest';
import {createBuffer, serializeBuffer} from '../src/domain/editor-buffer.js';
import {moveCursorVisual, visualRows, visualViewport} from '../src/domain/editor-layout.js';
import {cursorFromMouse} from '../src/domain/editor-mouse.js';

describe('editor soft wrapping', () => {
  it('wraps long logical lines without changing the Markdown source', () => {
    const buffer = createBuffer('abcdefghijkl\nnext');
    expect(visualRows(buffer.lines, 5)).toEqual([
      {row: 0, start: 0, end: 5},
      {row: 0, start: 5, end: 10},
      {row: 0, start: 10, end: 12},
      {row: 1, start: 0, end: 4},
    ]);
    expect(serializeBuffer(buffer)).toBe('abcdefghijkl\nnext');
  });

  it('keeps Unicode graphemes intact and follows visual rows with arrows', () => {
    const buffer = createBuffer('ab界cdéfg');
    expect(visualRows(buffer.lines, 4)).toEqual([
      {row: 0, start: 0, end: 3},
      {row: 0, start: 3, end: 7},
      {row: 0, start: 7, end: 8},
    ]);
    const down = moveCursorVisual({...buffer, cursor: {row: 0, column: 2}}, 4, 'down');
    expect(down.cursor).toEqual({row: 0, column: 5});
    expect(moveCursorVisual(down, 4, 'up').cursor).toEqual({row: 0, column: 2});
  });

  it('keeps the cursor visible and maps mouse clicks to continuation rows', () => {
    const buffer = {...createBuffer('abcdefghijkl\nnext'), cursor: {row: 0, column: 11}};
    expect(visualViewport(buffer, 5, 2).start).toBe(1);
    expect(cursorFromMouse(buffer, 8, 3, 2, 5)?.cursor).toEqual({row: 0, column: 5});
    expect(cursorFromMouse(buffer, 8, 4, 2, 5)?.cursor).toEqual({row: 0, column: 10});
  });

  it('wraps at word boundaries and can move up from a wider continuation', () => {
    const buffer = createBuffer('hi abcdef');
    expect(visualRows(buffer.lines, 6)).toEqual([{row: 0, start: 0, end: 3}, {row: 0, start: 3, end: 9}]);
    const cursor = {row: 0, column: 8};
    expect(moveCursorVisual({...buffer, cursor}, 6, 'up').cursor).toEqual({row: 0, column: 2});
    expect(cursorFromMouse(buffer, 13, 3, 3, 6)?.cursor).toEqual({row: 0, column: 2});
  });
});
