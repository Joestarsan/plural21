---
name: plural21
description: Checks plural forms in app translations (localization, i18n, l10n) by running every number from 0 to 1000 and looking at what the reader sees. Catches "1 file" shown for 21, a lost number, a missing few or many form, a literal # in Flutter. Use after translating or editing Flutter .arb, Xcode .xcstrings, ICU or i18next .json files, when adding a language such as Russian, Ukrainian, Polish, Croatian, Lithuanian or Arabic, when asked to check, review or QA translations, or when a user reports a wrong number or word form in a localized app.
license: MIT
---

# plural21

Run `node plural21.mjs --json <folder with translations>` from this skill's folder (`--source` if the original language is not English). It needs Node 20 or newer and only reads files. Exit code 1 means there are errors.

## Fixing what it finds

- `frozen-count`: put the placeholder from the message into that branch: `one{1 файл}` becomes `one{{count} файл}`. A number written as a word ("Один день") and a text without any number ("delete this item?") are the same bug.
  - Do not delete the branch. The language needs it, and the next form would be used with the wrong ending.
  - Do not switch to `=1` in Flutter. It compiles to `one` and changes nothing.
- `literal-hash`: in `.arb` write `{count}` instead of `#`. First check that the app does not replace `#` itself in code.
- `lost-count`: compare with the original. If the sentence reads naturally without the number and the number is on screen anyway, tell the user and use `--ignore key`.
- `missing-form`: add the branch with the right word form. `node plural21.mjs --table <locale>` shows which numbers it is for.
- `frozen-zero`: write the placeholder or add a text for zero. Skip it if the text is never shown for 0.
- `skipped-file`: the language could not be read from `@@locale` or the file name. Find out which language it is and tell the user it was not checked.

Look at every finding before editing and keep the rest of the sentence as it is. Run the check again after the fix. If the project translates through Crowdin, Weblate or Locize, changes in the files will be overwritten: say so and fix it there.
