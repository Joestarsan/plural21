import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkFiles } from '../src/formats.mjs';
import { IcuError, parse, pluralsIn, prints } from '../src/icu.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const temp = mkdtempSync(join(tmpdir(), 'plural21-'));
after(() => rmSync(temp, { recursive: true, force: true }));

let folder = 0;
function check(files, options) {
  const dir = join(temp, String(folder++));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), typeof body === 'string' ? body : JSON.stringify(body, null, 2));
  }
  return checkFiles([dir], options).issues.map((i) => ({ rule: i.rule, branch: i.branch, n: i.n, shows: i.shows, locale: i.locale, level: i.level, why: i.why }));
}
const arb = (locale, text) => ({ [`app_${locale}.arb`]: { '@@locale': locale, x: text } });
const rules = (issues) => issues.map((i) => i.rule);

test('Russian: a frozen 1 is wrong at 21', () => {
  const [issue] = check(arb('ru', '{count, plural, one{1 файл} few{{count} файла} many{{count} файлов} other{{count} файла}}'));
  assert.deepEqual({ ...issue, why: 0 }, { rule: 'frozen-count', branch: 'one', n: 21, shows: '1 файл', locale: 'ru', level: 'error', why: 0 });
});

test('a number written as a word is caught too', () => {
  const [issue] = check(arb('uk', '{count, plural, one{Один день} few{{count} дні} many{{count} днів} other{{count} дня}}'));
  assert.equal(issue.n, 21);
});

test('=1 is not exact in Flutter, but it is in real ICU', () => {
  const text = '{count, plural, =1{1 файл} one{{count} файл} few{{count} файла} many{{count} файлов} other{{count} файла}}';
  assert.deepEqual(check(arb('ru', text.replace(' one{{count} файл}', ''))).map((i) => i.branch), ['=1']);
  assert.deepEqual(check({ 'ru.json': { x: text } }), []);
});

test('French "one" also means zero, unless zero has its own text', () => {
  const [issue] = check(arb('fr', '{count, plural, one{1 fichier} other{{count} fichiers}}'));
  assert.deepEqual([issue.rule, issue.n, issue.shows], ['frozen-zero', 0, '1 fichier']);
  assert.deepEqual(check(arb('fr', '{count, plural, =0{Aucun} one{1 fichier} other{{count} fichiers}}')), []);
});

test('languages where "one" is only 1 may write the number', () => {
  for (const locale of ['en', 'de', 'es', 'it', 'tr']) assert.deepEqual(check(arb(locale, '{count, plural, one{1 x} other{{count} xs}}')), [], locale);
});

test('another placeholder in the branch does not count', () => {
  const [issue] = check(arb('uk', '{days, plural, one{1 день, потім {price}} few{{days} дні, {price}} many{{days} днів, {price}} other{{days} дня, {price}}}'));
  assert.deepEqual([issue.rule, issue.shows], ['frozen-count', '1 день, потім {price}']);
});

test('text that never shows the number is left alone', () => {
  assert.deepEqual(check(arb('ru', '{count} {count, plural, one{файл} few{файла} many{файлов} other{файла}}')), []);
});

test('a select inside the branch is followed down every path', () => {
  const inner = (male) => `{count, plural, one{{g, select, male{${male}} other{{count} файл}}} few{{count} файла} many{{count} файлов} other{{count} файла}}`;
  assert.deepEqual(rules(check(arb('ru', inner('1 файл')))), ['frozen-count']);
  assert.deepEqual(check(arb('ru', inner('{count} файл'))), []);
});

test('missing forms are a warning, and millions do not count', () => {
  const [issue, ...rest] = check(arb('pl', '{count, plural, one{{count} plik} other{{count} pliku}}'));
  assert.deepEqual([issue.rule, issue.level, rest.length], ['missing-form', 'warning', 0]);
  assert.match(issue.why, /"many" and "few"/);
  assert.deepEqual(check(arb('es', '{count, plural, one{1 archivo} other{{count} archivos}}')), []);
});

test('a translation that loses the number', () => {
  const en = { x: '{count, plural, one{1 file} other{{count} files}}' };
  assert.deepEqual(rules(check({ 'en.json': en, 'ja.json': { x: '{count, plural, other{ファイル}}' } })), ['lost-count']);
  assert.deepEqual(rules(check({ 'en.json': en, 'ja.json': { x: 'ファイル' } })), ['lost-count']);
  const [issue] = check({ 'en.json': en, 'de.json': { x: '{count, plural, one{{count} Datei} other{Dateien}}' } });   // only "one" shows it
  assert.deepEqual([issue.rule, issue.n, issue.shows], ['lost-count', 2, 'Dateien']);
  assert.deepEqual(check({ 'en.json': en, 'ja.json': { x: '{count} 個のファイル' } }), []);
  assert.deepEqual(check({ 'en.json': en, 'ja.json': { x: '{count}: {count, plural, other{ファイル}}' } }), []);
});

test('Flutter prints # as it is, FormatJS turns it into the number', () => {
  const text = '{count, plural, one{# файл} few{# файла} many{# файлов} other{# файла}}';
  assert.ok(rules(check(arb('ru', text))).every((r) => r === 'literal-hash'));
  assert.equal(rules(check(arb('ru', text))).length, 3);   // `other` is only for fractions in Russian
  assert.deepEqual(check({ 'locales/ru/common.json': { a: { b: text } } }), []);
});

