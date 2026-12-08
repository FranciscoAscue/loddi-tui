import stringWidth from 'string-width';
import type {Cursor, EditorBuffer} from './editor-buffer.js';

export interface VisualRow {
  row: number;
  start: number;
  end: number;
}

const segmenter = new Intl.Segmenter(undefined, {granularity: 'grapheme'});
export const editorTab = '  ';

function graphemes(line: string): Array<{text: string; start: number; width: number}> {
  return [...segmenter.segment(line)]
    .map(part => ({text: part.segment, start: part.index, width: part.segment === '\t' ? editorTab.length : Math.max(1, stringWidth(part.segment))}));
}

export function graphemeStartBefore(line: string, column: number): number {
  return segmenter.segment(line).containing(column - 1)?.index ?? 0;
}

export function graphemeEndAt(line: string, column: number): number {
  const part = segmenter.segment(line).containing(column);
  return part ? part.index + part.segment.length : line.length;
}

const layoutCache = new WeakMap<string[], {width: number; rows: VisualRow[]}>();

export function visualRows(lines: string[], width: number): VisualRow[] {
  const cached = layoutCache.get(lines);
  if (cached?.width === width) return cached.rows;
  const limit = Number.isFinite(width) ? Math.max(2, Math.floor(width)) : Infinity;
  const rows: VisualRow[] = [];
  lines.forEach((line, row) => {
    const parts = graphemes(line);
    if (parts.length === 0) {
      rows.push({row, start: 0, end: 0});
      return;
    }
    for (let start = 0; start < parts.length;) {
      let end = start;
      let lastSpace = start;
      let used = 0;
      while (end < parts.length && used + parts[end]!.width <= limit) {
        const part = parts[end++]!;
        used += part.width;
        if (/^\s$/u.test(part.text)) lastSpace = end;
      }
      if (end === start) end += 1;
      else if (end < parts.length && lastSpace > start) end = lastSpace;
      rows.push({row, start: parts[start]!.start, end: parts[end]?.start ?? line.length});
      start = end;
    }
  });
  layoutCache.set(lines, {width, rows});
  return rows;
}

export function visualCursorIndex(rows: VisualRow[], cursor: Cursor): number {
  const index = rows.findIndex((item, position) => item.row === cursor.row
    && cursor.column >= item.start
    && (cursor.column < item.end || rows[position + 1]?.row !== cursor.row));
  return index < 0 ? 0 : index;
}

export function visualViewport(buffer: EditorBuffer, width: number, height: number): {rows: VisualRow[]; start: number} {
  const rows = visualRows(buffer.lines, width);
  const visible = Math.max(1, Math.floor(height));
  const cursor = visualCursorIndex(rows, buffer.cursor);
  return {rows, start: Math.max(0, Math.min(cursor - Math.floor(visible / 2), rows.length - visible))};
}

export function columnAtDisplayCell(line: string, start: number, end: number, target: number): number {
  let cells = 0;
  let column = start;
  for (const part of graphemes(line.slice(start, end))) {
    if (cells + part.width > target) break;
    cells += part.width;
    column = start + part.start + part.text.length;
  }
  return column;
}

export function columnOnVisualRow(lines: string[], rows: VisualRow[], index: number, target: number): number {
  const {row, start, end} = rows[index]!;
  const line = lines[row] ?? '';
  const column = columnAtDisplayCell(line, start, end, target);
  return column === end && rows[index + 1]?.row === row ? graphemeStartBefore(line, end) : column;
}

export function moveCursorVisual(buffer: EditorBuffer, width: number, direction: 'up' | 'down', count = 1): EditorBuffer {
  const rows = visualRows(buffer.lines, width);
  const index = visualCursorIndex(rows, buffer.cursor);
  const current = rows[index]!;
  const currentLine = buffer.lines[current.row] ?? '';
  const cells = stringWidth(currentLine.slice(current.start, buffer.cursor.column).replaceAll('\t', editorTab));
  const targetIndex = Math.max(0, Math.min(rows.length - 1, index + (direction === 'up' ? -count : count)));
  if (targetIndex === index) return buffer;
  const target = rows[targetIndex]!;
  const column = columnOnVisualRow(buffer.lines, rows, targetIndex, cells);
  return {...buffer, cursor: {row: target.row, column}};
}
