import {mkdtemp, readFile, readdir, rm, stat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import unzipper from 'unzipper';
import {initializeProject, ensureCover, addChapter, saveDocument} from '../dist/services/project.js';
import {exportBook} from '../dist/services/export.js';

const temporary = await mkdtemp(path.join(os.tmpdir(), 'loddi-publish-'));
try {
  const project = await initializeProject(path.join(temporary, 'book'), 'Publishing smoke book');
  await ensureCover(project);
  const chapter = await addChapter(project, 'Multilingual chapter');
  await saveDocument(project, chapter, '# Multilingual chapter\n\nEspañol · Ελληνικά · العربية\n\n$$\nx^2 + y^2 = z^2\n$$\n');

  for (const style of [undefined, 'literary', 'academic']) {
    for (const format of ['epub', 'pdf']) {
      const output = await exportBook(project, format, () => {}, {style});
      if ((await stat(output)).size < 100) throw new Error(`${style} ${format.toUpperCase()} output is unexpectedly small.`);
      const magic = (await readFile(output)).subarray(0, 4).toString('latin1');
      if (format === 'pdf' && magic !== '%PDF') throw new Error('PDF output has an invalid header.');
      if (format === 'epub' && !magic.startsWith('PK')) throw new Error('EPUB output is not a ZIP archive.');
      if (format === 'epub' && style) {
        const archive = await unzipper.Open.file(output);
        const expected = style === 'literary' ? 'text-indent: 1.2em' : 'border-collapse: collapse';
        const stylesheets = await Promise.all(archive.files.filter(file => file.path.endsWith('.css'))
          .map(async file => (await file.buffer()).toString()));
        if (!stylesheets.some(css => css.includes(expected))) throw new Error(`Missing ${style} EPUB styles.`);
        const chapters = archive.files.filter(file => file.path.endsWith('.xhtml'));
        const pages = await Promise.all(chapters.map(async file => (await file.buffer()).toString()));
        if (!pages.some(page => page.includes('<math '))) throw new Error('EPUB is missing the test equation in MathML.');
      }
      process.stdout.write(`${style ?? 'default'} ${format.toUpperCase()} export works: ${path.basename(output)}\n`);
    }
  }
  if ((await readdir(path.join(project.root, project.book.output.directory))).some(name => name.startsWith('.loddi-export-'))) {
    throw new Error('An export staging directory was left behind.');
  }
} finally {
  await rm(temporary, {recursive: true, force: true});
}
