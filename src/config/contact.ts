import type { SiteSettings } from '@/admin/types';
import { brand } from './brand';

/** Public profiles and contact address, as shown to readers. An empty string means the Super Admin removed it. */
export interface PublicContact {
  facebook: string;
  x: string;
  email: string;
}

const profile = (hosts: RegExp) => (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && hosts.test(u.hostname) && u.pathname.length > 1 && v.length <= 300 && !/[\s"'<>]/.test(v);
  } catch {
    return false;
  }
};
export const isFacebookUrl = profile(/^(www\.|m\.)?facebook\.com$/i);
export const isXUrl = profile(/^(www\.)?(x|twitter)\.com$/i);
export const isEmail = (v: string) => v.length <= 254 && /^[^\s@<>"]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(v);

/** Missing or invalid stored values (such as the old bare facebook.com placeholder) fall back to the brand defaults. */
const pick = (value: string | undefined, valid: (v: string) => boolean, fallback: string) =>
  value === '' ? '' : value !== undefined && valid(value) ? value : fallback;

export function publicContact(s: Partial<SiteSettings> | null | undefined): PublicContact {
  return {
    facebook: pick(s?.facebookUrl, isFacebookUrl, brand.social.facebook),
    x: pick(s?.xUrl, isXUrl, brand.social.x),
    email: pick(s?.contactEmail, isEmail, brand.contactEmail),
  };
}

export function withContactDefaults(s: SiteSettings): SiteSettings {
  const c = publicContact(s);
  return { ...s, facebookUrl: c.facebook, xUrl: c.x, contactEmail: c.email };
}