test('ordinals: English "one" is 1st, 21st, 31st', () => {
  const [issue] = check({ 'en.json': { x: '{n, selectordinal, one{1st} two{#nd} few{#rd} other{#th}}' } });
  assert.deepEqual([issue.n, issue.shows], [21, '1st']);
});

test('i18next keys', () => {
  const [issue] = check({ 'ru.json': { file_one: '1 файл', file_few: '{{count}} файла', file_many: '{{count}} файлов', file_other: '{{count}} файла', step_one: 'Шаг первый', file: 'Файл', hello: 'Привет, {{name}}' } });
  assert.deepEqual([issue.rule, issue.branch, issue.n], ['frozen-count', 'one', 21]);
});

test('an ICU plural inside i18next braces', () => {
  const [issue, ...rest] = check({ 'en.json': { x: '{{count}} file{{count, plural, one {} other {s}}}' } });
  assert.deepEqual([issue.rule, rest.length], ['syntax', 0]);
  assert.match(issue.why, /key_one and key_other/);
});

test('a digit inside another placeholder is not a frozen number', () => {
  assert.deepEqual(check({ 'uk.json': { left_one: 'Лишилося: {{0}}', left_few: 'Лишилося: {{0}}', left_many: 'Лишилося: {{0}}', left_other: 'Лишилося: {{0}}' } }), []);
});

test('Xcode String Catalogs, plain and with substitutions', () => {
  const unit = (value) => ({ stringUnit: { state: 'translated', value } });
  const plural = (one, word) => ({ variations: { plural: { one: unit(one), few: unit(`${word} файла`), many: unit(`${word} файлов`), other: unit(`${word} файла`) } } });
  const catalog = (ru) => ({ 'Localizable.xcstrings': { sourceLanguage: 'en', version: '1.0', strings: { '%lld files': { localizations: { ru } } } } });
  assert.deepEqual(check(catalog(plural('1 файл', '%lld'))).map((i) => i.n), [21]);
  assert.deepEqual(check(catalog(plural('%lld файл', '%lld'))), []);
  assert.deepEqual(rules(check(catalog({ ...unit('%#@files@ в папке'), substitutions: { files: { argNum: 1, formatSpecifier: 'lld', ...plural('1 файл', '%arg') } } }))), ['frozen-count']);
});

test('apostrophes: plain text in Flutter, quotes in ICU', () => {
  assert.equal(prints(pluralsIn(parse("{n, plural, other{l'{n}}}", { quotes: false })).next().value.branches[0].parts, 'n'), true);
  assert.equal(prints(pluralsIn(parse("{n, plural, other{l'{n}'}}")).next().value.branches[0].parts, 'n'), false);
  assert.deepEqual(parse("it''s {n}"), ["it's ", { arg: 'n' }]);
});

test('broken messages are reported, not guessed', () => {
  for (const text of ['{count, plural, one{1 file}', '{count, plural, one{a} other{b}} }', '{count, plural, }', '{count']) assert.throws(() => parse(text), IcuError, text);
  assert.deepEqual(rules(check(arb('ru', '{count, plural, one{1 файл} other{{count} файла}'))), ['syntax']);
  assert.deepEqual(rules(check(arb('ru', '{count, plural, one{{count} файл} few{{count} файла} many{{count} файлов}}'))), ['no-other']);
  assert.deepEqual(rules(check({ 'app_ru.arb': '{ "x": ' })), ['unreadable']);
});

test('the language comes from the file name the way Flutter projects write it', () => {
  const text = { x: '{count, plural, one{1 файл} few{{count} файла} many{{count} файлов} other{{count} файла}}' };
  for (const name of ['app_ru.arb', 'intl_ru.arb', 'ru.arb', 'my_app_ru.arb', 'app_ru_RU.arb']) assert.deepEqual(check({ [name]: text }).map((i) => [i.rule, i.locale.slice(0, 2)]), [['frozen-count', 'ru']], name);
  assert.deepEqual(check({ 'app_zh_Hant_TW.arb': { x: '{count, plural, other{{count} 個}}' } }), []);
});

test('an unknown language is skipped out loud, never checked with the rules of this computer', () => {
  const x = '{count, plural, one{1 x} other{{count} x}}';
  for (const files of [{ 'messages.arb': { x } }, { 'app_ru.arb': { '@@locale': 'xx', x } }, { 'app_ru.arb': { '@@locale': 'not a locale', x } }]) {
    assert.deepEqual(check(files).map((i) => [i.level, i.rule]), [['warning', 'skipped-file']]);
  }
});

test('a plain text that is not ICU is left alone', () => {
  assert.deepEqual(check(arb('ru', 'Детали {}')), []);
});

test('command line: exit codes and report', () => {
  const run = (...args) => spawnSync(process.execPath, [join(root, 'plural21.mjs'), ...args], { cwd: root, encoding: 'utf8' });
  assert.equal(run('examples/broken').status, 1);
  assert.equal(run('--strict', 'examples/fixed').status, 0);
  assert.equal(run('nowhere').status, 2);
  assert.equal(run('--wrong').status, 2);
  const report = JSON.parse(run('--json', 'examples/broken').stdout);
  assert.deepEqual([report.ok, report.errors, report.warnings, report.plurals], [false, 3, 2, 12]);
  assert.match(run('--table', 'ru').stdout, /one\s+1 21 31/);
});

test('--ignore skips a key', () => {
  assert.deepEqual(check(arb('ru', '{count, plural, one{1 x} other{{count} x}}'), { ignore: ['x'] }), []);
});
