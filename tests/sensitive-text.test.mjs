import test from 'node:test';
import assert from 'node:assert/strict';

import { redactSensitiveText } from '../lib/sensitive-text.mjs';

test('redactSensitiveText scrubs additional token formats without treating normal pass or pwd text as secrets', () => {
  const long = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const tokens = [
    ['sk_live_', long],
    ['rk_live_', long],
    ['glpat-', 'abcdefghij-klmnopqrs'],
    ['glpat-', 'abcdefghij-klmnopqrs.01.17xabc123'],
    ['hf_', long],
    ['npm_', long],
    ['pypi-', `AgEIcHlwaS5vcmc${long}`],
    ['SG.', `abcdefghijklmnopqrstuv.${long}`],
    ['gsk_', long]
  ];
  for (const [prefix, suffix] of tokens) {
    const token = `${prefix}${suffix}`;
    const redacted = redactSensitiveText(`value ${token} end`);
    assert.equal(redacted, 'value [REDACTED_SECRET] end', prefix);
  }

  const normalText = [
    'Make sure all checks pass: lint, tests',
    'pwd: /repo/app',
    'pass: true',
    'mysql -u root -p appdb',
    'throw new Error(ERROR_MSG.authenticationFailed)',
    'MSG.somethingWentWrongHere.toString',
    'pip install pypi-attestation-models',
    'uses: pypi-publish-to-test-index',
    'task_live_dashboardrefreshinterval',
    'npm_config_user_agent'
  ].join('\n');
  assert.equal(redactSensitiveText(normalText), normalText);
});

test('redactSensitiveText handles quoted cookies with spaces, escaped Basic auth, and single-quoted Digest params', () => {
  assert.equal(
    redactSensitiveText('Cookie: pref="foo bar"; sid=SECRET123'),
    'Cookie: pref=[REDACTED]; sid=[REDACTED]'
  );
  assert.equal(
    redactSensitiveText('{"headers":"{\\"Authorization\\":\\"Basic dXNlcjpwYXNz\\"}"}'),
    '{"headers":"{\\"Authorization\\":\\"Basic [REDACTED]\\"}"}'
  );
  assert.equal(
    redactSensitiveText("Authorization: Digest username='alice', response='SECRET123'"),
    'Authorization: Digest username=[REDACTED], response=[REDACTED]'
  );
});
