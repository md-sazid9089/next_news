import {
  Archive,
  BarChart3,
  FilePenLine,
  Images,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  ListChecks,
  Megaphone,
  Newspaper,
  BookOpen,
  Settings,
  KeyRound,
  ShieldCheck,
  Tags,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { PAGE_PERMISSIONS, type Permission } from '@/staff/rbac';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** Staff accounts only (the legacy shared-key session has no personal account). */
  staffOnly?: boolean;
}

export function navPermission(item: NavItem): Permission {
  return PAGE_PERMISSIONS[item.path]!;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: 'Overview', items: [{ path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    label: 'Content',
    items: [
      { path: '/articles', label: 'News & Articles', icon: Newspaper },
      { path: '/articles/new', label: 'Article Editor', icon: FilePenLine },
      { path: '/queue', label: 'Publishing Queue', icon: ListChecks },
      { path: '/archive', label: 'Archive', icon: Archive },
      { path: '/languages', label: 'Language Manager', icon: Languages },
    ],
  },
  {
    label: 'Site',
    items: [
      { path: '/homepage', label: 'Homepage Manager', icon: LayoutTemplate },
      { path: '/epaper', label: 'E-paper', icon: BookOpen },
      { path: '/media', label: 'Media Library', icon: Images },
      { path: '/taxonomy', label: 'Categories & Tags', icon: Tags },
      { path: '/advertisements', label: 'Advertisements', icon: Megaphone },
    ],
  },
  { label: 'Insights', items: [{ path: '/analytics', label: 'Analytics', icon: BarChart3 }] },
  {
    label: 'System',
    items: [
      { path: '/website-pages', label: 'Website Pages', icon: Newspaper },
      { path: '/settings', label: 'SEO & Settings', icon: Settings },
      { path: '/security', label: 'Security & Audit', icon: ShieldCheck },
      { path: '/staff', label: 'Staff', icon: Users, staffOnly: true },
      { path: '/access-keys', label: 'Access Keys', icon: KeyRound, staffOnly: true },
      { path: '/account', label: 'My Account', icon: UserCog, staffOnly: true },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

/** Longest-prefix match so /articles/new highlights the editor, /articles/x the list. */
export function activeNav(relative: string): NavItem | undefined {
  if (/^\/articles\/(?!new)[^/]+/.test(relative)) return NAV_ITEMS.find((i) => i.path === '/articles/new');
  return [...NAV_ITEMS].sort((a, b) => b.path.length - a.path.length).find((i) => relative === i.path || relative.startsWith(`${i.path}/`));
}
