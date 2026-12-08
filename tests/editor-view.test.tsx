import React from 'react';
import {renderToString} from 'ink';
import {describe, expect, it} from 'vitest';
import {createBuffer} from '../src/domain/editor-buffer.js';
import {SourceView} from '../src/ui/Editor.js';

describe('editor source view', () => {
  it('shows continuation rows rather than truncating a long chapter line', () => {
    const buffer = {...createBuffer('abcdefghijklmnop'), cursor: {row: 0, column: 0}};
    const rendered = renderToString(<SourceView buffer={buffer} height={4} sourceWidth={6} />, {columns: 20});
    expect(rendered).not.toContain('...');
    expect(rendered).toContain('abcdef');
    expect(rendered).toContain('ghijkl');
    expect(rendered).toContain('mnop');
  });
});
