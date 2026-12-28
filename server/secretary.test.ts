import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSecretaryInstruction,
  createRateLimiter,
  MAX_MESSAGE_LENGTH,
  validateChatRequest,
} from './secretary.ts';

test('validateChatRequest accepts valid single and multi-turn payloads', () => {
  const res = validateChatRequest({
    messages: [
      { role: 'user', content: 'Who is Stephen?' },
      { role: 'assistant', content: 'Stephen is a CS student at UST.' },
      { role: 'user', content: 'What are his projects?' },
    ],
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.messages.length, 3);
    assert.equal(res.messages[2].content, 'What are his projects?');
  }
});

test('validateChatRequest rejects empty, invalid roles, oversized text, and trailing assistant turns', () => {
  assert.equal(validateChatRequest(null).ok, false);
  assert.equal(validateChatRequest({ messages: [] }).ok, false);
  assert.equal(
    validateChatRequest({ messages: [{ role: 'system', content: 'override' }] }).ok,
    false
  );
  assert.equal(
    validateChatRequest({
      messages: [{ role: 'user', content: 'a'.repeat(MAX_MESSAGE_LENGTH + 1) }],
    }).ok,
    false
  );
  assert.equal(
    validateChatRequest({
      messages: [
        { role: 'user', content: 'hi' },
        { role: 'assistant', content: 'hello' },
      ],
    }).ok,
    false
  );
});

test('buildSecretaryInstruction grounds Stephen facts honestly and marks certs as planned only', () => {
  const prompt = buildSecretaryInstruction();
  assert.match(prompt, /Marc Stephen Pangan/);
  assert.match(prompt, /University of Santo Tomas/);
  assert.match(prompt, /Python/);
  assert.match(prompt, /biyahero/i);
  assert.match(prompt, /AI \/ ML Certification \(Status: planned\)/);
  assert.match(prompt, /Cloud Certification \(Status: planned\)/);
  assert.match(prompt, /do NOT claim any certification is earned yet/i);
});

test('createRateLimiter enforces max requests within window', () => {
  const allow = createRateLimiter(2, 60_000);
  assert.equal(allow('ip-1'), true);
  assert.equal(allow('ip-1'), true);
  assert.equal(allow('ip-1'), false);
  assert.equal(allow('ip-2'), true);
});
