import React, {useState} from 'react';
import {Box, Text, useInput} from 'ink';
import {bookSchema} from '../domain/book.js';
import {regenerateSummary, saveBook, type BookProject} from '../services/project.js';
import {Prompt} from './Prompt.js';

export function BookSettings({project, onBack}: {project: BookProject; onBack: () => void}) {
  const labels = ['Title', 'Subtitle', 'Authors (separate with |)', 'Language tag'];
  const [values, setValues] = useState([project.book.title, project.book.subtitle ?? '', project.book.author.join(' | '), project.book.language]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save() {
    setBusy(true);
    try {
      const [title, subtitle, authors, language] = values.map(value => value.trim());
      const book = bookSchema.parse({...project.book, title, subtitle: subtitle || undefined, author: authors!.split('|').map(value => value.trim()).filter(Boolean), language});
      if (!language) throw new Error('Enter a language tag such as es or en.');
      await saveBook({...project, book});
      project.book = book;
      await regenerateSummary(project);
      setMessage('Book settings saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }
  useInput((input, key) => {
    if (busy) return;
    if (key.escape) onBack();
    else if (key.ctrl && input === 's') void save();
    else if (key.tab) setIndex(value => (value + (key.shift ? 3 : 1)) % 4);
  });
  return (
    <Box flexDirection="column">
      <Text bold color="cyan">Book settings</Text>
      {labels.map((label, field) => field === index && !busy
        ? <Prompt key={label} label={label} value={values[field]!} onSubmit={() => setIndex((index + 1) % 4)}
            onChange={value => setValues(fields => fields.map((old, i) => i === field ? value : old))} />
        : <Text key={label} dimColor>{label} · {values[field] || '—'}</Text>)}
      <Text dimColor>Tab next · Ctrl+S save · Esc back</Text>
      {message && <Text>{message}</Text>}
    </Box>
  );
}
