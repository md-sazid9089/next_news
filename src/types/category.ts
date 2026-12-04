export interface Subcategory {
  slug: string;
  name: string;
}

export interface Category {
  slug: string;
  name: string;
  /** Short description used on category landing pages. */
  description: string;
  subcategories: Subcategory[];
  /** Whether the category appears in the primary navigation bar. */
  inMainNav: boolean;
}
