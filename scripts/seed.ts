/** Imports the bundled demo content into an empty database. Safe to run repeatedly. */
import { createSeed } from '../src/admin/data/seed';
import { seedDatabase } from '../src/cms/store';

const seeded = await seedDatabase(createSeed());
console.log(seeded ? 'Database seeded with demo content.' : 'Database already has content; nothing to seed.');
