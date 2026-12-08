import type { ActivityAction } from '../types';
import { authors } from '@/data/authors';
import { categories } from '@/data/categories';

export const CATEGORY_NAME: Record<string, string> = Object.fromEntries(categories.map((c) => [c.slug, c.name]));
export const AUTHOR_NAME: Record<string, string> = { 'desk-report': 'Desk Report', ...Object.fromEntries(authors.map((a) => [a.slug, a.name])) };
export const categoryName = (slug: string) => CATEGORY_NAME[slug] ?? slug;
export const authorName = (id: string) => AUTHOR_NAME[id] ?? id;

export const ACTION_TONE: Record<ActivityAction, 'green' | 'blue' | 'violet' | 'gray' | 'red' | 'amber'> = {
  published: 'green', scheduled: 'blue', created: 'violet', updated: 'gray', translated: 'violet', deleted: 'red', unpublished: 'amber', homepage: 'blue', media: 'gray', settings: 'gray', ads: 'amber', taxonomy: 'gray',
};
