// Local check for the iOS release signing job.
// Reads only .github/workflows/ios-release.yml. Does not run the workflow,
// install actions, resolve secret expressions, or use the network.
// Secret names are recorded as yes/no. The expression text is never printed.

import fs from 'node:fs';
import path from 'node:path';

const workflowPath = path.resolve('.github/workflows/ios-release.yml');
const text = fs.readFileSync(workflowPath, 'utf8');

const SHA40 = /^[0-9a-f]{40}$/i;
const TARGETS = [
  'maxim-lobanov/setup-xcode',
  'apple-actions/import-codesign-certs',
];
const SECRET_NAMES = ['IOS_CERT_P12_BASE64', 'IOS_CERT_PASSWORD'];

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

// A trailing " # v1.7.0" comment is not part of the ref GitHub resolves.
function usesValue(raw) {
  let value = raw.trim();
  const commentAt = value.search(/\s+#/);
  if (commentAt !== -1) value = value.slice(0, commentAt).trim();
  return unquote(value);
}

function referencesSecret(value, name) {
  const pattern = new RegExp('(^|[^A-Za-z0-9_])' + name + '([^A-Za-z0-9_]|$)');
  return pattern.test(value);
}

// "|" and ">" start a block scalar. The body is text, so a uses line in it
// is not the action GitHub runs.
function isBlockScalarHeader(rawValue) {
  let value = rawValue.trim();
  const commentAt = value.search(/\s+#/);
  if (commentAt !== -1) value = value.slice(0, commentAt).trim();
  return /^[|>]([1-9][+-]?|[+-][1-9]?)?$/.test(value);
}

function opensBlockScalar(body) {
  let rest = body;
  if (rest.startsWith('- ')) rest = rest.slice(2);
  const colon = rest.indexOf(':');
  if (colon <= 0) return false;
  return isBlockScalarHeader(rest.slice(colon + 1));
}

const lines = text.split(/\r?\n/);
let inJobs = false;
let currentJob = null;
let inSteps = false;
let currentStep = null;
const jobs = new Map();

function stepsFor(name) {
  if (!jobs.has(name)) jobs.set(name, []);
  return jobs.get(name);
}

let blockScalarIndent = null;

for (let index = 0; index < lines.length; index += 1) {
  const line = lines[index];
  const trimmed = line.trim();
  const indent = line.match(/^ */)[0].length;

  if (blockScalarIndent !== null) {
    if (!trimmed || indent > blockScalarIndent) continue;
    blockScalarIndent = null;
  }

  if (!trimmed || trimmed.startsWith('#')) continue;

  const body = line.slice(indent);
  const armBlock = () => {
    if (opensBlockScalar(body)) blockScalarIndent = indent;
  };

  if (indent === 0 && body === 'jobs:') {
    inJobs = true;
    currentJob = null;
    inSteps = false;
    currentStep = null;
    armBlock();
    continue;
  }
  if (indent === 0) {
    inJobs = false;
    currentJob = null;
    inSteps = false;
    currentStep = null;
    armBlock();
    continue;
  }
  if (!inJobs) {
    armBlock();
    continue;
  }

  if (indent === 2 && body.endsWith(':') && !body.startsWith('- ')) {
    currentJob = body.slice(0, -1).trim();
    inSteps = false;
    currentStep = null;
    stepsFor(currentJob);
    armBlock();
    continue;
  }
  if (!currentJob) {
    armBlock();
    continue;
  }

  if (body === 'steps:') {
    inSteps = true;
    currentStep = null;
    armBlock();
    continue;
  }
  if (!inSteps) {
    armBlock();
    continue;
  }

  if (body.startsWith('- ')) {
    currentStep = { uses: null, usesLine: 0, with: [], inWith: false, withIndent: 0 };
    stepsFor(currentJob).push(currentStep);
    const rest = body.slice(2);
    if (rest.startsWith('uses:')) {
      currentStep.uses = usesValue(rest.slice('uses:'.length));
      currentStep.usesLine = index + 1;
    }
    armBlock();
    continue;
  }

  if (!currentStep) {
    armBlock();
    continue;
  }

  if (body.startsWith('uses:')) {
    currentStep.uses = usesValue(body.slice('uses:'.length));
    currentStep.usesLine = index + 1;
    currentStep.inWith = false;
    armBlock();
    continue;
  }

  if (body === 'with:' || body.startsWith('with:')) {
    currentStep.inWith = true;
    currentStep.withIndent = indent;
    armBlock();
    continue;
  }

  if (currentStep.inWith && indent > currentStep.withIndent) {
    const colon = body.indexOf(':');
    if (colon > 0) {
      currentStep.with.push({
        key: body.slice(0, colon).trim(),
        value: body.slice(colon + 1),
        line: index + 1,
      });
    }
    armBlock();
    continue;
  }

  if (currentStep.inWith && indent <= currentStep.withIndent) {
    currentStep.inWith = false;
  }
  armBlock();
}

const job = jobs.get('build-ipa');
if (!job) {
  console.log('job build-ipa: absent');
  process.exit(1);
}

const found = new Map();
for (const step of job) {
  if (!step.uses) continue;
  const at = step.uses.lastIndexOf('@');
  if (at <= 0) continue;
  const action = step.uses.slice(0, at);
  const ref = step.uses.slice(at + 1);
  if (!TARGETS.includes(action)) continue;
  if (!found.has(action)) found.set(action, []);
  found.get(action).push({
    ref,
    sha40: SHA40.test(ref),
    line: step.usesLine,
    with: step.with,
  });
}

let unpinned = false;
for (const action of TARGETS) {
  const hits = found.get(action) || [];
  if (hits.length === 0) {
    console.log('uses ' + action + ' in build-ipa: absent sha40=false');
    unpinned = true;
    continue;
  }
  for (const hit of hits) {
    console.log(
      'uses ' + action + ' ref=' + hit.ref + ' sha40=' + hit.sha40 + ' line=' + hit.line,
    );
    if (!hit.sha40) unpinned = true;
  }
}

const referenced = {
  IOS_CERT_P12_BASE64: false,
  IOS_CERT_PASSWORD: false,
};
for (const hit of found.get('apple-actions/import-codesign-certs') || []) {
  for (const item of hit.with) {
    for (const name of SECRET_NAMES) {
      if (referencesSecret(item.value, name)) referenced[name] = true;
    }
  }
}

console.log(
  'import-with-references IOS_CERT_P12_BASE64=' +
    (referenced.IOS_CERT_P12_BASE64 ? 'yes' : 'no') +
    ' IOS_CERT_PASSWORD=' +
    (referenced.IOS_CERT_PASSWORD ? 'yes' : 'no'),
);

const order = [];
for (const step of job) {
  if (!step.uses) continue;
  for (const action of TARGETS) {
    if (step.uses.startsWith(action + '@')) order.push(action);
  }
}
console.log('build-ipa-third-party-order ' + (order.join(' then ') || 'none'));

if (unpinned) {
  console.log('result: build-ipa third-party uses are not 40-character commit SHAs');
  process.exit(1);
}

console.log('result: both build-ipa third-party uses are 40-character commit SHAs');
process.exit(0);
