/**
 * Central, deny-by-default authorisation. Every server entry point (content API methods, console pages, staff and key
 * administration) asks `can(role, permission)`; anything not listed here is refused. No local imports, so it is unit-testable.
 */

export const ROLES = ['SUPER_ADMIN', 'EDITOR', 'JOURNALIST'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = { SUPER_ADMIN: 'Super Admin', EDITOR: 'Editor', JOURNALIST: 'Journalist' };

export type Permission =
  | 'content.read'
  | 'article.write-own'
  | 'article.write-any'
  | 'article.publish'
  | 'article.delete'
  | 'article.assign'
  | 'queue.view'
  | 'homepage.manage'
  | 'taxonomy.manage'
  | 'author.create'
  | 'media.upload'
  | 'media.manage'
  | 'analytics.view'
  | 'activity.view'
  | 'ads.manage'
  | 'epaper.manage'
  | 'settings.manage'
  | 'staff.manage'
  | 'keys.manage'
  | 'audit.view'
  | 'account.self';

const JOURNALIST: Permission[] = ['content.read', 'article.write-own', 'media.upload', 'account.self'];
const EDITOR: Permission[] = [
  ...JOURNALIST,
  'article.write-any', 'article.publish', 'article.delete', 'article.assign', 'queue.view', 'homepage.manage', 'taxonomy.manage',
  'media.manage', 'analytics.view', 'activity.view',
];
const SUPER_ADMIN: Permission[] = [...EDITOR, 'author.create', 'ads.manage', 'epaper.manage', 'settings.manage', 'staff.manage', 'keys.manage', 'audit.view'];

export const ALL_PERMISSIONS: readonly Permission[] = [...new Set(SUPER_ADMIN)];

const GRANTS: Record<Role, ReadonlySet<Permission>> = {
  SUPER_ADMIN: new Set(SUPER_ADMIN),
  EDITOR: new Set(EDITOR),
  JOURNALIST: new Set(JOURNALIST),
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return Boolean(role && GRANTS[role]?.has(permission));
}

/** MFA is mandatory for these roles regardless of the per-account or newsroom-wide setting. */
export function roleRequiresMfa(role: Role): boolean {
  return role === 'SUPER_ADMIN' || role === 'EDITOR';
}

/** Content API: the permission each newsroom method needs. Methods missing from this map are denied. */
export const METHOD_PERMISSIONS: Record<string, Permission> = {
  getDashboard: 'content.read',
  listArticles: 'content.read',
  getArticle: 'content.read',
  listAuthors: 'content.read',
  createAuthor: 'author.create',
  setAuthorOtherName: 'author.create',
  listCategories: 'content.read',
  listTags: 'content.read',
  listMedia: 'content.read',
  getSettings: 'content.read',
  listRevisions: 'content.read',
  listNotifications: 'content.read',
  setBreaking: 'article.publish',
  saveArticle: 'article.write-own',
  setVersionStatus: 'article.write-own',
  uploadMedia: 'media.upload',
  deleteArticle: 'article.delete',
  listQueue: 'queue.view',
  getHomepage: 'homepage.manage',
  saveHomepage: 'homepage.manage',
  saveCategory: 'taxonomy.manage',
  deleteCategory: 'taxonomy.manage',
  saveTag: 'taxonomy.manage',
  deleteTag: 'taxonomy.manage',
  updateMedia: 'media.manage',
  deleteMedia: 'media.manage',
  getAnalytics: 'analytics.view',
  listActivity: 'activity.view',
  listPlacements: 'ads.manage',
  listCampaigns: 'ads.manage',
  saveCampaign: 'ads.manage',
  deleteCampaign: 'ads.manage',
  saveSettings: 'settings.manage',
  listArchive: 'content.read',
  listAdEnquiries: 'ads.manage',
  updateAdEnquiry: 'ads.manage',
  listEditions: 'epaper.manage',
  getEdition: 'epaper.manage',
  createEdition: 'epaper.manage',
  setEditionPage: 'epaper.manage',
  autofillEdition: 'epaper.manage',
  editionCandidates: 'epaper.manage',
  reviewEditionPage: 'epaper.manage',
  publishEdition: 'epaper.manage',
  withdrawEdition: 'epaper.manage',
  deleteEdition: 'epaper.manage',
};

export function methodAllowed(role: Role, method: string): boolean {
  const permission = Object.hasOwn(METHOD_PERMISSIONS, method) ? METHOD_PERMISSIONS[method] : undefined;
  return permission !== undefined && can(role, permission);
}

/** Console pages (path relative to the private base) and the permission each needs. Unlisted pages are denied. */
export const PAGE_PERMISSIONS: Record<string, Permission> = {
  '/dashboard': 'content.read',
  '/articles': 'content.read',
  '/articles/new': 'article.write-own',
  '/articles/[id]': 'content.read',
  '/articles/[id]/preview': 'content.read',
  '/languages': 'content.read',
  '/media': 'content.read',
  '/queue': 'queue.view',
  '/homepage': 'homepage.manage',
  '/taxonomy': 'taxonomy.manage',
  '/analytics': 'analytics.view',
  '/advertisements': 'ads.manage',
  '/archive': 'content.read',
  '/epaper': 'epaper.manage',
  '/website-pages': 'settings.manage',
  '/settings': 'settings.manage',
  '/security': 'audit.view',
  '/staff': 'staff.manage',
  '/access-keys': 'keys.manage',
  '/account': 'account.self',
};

export function pageAllowed(role: Role, page: string): boolean {
  const permission = Object.hasOwn(PAGE_PERMISSIONS, page) ? PAGE_PERMISSIONS[page] : undefined;
  return permission !== undefined && can(role, permission);
}

/** Article statuses a journalist may set (save as draft, submit for review); publishing and scheduling belong to editors. */
export const JOURNALIST_STATUSES = ['draft', 'ready'] as const;

/** Statuses in which a journalist may still edit their story: their drafts, stories in review, and stories sent back. */
export const JOURNALIST_EDITABLE = ['draft', 'ready', 'changes_requested'] as const;

export interface OwnedArticle {
  ownerId?: string;
  assignees?: string[];
  versions: Record<string, { status: string } | undefined>;
}

export function ownsArticle(userId: string, article: OwnedArticle): boolean {
  return article.ownerId === userId || Boolean(article.assignees?.includes(userId));
}

/** A journalist may only touch their own or assigned stories while no language version is scheduled, published or archived. */
export function journalistMayEdit(userId: string, article: OwnedArticle): boolean {
  return (
    ownsArticle(userId, article) &&
    Object.values(article.versions).every((v) => !v || (JOURNALIST_EDITABLE as readonly string[]).includes(v.status))
  );
}
