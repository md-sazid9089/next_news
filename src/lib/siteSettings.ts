import { defaults } from './websitePages';
/** Public contact details from the Super Admin's site settings (server only). Saving the settings expires every page. */
import type { SiteSettings } from '@/admin/types';
import { hasDatabase } from '@/cms/client';
import { sharedDoc } from '@/cms/store';
import { publicContact, type PublicContact } from '@/config/contact';

export async function getPublicContact(): Promise<PublicContact> {
  if (!hasDatabase()) return publicContact(null);
  try {
    return publicContact(await sharedDoc<SiteSettings>('settings'));
  } catch {
    return publicContact(null);
  }
}

export async function websitePages() {
  if (!hasDatabase()) return defaults;
  return (await sharedDoc<SiteSettings>('settings'))?.pages ?? defaults;
}
