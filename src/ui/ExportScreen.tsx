import React, {useEffect, useState} from 'react';
import {Box, Text, useInput} from 'ink';
import {BookProject} from '../services/project.js';
import {ExportFormat, exportBook} from '../services/export.js';
import {exportStyles, listExportStyles} from '../services/export-style.js';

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
  const [style, setStyle] = useState('academic');
  const [styles, setStyles] = useState(Object.entries(exportStyles));
  useEffect(() => {
    let active = true;
    void listExportStyles().then(value => { if (active) setStyles(value); })
      .catch(error => { if (active) setMessage(String(error)); });
    return () => { active = false; };
  }, []);
  const selected = Math.max(0, styles.findIndex(([id]) => id === style));
  const profile = styles[selected]![1];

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
    else if (key.upArrow || key.downArrow) setStyle(styles[(selected + (key.upArrow ? -1 : 1) + styles.length) % styles.length]![0]);
    else if (key.return) void runExport(format);
    else if (input.toLowerCase() === 'd') onDependencies();
    else if (key.escape || input.toLowerCase() === 'q') onBack();
  });

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box paddingX={1}>
        <Text bold color="cyan">Export · {project.book.title}</Text>
      </Box>
      <Box flexDirection="column" marginTop={1} paddingX={1}>
        <Text>Format  <Text bold color="cyan">{format.toUpperCase()}</Text>  ← →</Text>
        <Text>Style   <Text bold color="cyan">{profile.label}</Text>  ↑ ↓  ({selected + 1}/{styles.length})</Text>
        <Text dimColor>{profile.description}</Text>
        {format === 'pdf' && project.book.output.pdfEngine && project.book.output.pdfEngine !== 'typst' && (
          <Text color="yellow">This PDF engine uses the original layout. Book styles require Typst.</Text>
        )}
      </Box>
      <Text dimColor>Enter export · D publishing tools · Esc back</Text>
      <Text color={message.startsWith('Created') ? 'green' : 'white'}>{busy ? '◌ ' : ''}{message}</Text>
    </Box>
  );
}
