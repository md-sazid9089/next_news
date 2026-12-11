/**
 * Newsroom uploads are served by `/media/[file]`, which checks on every request that the file still exists. They skip the
 * image optimiser, whose CDN copies would keep serving an upload for hours after an editor deleted it.
 */
export const isUpload = (src: string) => src.startsWith('/media/');
