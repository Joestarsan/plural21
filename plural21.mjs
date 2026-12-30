#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { table } from './src/check.mjs';
import { checkFiles, isLocale } from './src/formats.mjs';

const HELP = `plural21 [paths]            check translations (default: this folder)
  --source en               the language you write in
  --ignore key              skip one key, can be repeated
  --strict                  warnings fail the run too
  --json                    machine-readable report
plural21 --table ru         which numbers each plural form answers for
  --ordinal                 the same for 1st, 2nd, 3rd

Reads Flutter .arb, Xcode .xcstrings, ICU .json (FormatJS, next-intl) and i18next .json.
Exit code: 0 clean, 1 problems found, 2 wrong usage.`;

const bad = (text) => { console.error(text); process.exit(2); };
let args;
try {
  args = parseArgs({ allowPositionals: true, options: {
    source: { type: 'string', default: 'en' }, ignore: { type: 'string', multiple: true, default: [] }, strict: { type: 'boolean' },
    json: { type: 'boolean' }, table: { type: 'string' }, ordinal: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
} catch (error) { bad(`${error.message}\n\n${HELP}`); }
const { values: opt, positionals } = args;
if (opt.help) { console.log(HELP); process.exit(0); }

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (color ? `\x1b[${code}m${text}\x1b[0m` : text);
const red = paint(31), yellow = paint(33), dim = paint(2), bold = paint(1);

if (opt.table) {
  if (!isLocale(opt.table)) bad(`unknown locale: ${opt.table}`);
  for (const [name, numbers] of Object.entries(table(opt.table, opt.ordinal))) {
    console.log(`${bold(name.padEnd(6))} ${numbers.slice(0, 12).join(' ')}${numbers.length > 12 ? ' ...' : ''}`);
  }
  process.exit(0);
}

const paths = positionals.length ? positionals : ['.'];
for (const path of paths) if (!existsSync(path)) bad(`no such path: ${path}`);
const report = checkFiles(paths, { source: opt.source, ignore: opt.ignore });
const errors = report.issues.filter((i) => i.level === 'error').length, warnings = report.issues.length - errors;
const failed = errors > 0 || (opt.strict && warnings > 0);

if (opt.json) console.log(JSON.stringify({ ok: !failed, errors, warnings, ...report }, null, 2));
else {
  for (const i of report.issues) {
    const mark = i.level === 'error' ? red('error') : yellow('warn ');
    console.log(`${mark}  ${relative('.', i.file) || i.file}${i.line ? `:${i.line}` : ''}  ${bold(i.key ?? '')}  ${dim(i.rule)}`);
    if (i.n !== null && i.shows !== null) console.log(`       ${String(i.n).padStart(4)} shows  ${bold(`"${i.shows}"`)}`);
    console.log(`       ${i.why}\n`);
  }
  if (!report.plurals && !report.issues.length) console.log('No plurals found. Point me at the folder with your translation files.');
  else console.log(`${report.plurals} plurals in ${report.locales} languages: ${errors ? red(`${errors} errors`) : '0 errors'}, ${warnings} warnings`);
}
process.exitCode = failed ? 1 : 0;
