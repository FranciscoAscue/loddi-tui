#!/usr/bin/env node
import process from 'node:process';
import {createInterface} from 'node:readline/promises';
import path from 'node:path';
import React from 'react';
import {Command} from 'commander';
import {render} from 'ink';
import {initializeProject, loadProject, loadStandaloneDocument} from './services/project.js';
import {checkProject} from './services/check.js';
import {exportBook, ExportFormat} from './services/export.js';
import {installExportStyle, listExportStyles} from './services/export-style.js';
import {inspectTools, installPandoc, installTypst, platformLabel, resolveTool} from './services/tools.js';
import {App, StandaloneEditor} from './ui/App.js';
import {activatePortableUpdate, checkForUpdate, currentVersion, installPortableUpdate, runActivePortable} from './services/update.js';

const program = new Command()
  .name('loddi')
  .description('Terminal publishing environment for Markdown books')
  .version(currentVersion);

program
  .command('update')
  .description('Check for and install the latest portable release side by side')
  .option('--check', 'Only check for a newer release')
  .option('-y, --yes', 'Confirm installation without an interactive prompt')
  .action(async (options: {check?: boolean; yes?: boolean}) => {
    const status = await checkForUpdate();
    if (status.kind === 'none') {
      process.stdout.write('No Loddi release has been published yet.\n');
    } else if (status.kind === 'current') {
      process.stdout.write(`Loddi v${currentVersion} is current.\n`);
    } else if (status.kind === 'ahead') {
      process.stdout.write(`Loddi v${currentVersion} is newer than the latest published release.\n`);
    } else {
      process.stdout.write(`Loddi v${status.version} is available (current: v${currentVersion}).\n`);
      if (!status.asset) {
        process.stdout.write('No portable archive is available for this platform yet.\n');
      } else if (!options.check) {
        let confirmed = options.yes === true;
        if (!confirmed && process.stdin.isTTY && process.stdout.isTTY) {
          const prompt = createInterface({input: process.stdin, output: process.stdout});
          try {
            confirmed = /^y(es)?$/i.test((await prompt.question('Install this verified release beside the current version? [y/N] ')).trim());
          } finally { prompt.close(); }
        }
        if (!confirmed) {
          process.stdout.write(process.stdin.isTTY ? 'Update cancelled.\n' : 'Update not installed. Run loddi update --yes to confirm non-interactively.\n');
          return;
        }
        const launcher = await installPortableUpdate(status, message => process.stdout.write(`${message}\n`));
        await activatePortableUpdate(status.version);
        process.stdout.write(`Loddi v${status.version} is active. Run loddi again.\n`);
        process.stdout.write(`Portable launcher: ${JSON.stringify(launcher)}\n`);
        process.stdout.write('Your existing Loddi installation and manuscripts were not changed.\n');
      }
    }
  });

program
  .command('init')
  .description('Create a Loddi project')
  .argument('[directory]', 'Project directory', '.')
  .option('-t, --title <title>', 'Book title')
  .option('--adopt', 'Index existing Markdown files without moving or rewriting them')
  .option('--publishing', 'Set up missing Pandoc and Typst tools before creating the project')
  .action(async (directory: string, options: {title?: string; adopt?: boolean; publishing?: boolean}) => {
    if (options.publishing) await setupPublishing();
    const project = await initializeProject(directory, options.title, {adoptExisting: options.adopt === true});
    process.stdout.write(`Project created at ${project.root}\n`);
    if (options.adopt) process.stdout.write(`Indexed ${project.book.content.length} Markdown files.\n`);
    process.stdout.write(`Open it with: loddi ${JSON.stringify(project.root)}\n`);
  });

program
  .command('check')
  .description('Validate the project and external tools')
  .argument('[directory]', 'Project directory', '.')
  .action(async (directory: string) => {
    const project = await loadProject(directory);
    const diagnostics = await checkProject(project);
    if (diagnostics.length === 0) {
      process.stdout.write('✓ Project is valid\n');
      return;
    }
    for (const diagnostic of diagnostics) {
      const icon = diagnostic.level === 'error' ? '✗' : '!';
      const location = diagnostic.file ? `${diagnostic.file}${diagnostic.line ? `:${diagnostic.line}` : ''}: ` : '';
      process.stdout.write(`${icon} ${location}${diagnostic.message}\n`);
    }
    if (diagnostics.some(item => item.level === 'error')) process.exitCode = 1;
  });

program
  .command('export')
  .description('Export a book without opening the TUI')
  .argument('<format>', 'Output format: epub or pdf')
  .argument('[directory]', 'Project directory', '.')
  .option('--style <style>', 'Book layout ID from loddi styles list')
  .action(async (format: string, directory: string, options: {style?: string}) => {
    if (format !== 'epub' && format !== 'pdf') throw new Error('Format must be epub or pdf.');
    const project = await loadProject(directory);
    const style = options.style;
    const output = await exportBook(project, format as ExportFormat, message => process.stdout.write(`${message}\n`), style ? {style} : {});
    process.stdout.write(`Export complete: ${output}\n`);
  });

const toolsCommand = program.command('tools').description('Inspect and install optional publishing tools');

async function setupPublishing() {
  const progress = (message: string) => process.stdout.write(message + '\n');
  if (!await resolveTool('pandoc')) await installPandoc(progress);
  if (!await resolveTool('typst')) await installTypst(progress);
  progress('Pandoc and Typst are ready.');
}

toolsCommand.command('setup').description('Set up missing publishing tools').action(setupPublishing);

const stylesCommand = program.command('styles').description('Manage book layout modules');
stylesCommand.command('list', {isDefault: true}).action(async () => {
  for (const [id, profile] of await listExportStyles()) console.log(id + ' · ' + profile.label);
});
stylesCommand.command('install').argument('<module.json>').action(async (file: string) => {
  console.log('Installed style: ' + await installExportStyle(file));
});

toolsCommand
  .command('status', {isDefault: true})
  .description('Show optional tool status')
  .action(async () => {
    process.stdout.write(`Platform: ${platformLabel()}\n`);
    for (const tool of await inspectTools()) {
      process.stdout.write(`${tool.installed ? '✓' : '!'} ${tool.label}: ${tool.version || 'not installed'}\n`);
      if (!tool.installed) process.stdout.write(`  ${tool.installHint}\n`);
    }
  });

toolsCommand
  .command('install')
  .description('Install an optional tool in Loddi user data')
  .argument('<tool>', 'Tool name: pandoc or typst')
  .action(async (tool: string) => {
    if (tool === 'pandoc') await installPandoc(message => process.stdout.write(`${message}\n`));
    else if (tool === 'typst') await installTypst(message => process.stdout.write(`${message}\n`));
    else throw new Error('Tool must be pandoc or typst.');
  });

program
  .argument('[directory]', 'Project to open', '.')
  .action(async (directory: string) => {
    const target = path.resolve(directory);
    const standalone = /\.md$/i.test(target) ? await loadStandaloneDocument(target) : undefined;
    const project = standalone ? undefined : await loadProject(target);
    const instance = render(standalone
      ? <StandaloneEditor project={standalone.project} relativePath={standalone.relativePath} />
      : <App project={project!} />, {
      alternateScreen: true,
      exitOnCtrlC: false,
    });
    await instance.waitUntilExit();
  });

const activeExitCode = runActivePortable(process.argv.slice(2));
if (activeExitCode !== undefined) process.exitCode = activeExitCode;
else program.parseAsync().catch(error => {
  process.stderr.write(`Error: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
