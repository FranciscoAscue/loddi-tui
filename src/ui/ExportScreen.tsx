import React, {useState} from 'react';
import {Box, Text, useInput} from 'ink';
import {BookProject} from '../services/project.js';
import {ExportFormat, exportBook} from '../services/export.js';
import {exportStyles, type ExportStyle} from '../services/export-style.js';

export function ExportScreen({
  project,
  onBack,
  onDependencies,
  initialFormat,
}: {
  project: BookProject;
  onBack: () => void;
  onDependencies: () => void;
  initialFormat?: ExportFormat;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Choose a book style and format, then press Enter.');
  const [format, setFormat] = useState<ExportFormat>(initialFormat ?? 'pdf');
  const [style, setStyle] = useState<ExportStyle>('academic');

  async function runExport(selectedFormat: ExportFormat) {
    setBusy(true);
    try {
      const supportsStyle = selectedFormat === 'epub' || (project.book.output.pdfEngine || 'typst') === 'typst';
      await exportBook(project, selectedFormat, setMessage, supportsStyle ? {style} : {});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  useInput((input, key) => {
    if (busy) return;
    if (input.toLowerCase() === 'e') setFormat('epub');
    else if (input.toLowerCase() === 'p') setFormat('pdf');
    else if (input.toLowerCase() === 'l') setStyle('literary');
    else if (input.toLowerCase() === 'a') setStyle('academic');
    else if (key.leftArrow || key.rightArrow) setFormat(value => value === 'pdf' ? 'epub' : 'pdf');
    else if (key.upArrow || key.downArrow) setStyle(value => value === 'academic' ? 'literary' : 'academic');
    else if (key.return) void runExport(format);
    else if (input.toLowerCase() === 'd') onDependencies();
    else if (key.escape || input.toLowerCase() === 'q') onBack();
  });

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box borderStyle="round" borderColor="cyan" paddingX={1}>
        <Text bold color="cyan">Export · {project.book.title}</Text>
      </Box>
      <Box flexDirection="column" borderStyle="round" marginTop={1} paddingX={1}>
        <Text bold color={style === 'literary' ? 'cyan' : 'white'}>{style === 'literary' ? '› ' : '  '}[L] {exportStyles.literary.label}</Text>
        <Text dimColor>{exportStyles.literary.description}</Text>
        <Text bold color={style === 'academic' ? 'cyan' : 'white'}>{style === 'academic' ? '› ' : '  '}[A] {exportStyles.academic.label}</Text>
        <Text dimColor>{exportStyles.academic.description}</Text>
        {format === 'pdf' && project.book.output.pdfEngine && project.book.output.pdfEngine !== 'typst' && (
          <Text color="yellow">This PDF engine uses the original layout. Book styles require Typst.</Text>
        )}
        <Text> </Text>
        <Text bold color={format === 'epub' ? 'cyan' : 'white'}>{format === 'epub' ? '› ' : '  '}[E] EPUB 3</Text>
        <Text bold color={format === 'pdf' ? 'cyan' : 'white'}>{format === 'pdf' ? '› ' : '  '}[P] PDF · Pandoc + {project.book.output.pdfEngine}</Text>
        <Text bold>[D] Dependencies</Text>
        <Text dimColor>Check or install the external tools used by the export pipeline.</Text>
      </Box>
      <Text dimColor>↑↓ style · ←→ format · Enter export · Esc back</Text>
      <Text color={message.startsWith('Created') ? 'green' : 'white'}>{busy ? '◌ ' : ''}{message}</Text>
    </Box>
  );
}
