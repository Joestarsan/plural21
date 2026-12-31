# plural21: check plural forms in app translations

**An agent skill and command line tool for app localization (i18n).** It finds the text that says "1 file" to someone who has 21. Works on Flutter `.arb`, Xcode `.xcstrings`, ICU and i18next `.json`, inside Claude Code, Codex, Cursor and other agents, or in CI.

## Why an app says "1 file" when there are 21

An open source gallery app, in Russian. You select 21 photos and press delete. It asks:

> Вы уверены, что хотите удалить этот объект?
>
> Are you sure you want to delete **this item**?

The translation has every form and every placeholder. It is still wrong, because in Russian the form called `one` is not only 1. It is 1, 21, 31, 41, 101. Ukrainian, Croatian, Serbian, Lithuanian and more do the same.

I ran plural21 on open source Flutter apps that have Russian or Ukrainian texts with a number in them. **75 of 124 had this bug, in 620 texts.** Some of what a person with 21 of something would read:

| The text | What it says for 21 |
|---|---|
| delete photos | "delete this item?" |
| download chapters | "download 1 chapter" |
| next measurement in 21 days | "tomorrow" |
| repeat every 21 weeks | "every week" |

## Install as a skill

Claude Code, Codex, Cursor and other agents:

```bash
npx skills add Joestarsan/plural21
```

Or as a Claude Code plugin:

```bash
claude plugin install plural21 --marketplace Joestarsan/plural21
```

Then ask for it in your own words:

- "check my translations"
- "are the plural forms right in Russian and Polish?"
- "I added a language to my Flutter app, look over the arb files"
- "users say the app shows 1 day instead of 21"

The agent runs the check, reads every finding and fixes the text.

## Or run it yourself

Needs Node 20 or newer. No dependencies, no API keys, nothing leaves your machine.

```bash
npx github:Joestarsan/plural21 path/to/translations
```

```
error  lib/l10n/app_uk.arb:4  trialOffer  frozen-count
         21 shows  "Безкоштовно 1 день, потім {price} на рік"
       "one" also answers for 21, 31, 41 and more, write {days} in it
```

That one promises a 1 day free trial to somebody who gets 21.

The exit code is 1 when something is wrong, so it can sit in CI as is. `--json` gives a report for scripts and agents. To see it work, run it on `examples/broken`.

## How it works

It does not compare strings. It runs every plural for each number from 0 to 1000, picks the branch the way the real library would, and looks at what the reader sees. The language rules come from `Intl.PluralRules`, which is already inside Node.

You can ask it about a language:

```
$ node plural21.mjs --table ru
many   0 5 6 7 8 9 10 11 12 13 14 15 ...
one    1 21 31 41 51 61 71 81 91 101 121 131 ...
few    2 3 4 22 23 24 32 33 34 42 43 44 ...
```

## What it finds

| Rule | What happened |
|---|---|
| `frozen-count` | the branch answers for many numbers, but its text only fits one of them |
| `lost-count` | the original shows the number, the translation never does |
| `literal-hash` | `#` in a Flutter file. Flutter prints it as `#`, the person reads "# files" |
| `no-other`, `syntax`, `unreadable` | the message or the file is broken |
| `missing-form` (warning) | the language needs a `few` or `many` branch and it is not there |
| `frozen-zero` (warning) | French, Portuguese, Hindi: `one` also means 0, so an empty list says "1 file" |
| `skipped-file` (warning) | the language of the file is unknown, nothing was checked |

`--strict` fails on warnings too. `--ignore key` skips a text you have checked yourself.

## The Flutter trap

`=1{1 файл}` looks like the safe fix, because `=1` should mean exactly 1. In Flutter it does not. `gen-l10n` compiles `=1` into `one`, so it still answers for 21. I generated the code with Flutter 3.50.4 and ran it:

```
 1 -> 1 файл
 2 -> 2 файла
21 -> 1 файл
31 -> 1 файл
```

The real fix is to write `{count}` in that branch.

## What it does not do

- It does not translate and does not judge the translation, only the numbers in it. For the whole translation, with tone, glossary and a second reader, there is [say-it-native](https://github.com/Joestarsan/say-it-native). It has this check built in.
- It looks at whole numbers from 0 to 1000. Fractions and millions are skipped.
- I compared the main case with the real libraries: Flutter 3.50.4, FormatJS (intl-messageformat 13.1.0), i18next 25.10.10 and 27.2.17. Xcode String Catalogs follow Apple's documented rules here, not a test.
- It checks the text, not your screens. If a number can never reach 21 in your app, the finding is harmless.
- Android `strings.xml` is not covered, see below.

## Similar checks

- Android Lint has [ImpliedQuantity](https://googlesamples.github.io/android-custom-lint-rules/checks/ImpliedQuantity.md.html) for `strings.xml`.
- FormatJS has an ESLint rule, [no-plural-one-without-count](https://github.com/formatjs/formatjs/blob/main/packages/eslint-plugin-formatjs/rules/no-plural-one-without-count.ts), for messages written in your JavaScript code.
- Other translation linters I looked at check that every plural form is there. This one reads what the form says for each number.

## About the 75 of 124

On December 30, 2026 I took 150 repositories that GitHub code search returned for Flutter translation files in Russian, Ukrainian and Polish. After dropping copies of the same app and files without numbers in the text, 124 with Russian or Ukrainian were left. Only errors where 21 gets the wrong text are counted. It is a sample, not all of GitHub.

## Where it comes from

I ship apps in many languages and the translations are written by models. A model gets the grammar right and still writes "1 day" in the branch that also serves 21. Tell it "don't write the number there" and it deletes the branch, which is a different bug. So the check had to run the numbers, not read the text.

MIT
