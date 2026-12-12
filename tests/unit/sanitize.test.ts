import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sanitizeHtml } from '../../src/cms/sanitize.ts';

describe('body sanitiser', () => {
  it('keeps basic formatting and safe links, drops scripts and handlers', () => {
    assert.equal(sanitizeHtml('<p onclick="x()">Hi <b>there</b><script>alert(1)</script></p>'), '<p>Hi <b>there</b></p>');
    assert.equal(sanitizeHtml('<a href="javascript:alert(1)">x</a>'), '<a>x</a>');
    assert.equal(sanitizeHtml('<a href="https://example.com" target="_blank">x</a>'), '<a href="https://example.com" rel="noopener noreferrer">x</a>');
  });

  it('keeps Media Library images with alt text and nothing else', () => {
    assert.equal(
      sanitizeHtml('<figure><img src="/img/cl-abc/w1200" alt="A &quot;quote&quot;" onerror="x()"><figcaption>Cap</figcaption></figure>'),
      '<figure><img src="/img/cl-abc/w1200" alt="A &quot;quote&quot;"><figcaption>Cap</figcaption></figure>',
    );
    assert.equal(sanitizeHtml('<img src="/media/photo-1.jpg" alt="">'), '<img src="/media/photo-1.jpg" alt="">');
    for (const bad of ['https://evil.example/x.png', '//evil.example/x.png', 'data:image/png;base64,AAAA', '/img/cl-abc/w1200?x=1', '/img/../x/w1200']) {
      assert.equal(sanitizeHtml(`<img src="${bad}" alt="x">`), '', bad);
    }
  });

  it('keeps simple tables without attributes', () => {
    assert.equal(
      sanitizeHtml('<table border="1" style="x"><thead><tr><th colspan="2">A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>'),
      '<table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>',
    );
  });

  it('keeps only approved embeds and never raw iframes', () => {
    assert.equal(
      sanitizeHtml('<figure data-embed="youtube" data-id="dQw4w9WgXcQ" onclick="x"><p>YouTube</p></figure>'),
      '<figure data-embed="youtube" data-id="dQw4w9WgXcQ"><p>YouTube</p></figure>',
    );
    assert.equal(sanitizeHtml('<figure data-embed="youtube" data-id="bad id&quot;x"></figure>'), '<figure></figure>');
    assert.equal(
      sanitizeHtml('<figure data-embed="facebook" data-url="https://www.facebook.com/nextnews/posts/123"></figure>'),
      '<figure data-embed="facebook" data-url="https://www.facebook.com/nextnews/posts/123"></figure>',
    );
    assert.equal(sanitizeHtml('<figure data-embed="facebook" data-url="https://evil.example/facebook.com/x"></figure>'), '<figure></figure>');
    assert.equal(sanitizeHtml('<iframe src="https://www.youtube.com/embed/x"></iframe><p>ok</p>'), '<p>ok</p>');
  });
});
