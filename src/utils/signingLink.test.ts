import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { signingUrl } from './signingLink';

const published = 'https://example-signing.lovable.app';
const token = 'abcd'.repeat(24);
const id = '12345678-aaaa-bbbb-cccc-123456789012';

describe('Public signing links', () => {
  test('works on a published Lovable site without a custom domain', () => {
    assert.equal(signingUrl(token, published, ''), `${published}/sign/${token}`);
  });

  test('uses an explicit public origin from preview and encodes the path segment', () => {
    assert.equal(signingUrl('a/b?c#d', `https://id-preview--${id}.lovable.app`, published + '/'),
      published + '/sign/a%2Fb%3Fc%23d');
  });

  test('does not share editor, preview, malformed or local URLs', () => {
    for (const bad of [
      'http://localhost:8080', 'https://127.0.0.1', 'https://localhost',
      'https://lovable.dev/projects/' + id, 'https://preview--test.lovable.app',
      `https://id-preview--${id}.lovable.app`, `https://id-preview-1234--${id}.lovable.app`,
      `https://${id}.lovableproject.com`, `https://live--${id}.lovable.app`,
      'invalid', 'https://name:secret@example.org', published + '/login',
    ]) {
      assert.throws(() => signingUrl(token, bad, ''), /VITE_PUBLIC_SITE_URL/);
      assert.throws(() => signingUrl(token, published, bad), /VITE_PUBLIC_SITE_URL/);
    }
  });
});
