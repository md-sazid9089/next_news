import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isImageMime, sniffImage } from '../../src/lib/imageSignature.ts';

const bytes = (...parts: (number[] | string)[]) => new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe('image signatures', () => {
  it('recognises each accepted raster format by its leading bytes', () => {
    assert.equal(sniffImage(bytes([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
    assert.equal(sniffImage(bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
    assert.equal(sniffImage(bytes('GIF89a')), 'image/gif');
    assert.equal(sniffImage(bytes('GIF87a')), 'image/gif');
    assert.equal(sniffImage(bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8X')), 'image/webp');
    assert.equal(sniffImage(bytes([0, 0, 0, 0x20], 'ftypavif')), 'image/avif');
    assert.equal(sniffImage(bytes([0, 0, 0, 0x20], 'ftypavis')), 'image/avif');
  });

  it('rejects SVG, HTML, executables and renamed files', () => {
    assert.equal(sniffImage(bytes('<svg xmlns="http://www.w3.org/2000/svg">')), null);
    assert.equal(sniffImage(bytes('<?xml version="1.0"?><svg>')), null);
    assert.equal(sniffImage(bytes('<html><script>')), null);
    assert.equal(sniffImage(bytes('MZ', [0x90, 0])), null);
    assert.equal(sniffImage(bytes([0x7f], 'ELF')), null);
    assert.equal(sniffImage(bytes([0, 0, 0, 0x20], 'ftypheic')), null);
    assert.equal(sniffImage(new Uint8Array()), null);
  });

  it('only allows raster MIME types', () => {
    for (const ok of ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif']) assert.ok(isImageMime(ok));
    for (const bad of ['image/svg+xml', 'text/html', 'application/octet-stream', 'image/heic', '', undefined, 3]) assert.ok(!isImageMime(bad));
  });
});
