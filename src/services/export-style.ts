export type ExportStyle = 'literary' | 'academic';

export function isExportStyle(value: string): value is ExportStyle {
  return value === 'literary' || value === 'academic';
}

export const exportStyles: Record<ExportStyle, {
  label: string;
  description: string;
  metadata: Record<string, unknown>;
  typstHeader: string;
  epubCss: string;
}> = {
  literary: {
    label: 'Literary book',
    description: 'A5 pages, indented prose, unnumbered headings',
    metadata: {
      papersize: 'a5', fontsize: '11pt', linestretch: 1.35, 'page-numbering': '1',
      margin: {top: '1.8cm', bottom: '1.8cm', left: '2cm', right: '1.8cm'},
    },
    typstHeader: '#set par(first-line-indent: 1.2em, justify: true, leading: 0.65em, spacing: 0.25em)\n',
    epubCss: `body { font-family: serif; line-height: 1.45; }
p { text-indent: 1.2em; margin: 0 0 0.25em; }
h1, h2, h3 { font-family: serif; text-align: center; margin: 1.7em 0 0.8em; }
h1 + p, h2 + p, h3 + p { text-indent: 0; }
blockquote { font-style: italic; margin: 1em 1.5em; }
img { max-width: 100%; height: auto; }
`,
  },
  academic: {
    label: 'Academic book',
    description: 'A4 pages, numbered sections and display equations',
    metadata: {
      papersize: 'a4', fontsize: '11pt', linestretch: 1.2, 'page-numbering': '1',
      margin: {top: '2.4cm', bottom: '2.4cm', left: '2.7cm', right: '2.4cm'},
    },
    typstHeader: '#set par(justify: true, leading: 0.6em)\n#set math.equation(numbering: "(1)")\n',
    epubCss: `body { font-family: serif; line-height: 1.35; }
p { margin: 0.55em 0; }
h1, h2, h3, h4 { font-family: sans-serif; break-after: avoid; }
pre, table, math { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; margin: 1em 0; }
th, td { border: 1px solid #777; padding: 0.35em 0.5em; }
figure, img { max-width: 100%; }
`,
  },
};
