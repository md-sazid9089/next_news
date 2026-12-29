/**
 * Loaded into a test server with NODE_OPTIONS=--import. Whatever the server asks res.cloudinary.com for is answered here
 * and counted in the file CLOUDINARY_LOG, so no test reaches the real account.
 */
import { appendFileSync } from 'node:fs';

const real = globalThis.fetch;
const picture = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(97_000, 7), Buffer.from([0xff, 0xd9])]);
globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith('https://res.cloudinary.com/')) return real(input, init);
  appendFileSync(process.env.CLOUDINARY_LOG, `${url}\n`);
  return new Response(picture, { headers: { 'content-type': 'image/jpeg' } });
};
