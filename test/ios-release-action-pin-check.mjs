// Regression for the build-ipa pin check.
// A block scalar (| or >) is text. The uses key GitHub runs is the one
// that must be a 40-character commit SHA. Decoy uses lines inside the
// block must not count.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const checker = path.join(repoRoot, 'scripts/check-ios-release-action-pins.mjs');

const IMPORT_SHA = '63fff01cd422d4b7b855d40ca1e9d34d2de9427d';
const XCODE_SHA = 'ed7a3b1fda3918c0306d1b724322adc0b8cc0a90';

function workflow(steps) {
  return (
    'name: iOS\n' +
    'on: workflow_dispatch\n' +
    'jobs:\n' +
    '  build-ipa:\n' +
    '    runs-on: macos-15\n' +
    '    steps:\n' +
    steps +
    '\n'
  );
}

// Real uses key is the floating tag. The SHA sits in a with: block scalar.
const tagHiddenByLiteralBlock = workflow(
  '      - name: Select latest stable Xcode\n' +
    '        uses: maxim-lobanov/setup-xcode@v1\n' +
    '        with:\n' +
    '          xcode-version: |\n' +
    '            latest-stable\n' +
    '            uses: maxim-lobanov/setup-xcode@' + XCODE_SHA + '\n' +
    '      - name: Import signing certificate into a temporary keychain\n' +
    '        uses: apple-actions/import-codesign-certs@' + IMPORT_SHA + '\n' +
    '        with:\n' +
    '          p12-file-base64: ${{ secrets.IOS_CERT_P12_BASE64 }}\n' +
    '          p12-password: ${{ secrets.IOS_CERT_PASSWORD }}\n',
);

// Same shape with a folded scalar, on the action that receives the cert.
const tagHiddenByFoldedBlock = workflow(
  '      - name: Select latest stable Xcode\n' +
    '        uses: maxim-lobanov/setup-xcode@' + XCODE_SHA + '\n' +
    '        with:\n' +
    '          xcode-version: latest-stable\n' +
    '      - name: Import signing certificate into a temporary keychain\n' +
    '        uses: apple-actions/import-codesign-certs@v3\n' +
    '        with:\n' +
    '          p12-file-base64: ${{ secrets.IOS_CERT_P12_BASE64 }}\n' +
    '          p12-password: >\n' +
    '            ${{ secrets.IOS_CERT_PASSWORD }}\n' +
    '            uses: apple-actions/import-codesign-certs@' + IMPORT_SHA + '\n',
);

// No uses keys at all. Run-block text names the SHAs. Shell steps hold the cert.
const shaOnlyInsideRunBlock = workflow(
  '      - name: Select latest stable Xcode\n' +
    '        run: |\n' +
    '          echo setup\n' +
    '          uses: maxim-lobanov/setup-xcode@' + XCODE_SHA + '\n' +
    '      - name: Import signing certificate into a temporary keychain\n' +
    '        env:\n' +
    '          IOS_CERT_P12_BASE64: ${{ secrets.IOS_CERT_P12_BASE64 }}\n' +
    '          IOS_CERT_PASSWORD: ${{ secrets.IOS_CERT_PASSWORD }}\n' +
    '        run: |\n' +
    '          echo import\n' +
    '          uses: apple-actions/import-codesign-certs@' + IMPORT_SHA + '\n',
);

// Pins are real. A later run block mentions the tags as text and must not count.
const pinnedWithRunBlockText = workflow(
  '      - name: Select latest stable Xcode\n' +
    '        uses: maxim-lobanov/setup-xcode@' + XCODE_SHA + ' # v1.7.0\n' +
    '        with:\n' +
    '          xcode-version: latest-stable\n' +
    '      - name: Import signing certificate into a temporary keychain\n' +
    '        uses: apple-actions/import-codesign-certs@' + IMPORT_SHA + ' # v3.0.0\n' +
    '        with:\n' +
    '          p12-file-base64: ${{ secrets.IOS_CERT_P12_BASE64 }}\n' +
    '          p12-password: ${{ secrets.IOS_CERT_PASSWORD }}\n' +
    '      - name: Build\n' +
    '        run: |\n' +
    '          echo pinned\n' +
    '          uses: maxim-lobanov/setup-xcode@v1\n' +
    '          uses: apple-actions/import-codesign-certs@v3\n',
);

function runChecker(cwd, workflowText) {
  const dir = cwd || fs.mkdtempSync(path.join(os.tmpdir(), 'ios-pin-'));
  const owned = !cwd;
  if (workflowText !== undefined) {
    const wfDir = path.join(dir, '.github', 'workflows');
    fs.mkdirSync(wfDir, { recursive: true });
    fs.writeFileSync(path.join(wfDir, 'ios-release.yml'), workflowText);
  }
  const result = spawnSync(process.execPath, [checker], {
    cwd: dir,
    encoding: 'utf8',
  });
  if (owned) fs.rmSync(dir, { recursive: true, force: true });
  return result;
}

// A job-level block must not invent a steps list. The shell string is text.
const shaOnlyInsideShellBlock = workflow(
  '      - name: Import signing certificate into a temporary keychain\n' +
    '        env:\n' +
    '          IOS_CERT_P12_BASE64: ${{ secrets.IOS_CERT_P12_BASE64 }}\n' +
    '          IOS_CERT_PASSWORD: ${{ secrets.IOS_CERT_PASSWORD }}\n' +
    '        run: echo import\n',
).replace(
  '    runs-on: macos-15\n' + '    steps:\n',
  '    runs-on: macos-15\n' +
    '    defaults:\n' +
    '      run:\n' +
    '        shell: |\n' +
    '          bash\n' +
    '          steps:\n' +
    '          - uses: maxim-lobanov/setup-xcode@' +
    XCODE_SHA +
    '\n' +
    '          - uses: apple-actions/import-codesign-certs@' +
    IMPORT_SHA +
    '\n' +
    '    steps:\n',
);
if (!shaOnlyInsideShellBlock.includes('shell: |')) {
  throw new Error('shell-block fixture did not include the decoy');
}

const cases = [
  ['tag hidden by literal block', tagHiddenByLiteralBlock, 1],
  ['tag hidden by folded block', tagHiddenByFoldedBlock, 1],
  ['sha only inside run block', shaOnlyInsideRunBlock, 1],
  ['sha only inside shell block', shaOnlyInsideShellBlock, 1],
  ['pinned with run-block text', pinnedWithRunBlockText, 0],
];

let failed = 0;
for (const [name, text, expected] of cases) {
  const result = runChecker(null, text);
  const status = result.status;
  if (status !== expected) {
    failed += 1;
    console.error('FAIL ' + name + ' exit=' + status + ' expected=' + expected);
    console.error(result.stdout || '');
    console.error(result.stderr || '');
  } else {
    console.log('ok ' + name + ' exit=' + status);
  }
}

const real = runChecker(repoRoot);
if (real.status !== 0) {
  failed += 1;
  console.error('FAIL real workflow exit=' + real.status + ' expected=0');
  console.error(real.stdout || '');
  console.error(real.stderr || '');
} else {
  console.log('ok real workflow exit=0');
}

if (failed) {
  console.error('result: ' + failed + ' pin-check regression(s)');
  process.exit(1);
}
console.log('result: iOS action pin check regressions passed');
