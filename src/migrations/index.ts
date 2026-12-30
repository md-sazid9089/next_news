import * as epaperAdvertising from './20261231_000000_epaper_advertising';
import * as contact from './20261221_020000_contact';
import * as videoAds from './20261221_010000_video_ads';
import * as migration_20261210_180601_initial from './20261210_180601_initial';
import * as migration_20261212_000000_staff_auth from './20261212_000000_staff_auth';
import * as migration_20261221_000000_analytics from './20261221_000000_analytics';

export const migrations = [
  {
    up: migration_20261210_180601_initial.up,
    down: migration_20261210_180601_initial.down,
    name: '20261210_180601_initial'
  },
  {
    up: migration_20261212_000000_staff_auth.up,
    down: migration_20261212_000000_staff_auth.down,
    name: '20261212_000000_staff_auth'
  },
  {
    up: migration_20261221_000000_analytics.up,
    down: migration_20261221_000000_analytics.down,
    name: '20261221_000000_analytics',
  },
  { up: videoAds.up, down: videoAds.down, name: '20261221_010000_video_ads' },
  { up: contact.up, down: contact.down, name: '20261221_020000_contact' },
  { up: epaperAdvertising.up, down: epaperAdvertising.down, name: '20261231_000000_epaper_advertising' },
];
