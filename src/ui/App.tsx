import React, {useEffect, useMemo, useState} from 'react';
import {Box, useApp, useWindowSize} from 'ink';
import {BookProject} from '../services/project.js';
import {Dashboard} from './Dashboard.js';
import {Editor} from './Editor.js';
import {Dependencies} from './Dependencies.js';
import {ExportScreen} from './ExportScreen.js';
import {Overlay} from './Overlay.js';
import type {SlashCommand} from './commands.js';
import {ReviewScreen} from './ReviewScreen.js';
import {HelpScreen} from './HelpScreen.js';
import {FontsScreen} from './FontsScreen.js';
import {ReferencesScreen} from './ReferencesScreen.js';
import {UpdateScreen} from './UpdateScreen.js';
import {BookSettings} from './BookSettings.js';
import {startupUpdateNotice} from '../services/update.js';

type Modal =
  | {kind: 'dependencies'; install?: 'pandoc' | 'typst'}
  | {kind: 'export'; format?: 'epub' | 'pdf'}
  | {kind: 'review'}
  | {kind: 'fonts'}
  | {kind: 'references'}
  | {kind: 'update'}
  | {kind: 'help' | 'settings'};

export function App({project}: {project: BookProject}) {
  const {exit} = useApp();
  const {columns} = useWindowSize();
  const [openDocument, setOpenDocument] = useState<string>();
  const [modal, setModal] = useState<Modal>();
  const [, setRevision] = useState(0);
  // Bumped whenever the bibliography file is saved from /references so the
  // editor's citation picker reloads without requiring a full page refresh.
  const [bibRevision, setBibRevision] = useState(0);
  const [updateNotice, setUpdateNotice] = useState<string>();
  useEffect(() => {
    let active = true;
    void startupUpdateNotice().then(notice => {
      if (active) setUpdateNotice(notice);
    });
    return () => { active = false; };
  }, []);
  const commands = useMemo<SlashCommand[]>(() => [
    {value: '/export', description: 'Open export options'},
    {value: '/settings', description: 'Edit book title, subtitle, authors and language'},
    {value: '/export pdf', description: 'Choose a PDF book style'},
    {value: '/export epub', description: 'Choose an EPUB book style'},
    {value: '/install pandoc', description: 'Install or update Pandoc'},
    {value: '/install typst', description: 'Install or update Typst'},
    {value: '/dependencies', description: 'Inspect publishing tools'},
    {value: '/fonts', description: 'Choose an installed PDF font'},
    {value: '/references', description: 'Browse or import a BibTeX library'},
    {value: '/review', description: 'Review manuscript documents'},
    {value: '/check', description: 'Review manuscript diagnostics'},
    {value: '/update', description: 'Check for and install a newer Loddi'},
    {value: '/help', description: 'Show shortcuts and commands'},
    {value: '/quit', description: 'Exit Loddi'},
  ], []);

  if (openDocument) {
    return (
      <Editor
        project={project}
        relativePath={openDocument}
        bibRevision={bibRevision}
        updateNotice={updateNotice}
        onClose={() => setOpenDocument(undefined)}
      />
    );
  }

  function executeCommand(command: string) {
    if (command === '/export') setModal({kind: 'export'});
    else if (command === '/export pdf') setModal({kind: 'export', format: 'pdf'});
    else if (command === '/export epub') setModal({kind: 'export', format: 'epub'});
    else if (command === '/install pandoc') setModal({kind: 'dependencies', install: 'pandoc'});
    else if (command === '/install typst') setModal({kind: 'dependencies', install: 'typst'});
    else if (command === '/dependencies') setModal({kind: 'dependencies'});
    else if (command === '/fonts') setModal({kind: 'fonts'});
    else if (command === '/references') setModal({kind: 'references'});
    else if (command === '/review' || command === '/check') setModal({kind: 'review'});
    else if (command === '/update') {
      setModal({kind: 'update'});
    }
    else if (command === '/help') setModal({kind: 'help'});
    else if (command === '/settings') setModal({kind: 'settings'});
    else if (command === '/quit') exit();
  }

  const width = columns || 80;
  return (
    <Box flexDirection="column">
      {!modal && (
        <Dashboard
          project={project}
          updateNotice={updateNotice}
          commands={commands}
          active
          onOpen={setOpenDocument}
          onChanged={() => setRevision(value => value + 1)}
          onCommand={executeCommand}
          onQuit={() => exit()}
        />
      )}
      {modal?.kind === 'dependencies' && (
        <Overlay width={width}>
          <Dependencies {...(modal.install ? {initialInstall: modal.install} : {})} onBack={() => setModal(undefined)} />
        </Overlay>
      )}
      {modal?.kind === 'export' && (
        <Overlay width={width}>
          <ExportScreen
            project={project}
            {...(modal.format ? {initialFormat: modal.format} : {})}
            onBack={() => setModal(undefined)}
            onDependencies={() => setModal({kind: 'dependencies'})}
          />
        </Overlay>
      )}
      {modal?.kind === 'review' && (
        <Overlay width={width}>
          <ReviewScreen
            project={project}
            onBack={() => setModal(undefined)}
            onOpen={relativePath => {
              setModal(undefined);
              setOpenDocument(relativePath);
            }}
          />
        </Overlay>
      )}
      {modal?.kind === 'fonts' && (
        <Overlay width={width}>
          <FontsScreen
            project={project}
            onBack={() => setModal(undefined)}
            onChanged={() => setRevision(value => value + 1)}
          />
        </Overlay>
      )}
      {modal?.kind === 'references' && (
        <Overlay width={width}>
          <ReferencesScreen
            project={project}
            onBack={() => setModal(undefined)}
            onBibChanged={() => setBibRevision(value => value + 1)}
          />
        </Overlay>
      )}
      {modal?.kind === 'help' && (
        <Overlay width={width}>
          <HelpScreen onBack={() => setModal(undefined)} />
        </Overlay>
      )}
      {modal?.kind === 'settings' && (
        <Overlay width={width}><BookSettings project={project} onBack={() => setModal(undefined)} /></Overlay>
      )}
      {modal?.kind === 'update' && (
        <Overlay width={width}>
          <UpdateScreen onBack={() => setModal(undefined)} />
        </Overlay>
      )}
    </Box>
  );
}

export function StandaloneEditor({project, relativePath}: {project: BookProject; relativePath: string}) {
  const {exit} = useApp();
  const [updateNotice, setUpdateNotice] = useState<string>();
  useEffect(() => {
    let active = true;
    void startupUpdateNotice().then(notice => { if (active) setUpdateNotice(notice); });
    return () => { active = false; };
  }, []);
  return <Editor project={project} relativePath={relativePath} updateNotice={updateNotice} onClose={exit} />;
}
