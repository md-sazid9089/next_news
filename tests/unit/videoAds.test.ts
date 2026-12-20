import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Campaign } from '../../src/admin/types';
import { selectVideo, validDestination, youtubeId } from '../../src/lib/videoAds.ts';

const id = 'M7lc1UVf-VE';
test('extracts a single video ID, never a player origin or parameters supplied by an advertiser', () => {
  for (const url of ['www.youtube.com/watch?v=', 'youtu.be/', 'm.youtube.com/shorts/', 'youtube.com/embed/', 'youtube.com/live/']) {
    assert.equal(youtubeId('https://' + url + id), id);
  }
  assert.equal(youtubeId('https://youtu.be/' + id + '?si=ignored'), id);
  for (const url of ['http://youtu.be/', 'https://youtube.com.evil.test/embed/', 'https://user@youtube.com/embed/',
    'https://youtu.be:8000/', 'https://www.youtube.com/playlist?list=', 'javascript:', 'https://youtu.be/longer']) {
    assert.equal(youtubeId(url + id), null);
  }
  assert.equal(validDestination('javascript:alert(1)'), false);
  assert.equal(validDestination('https://fake.example@other.example'), false);
});

test('each video slot selects the latest valid active campaign with an exclusive end', () => {
  const placementId = 'spotlight-video';
  const base: Campaign = {
    id: 'a', name: 'Test', advertiser: 'Brand', placementId, creativeSrc: '', youtubeUrl: 'https://youtu.be/' + id,
    href: 'https://example.org', startsAt: new Date(100).toISOString(), endsAt: new Date(300).toISOString(),
    paused: false, sponsored: false, impressions: 0, clicks: 0,
  };
  const next = { ...base, id: 'b', startsAt: new Date(200).toISOString() };
  assert.equal(selectVideo([base, next], placementId, 100)?.id, 'a');
  assert.equal(selectVideo([base, next], placementId, 200)?.id, 'b');
  assert.equal(selectVideo([base], placementId, 300), undefined);
  assert.equal(selectVideo([{ ...base, paused: true }, { ...base, youtubeUrl: '' }, { ...base, placementId: 'spotlight-side' }], placementId, 200), undefined);
  assert.equal(selectVideo([base], 'after-spotlight-video', 200), undefined);
});
