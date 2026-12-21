import { defaults } from './websitePages';
/** Public contact details from the Super Admin's site settings (server only), cached for a minute. */
import { unstable_cache } from 'next/cache';
import type { SiteSettings } from '@/admin/types';
import { hasDatabase } from '@/cms/client';
import { readDoc } from '@/cms/store';
import { publicContact, type PublicContact } from '@/config/contact';

const load = unstable_cache(async () => publicContact(await readDoc<SiteSettings>('settings')), ['tnn-public-contact'], { revalidate: 60 });

export async function getPublicContact(): Promise<PublicContact> {
  if (!hasDatabase()) return publicContact(null);
  try {
    return await load();
  } catch {
    return publicContact(null);
  }
}

export async function websitePages() {
  if (!hasDatabase()) return defaults;
  return (await readDoc<SiteSettings>('settings'))?.pages ?? defaults;
}
