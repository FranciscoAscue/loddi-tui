import type {EditorBuffer} from './editor-buffer.js';
import {columnOnVisualRow, visualViewport} from './editor-layout.js';

export type MouseEvent =
  | {kind: 'click'; x: number; y: number}
  | {kind: 'scroll'; direction: 'up' | 'down'};

// SGR 1006 mouse sequences arrive through Ink's useInput as "[<...M".
export function parseMouseInput(input: string): MouseEvent | undefined {
  const match = input.match(/^\[<([0-9]+);([0-9]+);([0-9]+)([Mm])$/);
  if (!match) return undefined;
  const button = Number(match[1]);
  const x = Number(match[2]);
  const y = Number(match[3]);
  if (button === 64 && match[4] === 'M') return {kind: 'scroll', direction: 'up'};
  if (button === 65 && match[4] === 'M') return {kind: 'scroll', direction: 'down'};
  if (button === 0 && match[4] === 'M') return {kind: 'click', x, y};
  return undefined;
}

export function cursorFromMouse(
  buffer: EditorBuffer,
  x: number,
  y: number,
  height: number,
  sourceWidth = Infinity,
): EditorBuffer | undefined {
  // Editor layout: header on row 1, border on row 2, source starts on row 3.
  if (y < 3 || y >= height + 3) return undefined;
  const viewport = visualViewport(buffer, sourceWidth, height);
  const visual = viewport.rows[viewport.start + y - 3];
  if (!visual) return undefined;
  const gutterWidth = String(buffer.lines.length).length + 3;
  const sourceColumn = Math.max(0, x - (4 + gutterWidth));
  const column = columnOnVisualRow(buffer.lines, viewport.rows, viewport.start + y - 3, sourceColumn);
  return {...buffer, cursor: {row: visual.row, column}};
}
