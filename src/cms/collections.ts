import type { CollectionConfig } from 'payload';

// No Payload HTTP or admin routes are mounted. All access goes through the
// session-checked newsroom API, which uses the Local API on the server.
const deny = () => false;
const privateAccess = { create: deny, read: deny, update: deny, delete: deny };

/** One newsroom record (article, category, campaign, …) stored as a JSON document. */
export const Records: CollectionConfig = {
  slug: 'records',
  access: privateAccess,
  fields: [
    { name: 'key', type: 'text', required: true, unique: true, index: true },
    { name: 'kind', type: 'text', required: true, index: true },
    { name: 'position', type: 'number', required: true, defaultValue: 0 },
    { name: 'data', type: 'json', required: true },
  ],
};

/** Uploaded media bytes. Kept small (see MAX_UPLOAD_BYTES) and served with long-lived caching. */
export const MediaFiles: CollectionConfig = {
  slug: 'media-files',
  access: privateAccess,
  fields: [
    { name: 'key', type: 'text', required: true, unique: true, index: true },
    { name: 'mime', type: 'text', required: true },
    // Base64 of up to 4 MB (MAX_UPLOAD_BYTES). Payload's default limit of 40,000 characters refused any upload above about 30 KB.
    { name: 'content', type: 'textarea', required: true, maxLength: 6_000_000 },
  ],
};
