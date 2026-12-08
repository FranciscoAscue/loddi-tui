import {access, mkdir, mkdtemp, rename, rm, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {slugify, resolveInProject} from '../domain/paths.js';
import {BookProject} from './project.js';
import {resolveTool} from './tools.js';
import {checkProject} from './check.js';
import YAML from 'yaml';
import {listExportStyles, type ExportStyle} from './export-style.js';

export type ExportFormat = 'epub' | 'pdf';
export type ExportOptions = {style?: ExportStyle};

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function nonEmpty(filePath: string): Promise<boolean> {
  try {
    return (await stat(filePath)).size > 0;
  } catch {
    return false;
  }
}

function run(executable: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {cwd, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe']});
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += String(chunk); });
    child.once('error', reject);
    child.once('close', code => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `Pandoc exited with code ${code ?? 'unknown'}.`));
    });
  });
}

function intersperse(documents: string[], separator: string): string[] {
  return documents.flatMap((document, index) => index === 0 ? [document] : [separator, document]);
}

export async function exportBook(
  project: BookProject,
  format: ExportFormat,
  onProgress: (message: string) => void = () => {},
  options: ExportOptions = {},
): Promise<string> {
  const style = options.style;
  const profile = style ? new Map(await listExportStyles()).get(style) : undefined;
  if (style && !profile) throw new Error('Unknown export style: ' + style);
  const pdfEngine = project.book.output.pdfEngine || 'typst';
  if (profile && format === 'pdf' && pdfEngine !== 'typst') {
    throw new Error('Styled PDF export requires output.pdfEngine: typst in book.yaml.');
  }
  onProgress('Running publication preflight…');
  const diagnostics = await checkProject(project);
  const errors = diagnostics.filter(item => item.level === 'error');
  if (errors.length > 0) {
    const details = errors.map(item => `${item.file ? `${item.file}${item.line ? `:${item.line}` : ''}: ` : ''}${item.message}`);
    throw new Error(`Publication preflight failed:\n${details.join('\n')}`);
  }
  const pandoc = await resolveTool('pandoc');
  if (!pandoc) throw new Error('Pandoc is required. Open Dependencies and install it first.');

  const documents: string[] = [];
  const coverDocument = resolveInProject(project.root, project.book.cover.document);
  if (await exists(coverDocument)) documents.push(project.book.cover.document);
  for (const relativePath of project.book.content) {
    if (!(await exists(resolveInProject(project.root, relativePath)))) {
      throw new Error(`Missing document: ${relativePath}`);
    }
    documents.push(relativePath);
  }
  if (documents.length === 0) throw new Error('The book has no documents to export.');

  const outputDirectory = resolveInProject(project.root, project.book.output.directory);
  await mkdir(outputDirectory, {recursive: true});
  const filename = `${slugify(project.book.title)}${style ? `-${style}` : ''}.${format}`;
  const outputPath = path.join(outputDirectory, filename);
  const staging = await mkdtemp(path.join(outputDirectory, '.loddi-export-'));
  try {
    await renderBook(project, format, documents, pandoc, staging, filename, pdfEngine, profile, onProgress);
    await rename(path.join(staging, filename), outputPath);
  } finally {
    await rm(staging, {recursive: true, force: true});
  }
  onProgress(`Created ${outputPath}`);
  return outputPath;
}

async function renderBook(
  project: BookProject, format: ExportFormat, documents: string[], pandoc: string,
  staging: string, filename: string, pdfEngine: string, profile: Awaited<ReturnType<typeof listExportStyles>>[number][1] | undefined,
  onProgress: (message: string) => void,
): Promise<void> {
  let inputs = documents;
  if (format === 'epub') {
    const separator = path.join(staging, 'page-break-epub.md');
    await writeFile(separator, '```{=html}\n<div style="break-before: page; page-break-before: always"></div>\n```\n', 'utf8');
    inputs = intersperse(documents, separator);
  } else {
    const typst = pdfEngine === 'typst';
    const separator = path.join(staging, 'page-break-pdf.md');
    const contents = path.join(staging, 'contents-pdf.md');
    await writeFile(separator, typst ? '```{=typst}\n#pagebreak()\n```\n' : '```{=latex}\n\\newpage\n```\n', 'utf8');
    await writeFile(contents, typst ? '```{=typst}\n#outline(title: [Contents], depth: 3)\n```\n' : '```{=latex}\n\\tableofcontents\n```\n', 'utf8');
    const coverIncluded = documents[0] === project.book.cover.document;
    const body = coverIncluded ? documents.slice(1) : documents;
    if (project.book.output.tableOfContents) {
      inputs = coverIncluded
        ? [documents[0]!, separator, contents, ...body.flatMap(document => [separator, document])]
        : [contents, ...body.flatMap(document => [separator, document])];
    } else {
      inputs = intersperse(documents, separator);
    }
  }
  const args = [
    ...inputs,
    '--standalone',
    '--metadata', `title=${project.book.title}`,
    '--metadata', `lang=${project.book.language}`,
    '--output', path.join(staging, filename),
  ];
  if (profile && format === 'pdf') {
    const styleMetadata = path.join(staging, 'export-style.yaml');
    await writeFile(styleMetadata, YAML.stringify(profile.metadata), 'utf8');
    args.push('--metadata-file', styleMetadata);
  }
  for (const author of project.book.author) args.push('--metadata', `author=${author}`);
  if (project.book.subtitle) args.push('--metadata', `subtitle=${project.book.subtitle}`);
  if (project.book.output.tableOfContents && format === 'epub') args.push('--table-of-contents', '--split-level', '1');
  if (profile?.numberedSections !== false && project.book.output.numberedSections) args.push('--number-sections');
  if (format === 'epub' && profile) {
    const css = path.join(staging, 'export-style.css');
    await writeFile(css, profile.epubCss, 'utf8');
    args.push('--css', css);
  }

  const bibliography = resolveInProject(project.root, project.book.bibliography);
  if (await nonEmpty(bibliography)) args.push('--bibliography', bibliography, '--citeproc');
  if (project.book.citationStyle) {
    const citationStyle = resolveInProject(project.root, project.book.citationStyle);
    if (await exists(citationStyle)) args.push('--csl', citationStyle);
  }

  if (format === 'epub' && project.book.cover.image) {
    const coverImage = resolveInProject(project.root, project.book.cover.image);
    if (await exists(coverImage)) args.push('--epub-cover-image', coverImage);
  }

  if (format === 'pdf') {
    let engine = pdfEngine;
    if (pdfEngine === 'typst') {
      const typst = await resolveTool('typst');
      if (!typst) throw new Error('Typst is required for PDF export. Open Dependencies for installation instructions.');
      engine = typst;
      args.push('--to', 'typst');
      if (profile) {
        const header = path.join(staging, 'export-style.typ');
        await writeFile(header, profile.typstHeader, 'utf8');
        args.push('--include-in-header', header);
      }
      if (project.book.output.mainFont) args.push('--variable', `mainfont=${project.book.output.mainFont}`);
    }
    args.push('--pdf-engine', engine);
  }

  onProgress(profile ? `Exporting ${profile.label.toLowerCase()} as ${format.toUpperCase()}…` : `Exporting ${format.toUpperCase()}…`);
  await run(pandoc, args, project.root);
}
