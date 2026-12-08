import React, {useEffect, useState} from 'react';
import {Box, Text, useInput} from 'ink';
import {AvailableUpdate, UpdateStatus, activatePortableUpdate, checkForUpdate, currentVersion, installPortableUpdate} from '../services/update.js';

export function UpdateScreen({onBack}: {onBack: () => void}) {
  const [status, setStatus] = useState<UpdateStatus>();
  const [message, setMessage] = useState('Checking for releases…');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [installedPath, setInstalledPath] = useState<string>();

  async function refresh() {
    setBusy(true);
    setMessage('Checking for releases…');
    try {
      const result = await checkForUpdate();
      setStatus(result);
      setMessage(result.kind === 'none' ? 'No Loddi release has been published yet.'
        : result.kind === 'current' ? 'You have the latest published version.'
          : result.kind === 'ahead' ? 'This build is newer than the latest published version.'
            : result.asset ? `Loddi v${result.version} is ready to download.`
              : `Loddi v${result.version} exists, but no archive is available for this platform.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally { setBusy(false); }
  }

  useEffect(() => { void refresh(); }, []);

  async function install(update: AvailableUpdate) {
    setConfirm(false);
    setBusy(true);
    try {
      const launcher = await installPortableUpdate(update, setMessage);
      await activatePortableUpdate(update.version);
      setInstalledPath(launcher);
      setMessage(`Loddi v${update.version} is active. Exit and run loddi again.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally { setBusy(false); }
  }

  useInput((input, key) => {
    if (busy) return;
    if (confirm) {
      if (input.toLowerCase() === 'y' && status?.kind === 'available' && status.asset) void install(status);
      else if (input.toLowerCase() === 'n' || key.escape) {
        setConfirm(false);
      }
      return;
    }
    if (input.toLowerCase() === 'r') void refresh();
    else if (input.toLowerCase() === 'i' && status?.kind === 'available' && status.asset) setConfirm(true);
    else if (key.escape || input.toLowerCase() === 'q') onBack();
  });

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box borderStyle="round" borderColor="cyan" paddingX={1}><Text bold color="cyan">Loddi update</Text></Box>
      <Text>Current version: v{currentVersion}</Text>
      {status?.kind === 'available' && <Text>Latest release: v{status.version}</Text>}
      <Text dimColor>{message}</Text>
      {installedPath && <Text color="green">Run: {installedPath}</Text>}
      {confirm && <Text color="yellow">Install this verified release beside the current version? [y/N]</Text>}
      <Box marginTop={1}><Text dimColor>R check again · I install beside current version · Esc back</Text></Box>
    </Box>
  );
}
