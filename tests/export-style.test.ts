import {describe, expect, it} from 'vitest';
import {exportStyles, isExportStyle} from '../src/services/export-style.js';

describe('book export styles', () => {
  it('accepts only the two named styles', () => {
    expect(isExportStyle('literary')).toBe(true);
    expect(isExportStyle('academic')).toBe(true);
    expect(isExportStyle('slides')).toBe(false);
  });

  it('keeps distinct PDF and EPUB typography for prose and mathematics', () => {
    expect(exportStyles.literary.metadata.papersize).toBe('a5');
    expect(exportStyles.academic.metadata.papersize).toBe('a4');
    expect(exportStyles.literary.typstHeader).toContain('first-line-indent');
    expect(exportStyles.academic.typstHeader).toContain('math.equation(numbering:');
    expect(exportStyles.literary.epubCss).toContain('text-indent');
    expect(exportStyles.academic.epubCss).toContain('overflow-x: auto');
  });
});
