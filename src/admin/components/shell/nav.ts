import {
  BarChart3,
  FilePenLine,
  Images,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  ListChecks,
  Megaphone,
  Newspaper,
  Settings,
  ShieldCheck,
  Tags,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: 'Overview', items: [{ path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    label: 'Content',
    items: [
      { path: '/articles', label: 'News & Articles', icon: Newspaper },
      { path: '/articles/new', label: 'Article Editor', icon: FilePenLine },
      { path: '/queue', label: 'Publishing Queue', icon: ListChecks },
      { path: '/languages', label: 'Language Manager', icon: Languages },
    ],
  },
  {
    label: 'Site',
    items: [
      { path: '/homepage', label: 'Homepage Manager', icon: LayoutTemplate },
      { path: '/media', label: 'Media Library', icon: Images },
      { path: '/taxonomy', label: 'Categories & Tags', icon: Tags },
      { path: '/advertisements', label: 'Advertisements', icon: Megaphone },
    ],
  },
  { label: 'Insights', items: [{ path: '/analytics', label: 'Analytics', icon: BarChart3 }] },
  {
    label: 'System',
    items: [
      { path: '/settings', label: 'SEO & Settings', icon: Settings },
      { path: '/security', label: 'Security & Audit', icon: ShieldCheck },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

/** Longest-prefix match so /articles/new highlights the editor, /articles/x the list. */
export function activeNav(relative: string): NavItem | undefined {
  if (/^\/articles\/(?!new)[^/]+/.test(relative)) return NAV_ITEMS.find((i) => i.path === '/articles/new');
  return [...NAV_ITEMS].sort((a, b) => b.path.length - a.path.length).find((i) => relative === i.path || relative.startsWith(`${i.path}/`));
}
