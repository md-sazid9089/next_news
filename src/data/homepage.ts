/**
 * Homepage composition. Each section references article IDs so the layout can
 * later be driven by an editorial CMS without touching components.
 */
export const homepage = {
  mastheadStories: ['m1', 'm2'],
  topNews: ['t1', 't2', 't3', 't4', 't5', 't6', 't7'],
  lead: 'lead',
  carousel: ['c1', 'c2', 'c3', 'c4', 'c5'],
  supporting: { withImage: ['s1', 's2'], textOnly: ['s3', 's4'] },
  spotlight: { large: ['sp1', 'sp2'], small: ['sp3', 'sp4', 'sp5', 'sp6'] },
  categoryColumns: [
    { title: 'Opinion', titleKey: 'opinion', href: '/opinion', more: 'More Opinion', moreKey: 'moreOpinion', ids: ['o1', 'o2', 'o3', 'o4', 'o5'] },
    { title: 'Business', titleKey: 'business', href: '/business', more: 'More Business', moreKey: 'moreBusiness', ids: ['b1', 'b2', 'b3', 'b4', 'b5'] },
    { title: 'Sports', titleKey: 'sports', href: '/sports', more: 'More Sports', moreKey: 'moreSports', ids: ['x1', 'x2', 'x3', 'x4', 'x5'] },
    { title: 'Entertainment', titleKey: 'entertainment', href: '/culture/entertainment', more: 'More Entertainment', moreKey: 'moreEntertainment', ids: ['e1', 'e2', 'e3', 'e4', 'e5'] },
  ],
  feature: [
    ['f1', 'f2', 'f3'],
    ['f4', 'f5', 'f6'],
    ['f7', 'f8', 'f9'],
    ['f10', 'f11', 'f12'],
  ],
  editorsPick: ['ep1', 'ep2', 'ep3', 'ep4', 'ep5'],
  slowReads: ['sr1', 'sr2', 'sr3', 'sr4', 'sr5'],
  multimedia: ['v1', 'v2'],
  missed: {
    lead: 'i1',
    beside: ['i2', 'i3'],
    imageRow: ['i4', 'i5', 'i6', 'i7', 'i8'],
    textRow: ['i9', 'i10', 'i11', 'i12', 'i13'],
  },
} as const;
