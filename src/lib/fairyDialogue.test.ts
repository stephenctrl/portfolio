import assert from 'node:assert/strict';
import test from 'node:test';
import { buildContextualFairyGreeting } from './fairyDialogue';

test('buildContextualFairyGreeting returns null when nothing is hovered', () => {
  assert.equal(buildContextualFairyGreeting(null), null);
  assert.equal(buildContextualFairyGreeting(undefined), null);
});

test('buildContextualFairyGreeting returns crisp fairy messages for every interactive tabletop prop', () => {
  assert.match(buildContextualFairyGreeting({ kind: 'sheet' }) ?? '', /character sheet|profile/i);
  assert.match(buildContextualFairyGreeting({ kind: 'chest' }) ?? '', /chest|certification/i);
  assert.match(buildContextualFairyGreeting({ kind: 'book' }) ?? '', /CV Book|PDF/i);
  assert.match(buildContextualFairyGreeting({ kind: 'dice' }) ?? '', /dice|roll/i);
});

test('buildContextualFairyGreeting highlights live site availability for project miniatures', () => {
  const liveMsg = buildContextualFairyGreeting({
    kind: 'piece',
    repo: { name: 'roadmap', homepage: 'https://roadmap.vercel.app' },
  });
  const sourceMsg = buildContextualFairyGreeting({
    kind: 'piece',
    repo: { name: 'picasso', homepage: null },
  });
  const emptyMsg = buildContextualFairyGreeting({ kind: 'piece' });

  assert.ok(liveMsg?.includes('roadmap') && /live site/i.test(liveMsg));
  assert.ok(sourceMsg?.includes('picasso') && /quest card/i.test(sourceMsg));
  assert.ok(emptyMsg && /quest card/i.test(emptyMsg));
});
