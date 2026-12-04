import type { Author } from '@/types/article';

/** Fictional demonstration contributors. */
export const authors: Author[] = [
  { slug: 'nadia-rahman', name: 'Nadia Rahman', role: 'Senior Correspondent', initials: 'NR', bio: 'Nadia covers governance, elections and public institutions. She has reported from all eight divisions of Bangladesh.' },
  { slug: 'tanvir-hossain', name: 'Tanvir Hossain', role: 'Business Editor', initials: 'TH', bio: 'Tanvir writes about trade, banking and the export economy, with a focus on how policy shapes small enterprises.' },
  { slug: 'farhana-akter', name: 'Farhana Akter', role: 'Columnist', initials: 'FA', bio: 'Farhana is a public policy researcher whose columns examine development, gender and urban life.' },
  { slug: 'arif-chowdhury', name: 'Arif Chowdhury', role: 'Sports Reporter', initials: 'AC', bio: 'Arif has followed Bangladesh cricket and domestic football for over a decade.' },
  { slug: 'sumaiya-islam', name: 'Sumaiya Islam', role: 'Culture Writer', initials: 'SI', bio: 'Sumaiya writes about theatre, cinema, literature and the people who keep Bengali heritage alive.' },
  { slug: 'rafiq-uddin', name: 'Rafiq Uddin', role: 'Contributing Analyst', initials: 'RU', bio: 'Rafiq is an economist who writes on fiscal policy, energy and regional connectivity.' },
  { slug: 'mehnaz-karim', name: 'Mehnaz Karim', role: 'Environment Correspondent', initials: 'MK', bio: 'Mehnaz reports on climate adaptation, rivers and coastal communities.' },
  { slug: 'desk-report', name: 'Star Desk', role: 'Staff', initials: 'SD', bio: 'Reports compiled by the newsroom desk from correspondents and agencies.' },
];

export function getAuthor(slug: string | undefined): Author | undefined {
  if (!slug) return undefined;
  return authors.find((a) => a.slug === slug);
}
