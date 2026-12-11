import * as migration_20261210_180601_initial from './20261210_180601_initial';

export const migrations = [
  {
    up: migration_20261210_180601_initial.up,
    down: migration_20261210_180601_initial.down,
    name: '20261210_180601_initial'
  },
];
