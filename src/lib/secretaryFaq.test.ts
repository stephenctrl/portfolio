import assert from 'node:assert/strict';
import test from 'node:test';
import { CERTIFICATIONS } from '../data/certifications';
import { PROFILE } from '../data/profile';
import type { ProjectRepo } from '../types/portfolio';
import { buildLocalSecretaryReply } from './secretaryFaq';

const SAMPLE_PROJECTS: ProjectRepo[] = [
  {
    name: 'roadmap',
    description: 'Interactive node-graph roadmap tracker.',
    url: 'https://github.com/stephenctrl/roadmap',
    homepage: 'https://roadmap-one-xi.vercel.app',
    created_at: '2026-12-05T06:42:44Z',
    updated_at: '2026-12-20T13:29:36Z',
    language: 'TypeScript',
  },
  {
    name: 'hireme',
    description: 'AI-assisted resume and CV builder.',
    url: 'https://github.com/stephenctrl/hireme',
    homepage: null,
    created_at: '2026-10-31T13:52:39Z',
    updated_at: '2026-12-27T12:23:07Z',
    language: 'TypeScript',
  },
];

test('buildLocalSecretaryReply answers bio, skills, projects, contact, and certifications honestly', () => {
  const who = buildLocalSecretaryReply('Who is Stephen?', PROFILE, SAMPLE_PROJECTS, CERTIFICATIONS);
  assert.match(who, /Marc Stephen Pangan/);
  assert.match(who, /University of Santo Tomas/);

  const stack = buildLocalSecretaryReply('Tech stack', PROFILE, SAMPLE_PROJECTS, CERTIFICATIONS);
  assert.match(stack, /Python/);
  assert.match(stack, /TypeScript/);

  const projects = buildLocalSecretaryReply('Best projects', PROFILE, SAMPLE_PROJECTS, CERTIFICATIONS);
  assert.match(projects, /roadmap \(Live\)/);
  assert.match(projects, /hireme/);

  const contact = buildLocalSecretaryReply('How to contact him?', PROFILE, SAMPLE_PROJECTS, CERTIFICATIONS);
  assert.match(contact, /mstephenpangan@gmail\.com/);
  assert.match(contact, /linkedin\.com/);

  const certs = buildLocalSecretaryReply('Any certifications?', PROFILE, SAMPLE_PROJECTS, CERTIFICATIONS);
  assert.match(certs, /Planned/);
  assert.doesNotMatch(certs, /Earned/);
});

test('buildLocalSecretaryReply offers helpful honest fallback for unknown queries', () => {
  const reply = buildLocalSecretaryReply('What is the weather on Mars?', PROFILE, SAMPLE_PROJECTS, CERTIFICATIONS);
  assert.match(reply, /offline/i);
  assert.match(reply, /Best projects/);
});
