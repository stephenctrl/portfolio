import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGithubOgUrl,
  buildRepoRawPreviewUrl,
  detectImageExtension,
  extractOgImageFromHtml,
  getPreviewSourceLabel,
  resolveLocalPreviewPath,
  sanitizeRepoSlug,
  shouldDisplayPreviewImage,
} from './repoPreviews';

test('sanitizeRepoSlug normalizes repo names safely', () => {
  assert.equal(sanitizeRepoSlug('solo-leveling'), 'solo-leveling');
  assert.equal(sanitizeRepoSlug('My Repo / Demo!'), 'my-repo-demo');
  assert.equal(sanitizeRepoSlug('   '), 'repo');
});

test('buildRepoRawPreviewUrl encodes segments properly', () => {
  assert.equal(
    buildRepoRawPreviewUrl('stephenctrl', 'solo-leveling', 'main', 'docs/preview.png'),
    'https://raw.githubusercontent.com/stephenctrl/solo-leveling/main/docs/preview.png'
  );
  assert.equal(
    buildRepoRawPreviewUrl('stephenctrl', 'my repo', 'feat/ui', 'preview.png'),
    'https://raw.githubusercontent.com/stephenctrl/my%20repo/feat%2Fui/preview.png'
  );
});

test('buildGithubOgUrl points to GitHub opengraph asset', () => {
  assert.equal(
    buildGithubOgUrl('stephenctrl', 'hireme'),
    'https://opengraph.githubassets.com/1/stephenctrl/hireme'
  );
});

test('extractOgImageFromHtml resolves absolute and relative og:image and twitter:image tags', () => {
  const htmlAbs = '<meta property="og:image" content="https://example.com/shot.png" />';
  assert.equal(extractOgImageFromHtml(htmlAbs, 'https://example.com'), 'https://example.com/shot.png');

  const htmlRel = '<meta content="/images/card.webp" name="twitter:image">';
  assert.equal(
    extractOgImageFromHtml(htmlRel, 'https://app.example.com/home'),
    'https://app.example.com/images/card.webp'
  );

  const htmlUnsafe = '<meta property="og:image" content="javascript:alert(1)" />';
  assert.equal(extractOgImageFromHtml(htmlUnsafe, 'https://example.com'), null);

  assert.equal(extractOgImageFromHtml('<html><head></head></html>', 'https://example.com'), null);
});

test('resolveLocalPreviewPath permits only safe /previews/ local paths', () => {
  assert.equal(resolveLocalPreviewPath({ preview_image: '/previews/roadmap.webp' }), '/previews/roadmap.webp');
  assert.equal(resolveLocalPreviewPath({ preview_image: '/previews/../secret.png' }), null);
  assert.equal(resolveLocalPreviewPath({ preview_image: 'https://evil.com/x.png' }), null);
  assert.equal(resolveLocalPreviewPath({ preview_image: null }), null);
});

test('shouldDisplayPreviewImage shows only real repo/site/live captures and falls back on github_og', () => {
  assert.equal(
    shouldDisplayPreviewImage({ preview_image: '/previews/roadmap.webp', preview_source: 'live_capture' }),
    true
  );
  assert.equal(
    shouldDisplayPreviewImage({ preview_image: '/previews/app.webp', preview_source: 'repo_file' }),
    true
  );
  assert.equal(
    shouldDisplayPreviewImage({ preview_image: '/previews/app.webp', preview_source: 'homepage_og' }),
    true
  );
  assert.equal(
    shouldDisplayPreviewImage({ preview_image: '/previews/hireme.webp', preview_source: 'github_og' }),
    false
  );
  assert.equal(
    shouldDisplayPreviewImage({ preview_image: null, preview_source: 'live_capture' }),
    false
  );
});

test('detectImageExtension maps content types and URLs reliably', () => {
  assert.equal(detectImageExtension('image/webp', 'https://x/y.png'), '.webp');
  assert.equal(detectImageExtension('image/jpeg', 'https://x/y'), '.jpg');
  assert.equal(detectImageExtension('application/octet-stream', 'https://x/y.webp?v=1'), '.webp');
  assert.equal(detectImageExtension(null, 'https://x/y'), '.png');
});

test('getPreviewSourceLabel returns crisp human labels', () => {
  assert.equal(getPreviewSourceLabel('repo_file'), 'REPO PREVIEW');
  assert.equal(getPreviewSourceLabel('live_capture'), 'LIVE CAPTURE');
  assert.equal(getPreviewSourceLabel('github_og'), 'PREVIEW SOON');
  assert.equal(getPreviewSourceLabel('none'), 'PREVIEW SOON');
});
