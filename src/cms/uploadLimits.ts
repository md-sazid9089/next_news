import { bucket, hit } from '@/staff/rateLimit';

/** At most 60 upload tickets per staff member per hour: plenty for a newsroom, and a cap on free-tier abuse. */
export async function takeUploadSlot(userId: string): Promise<boolean> {
  try {
    return (await hit(bucket('media-upload', userId), { max: 60, windowSeconds: 60 * 60 })).allowed;
  } catch {
    return false; // No counter store: refuse rather than allow unlimited uploads.
  }
}
