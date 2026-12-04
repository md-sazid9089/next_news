/**
 * Landmark definitions evaluated inside the page (both the reference and the clone).
 * `o` selects elements on the reference DOM, `c` on the clone DOM (CSS-module classes are
 * matched by their un-hashed suffix). Returns a map name -> [elements].
 * Only geometry and computed style are read; no copy or imagery from the reference is stored.
 */
(() => {
  const QA = (s, r = document) => [...r.querySelectorAll(s)];
  const Q = (s, r = document) => r.querySelector(s);
  const M = (mod, cls, r = document) =>
    QA('[class]', r).filter((e) => [...e.classList].some((c) => new RegExp(`^${mod}-module__[\\w-]+__${cls}$`).test(c)));
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const kids = (e) => (e ? [...e.children] : []);
  const text = (t, sel = 'a,button,span') => QA(sel).filter((e) => vis(e) && e.textContent.trim().toLowerCase() === t.toLowerCase()).slice(0, 1);
  const first = (x) => (x ? [x] : []);
  const nav = { o: () => first(Q('nav.menu--main')), c: () => first(Q('nav[aria-label=Main]')) };
  const L = {};
  const add = (name, o, c) => { L[name] = { o, c }; };

  add('1.adBand', () => first(Q('div.bg-gray_1.text-center')), () => M('TopAdvertisement', 'band'));
  add('1.adBand.img', () => first(Q('div.bg-gray_1.text-center img')), () => QA('img', M('TopAdvertisement', 'band')[0]));
  add('2.header', () => first(Q('header.site-header')), () => M('Header', 'top'));
  add('2.logo', () => first(Q('.site-logo img')), () => M('Wordmark', 'wordmark').slice(0, 1));
  add('2.date', () => first(Q('.small-hide.uppercase')), () => M('Header', 'date'));
  add('2.story', () => QA('.header-news-card'), () => M('Header', 'story').map((s) => s.firstElementChild));
  add('2.story.thumb', () => QA('.header-news-card img'), () => M('Header', 'story').map((s) => Q('img', s)));
  add('2.story.title', () => QA('.header-news-card h5'), () => M('Header', 'story').map((s) => Q('h2', s)));
  add('3.nav', nav.o, nav.c);
  add('3.nav.link', () => QA('nav.menu--main > ul > li > a'), () => M('Navigation', 'link').slice(0, 9));
  add('3.nav.li', () => QA('nav.menu--main > ul > li'), () => M('Navigation', 'item').slice(0, 9));
  add('3.search', () => QA('.search-icon').filter(vis).slice(0, 1), () => QA('button[aria-label="Open search"]').filter(vis).slice(0, 1));
  add('3.bangla', () => text('বাংলা', 'a'), () => text('বাংলা', 'a'));
  add('3.epaper', () => text('E-paper', 'a'), () => text('E-paper', 'a'));
  add('3.todays', () => text("Today's News", 'a'), () => text("Today's News", 'a'));
  add('3.hamburger', () => QA('.hamburger-icon').filter(vis).slice(0, 1), () => QA('button[aria-label="Open menu"]').filter(vis).slice(0, 1));

  const g40 = () => Q('.news-section-layout-40 .grid');
  add('4.section', () => first(Q('.news-section-layout-40')), () => M('MainNewsGrid', 'section'));
  add('4.topnews', () => first(Q('section', g40())), () => M('MainNewsGrid', 'topNews'));
  add('4.topnews.label', () => first(Q('.news-section-layout-40 h4')), () => M('MainNewsGrid', 'topNewsLabel'));
  add('4.topnews.item', () => QA(':scope > section:first-child > div.border-b', g40()), () => M('MainNewsGrid', 'topNewsItem'));
  add('4.topnews.thumb', () => QA('.news-section-layout-40 .grid > section:first-child .card-image'), () => M('MainNewsGrid', 'topNewsItem').map((i) => M('ArticleImage', 'frame', i)[0]));
  add('4.topnews.title', () => QA('.news-section-layout-40 .grid > section:first-child h6'), () => M('MainNewsGrid', 'topNewsItem').map((i) => Q('h3', i)));
  add('4.topnews.more', () => first(Q('.news-section-layout-40 a.mt-auto')), () => M('MainNewsGrid', 'moreNews'));
  const leadO = () => g40().children[1];
  add('4.lead.col', () => first(leadO()), () => M('MainNewsGrid', 'leadCol'));
  add('4.lead.image', () => first(Q('.card-image', leadO())), () => first(M('ArticleImage', 'frame', M('MainNewsGrid', 'leadCol')[0])[0]));
  add('4.lead.title', () => first(Q('h1', leadO())), () => first(Q('h1', M('MainNewsGrid', 'leadCol')[0])));
  add('4.lead.meta', () => first(Q('.card-info', leadO())), () => first(Q('.meta', M('MainNewsGrid', 'leadCol')[0])));
  add('4.lead.intro', () => first(Q('.card-intro', leadO())), () => first(Q('.intro', M('MainNewsGrid', 'leadCol')[0])));
  add('4.carousel', () => first(Q('div.mt-4.pt-4', leadO())), () => M('NewsCarousel', 'carousel'));
  add('4.carousel.slide', () => {
    const col = leadO().getBoundingClientRect();
    return QA('.news-slider-slide', leadO()).filter((s) => s.getBoundingClientRect().x >= col.x - 2).sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x).slice(0, 2);
  }, () => {
    const col = M('MainNewsGrid', 'leadCol')[0].getBoundingClientRect();
    return M('NewsCarousel', 'slide').filter((s) => s.getBoundingClientRect().x >= col.x - 2).sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x).slice(0, 2);
  });
  add('4.carousel.dots', () => first(Q('.flex.gap-\\[6px\\]', leadO())), () => M('NewsCarousel', 'dots'));
  add('4.carousel.arrows', () => first(Q('.flex.items-center.gap-\\[10px\\]', leadO())), () => M('NewsCarousel', 'arrows'));
  const supO = () => g40().children[2];
  add('4.support.col', () => first(supO()), () => M('MainNewsGrid', 'supportCol'));
  add('4.support.item', () => kids(supO().firstElementChild), () => M('MainNewsGrid', 'supportItem'));
  add('4.support.image', () => QA('.card-image', supO()), () => M('MainNewsGrid', 'supportItem').map((i) => M('ArticleImage', 'frame', i)[0]).filter(Boolean));
  add('4.rail.col', () => first(Q('aside', g40())), () => M('MainNewsGrid', 'railCol'));
  add('4.rail.ad', () => QA('img', Q('aside', g40())).filter(vis), () => QA('img', M('MainNewsGrid', 'railCol')[0]));

  add('5.promo', () => first(Q('.block-inline-blockbasic')), () => M('PromotionalBanner', 'banner'));
  add('5.promo.img', () => first(Q('.block-inline-blockbasic img')), () => QA('img', M('PromotionalBanner', 'banner')[0]));

  const sp = () => Q('.news-section-layout-1');
  add('6.section', () => first(sp()), () => M('Spotlight', 'section'));
  add('6.title', () => first(Q('.section-title-wrapper', sp())), () => first(Q('[class*="SectionHeading-module"]', M('Spotlight', 'section')[0])));
  add('6.large', () => kids(Q('.lg\\:grid-cols-2', sp())), () => kids(M('Spotlight', 'large')[0]));
  add('6.large.image', () => QA('.lg\\:grid-cols-2 .card-image', sp()), () => M('ArticleImage', 'frame', M('Spotlight', 'large')[0]));
  add('6.small', () => kids(Q('.lg\\:grid-cols-4', sp())), () => kids(M('Spotlight', 'small')[0]));
  add('6.small.image', () => QA('.lg\\:grid-cols-4 .card-image', sp()), () => M('ArticleImage', 'frame', M('Spotlight', 'small')[0]));
  add('6.side', () => first(Q('[class~="w-[300px]"]', sp())), () => M('Spotlight', 'side'));
  add('6.side.ad', () => QA('img', Q('[class~="w-[300px]"]', sp())).slice(0, 2), () => QA('img', M('Spotlight', 'side')[0]));

  const cat = () => Q('.news-section-layout-35');
  add('7.section', () => first(cat()), () => M('CategoryColumns', 'grid'));
  add('7.column', () => QA('.grid > div', cat()), () => M('CategoryColumns', 'column'));
  add('7.title', () => QA('.section-title-wrapper', cat()), () => M('SectionHeading', 'wrapper', M('CategoryColumns', 'section')[0]));
  add('7.lead.image', () => QA('.grid > div', cat()).map((c) => Q('.card-image', c)), () => M('CategoryColumns', 'column').map((c) => M('ArticleImage', 'frame', c)[0]));
  add('7.more', () => QA('.grid > div .mt-6 > a, .grid > div .mt-6', cat()).filter((e, i, a) => e.tagName === 'A' || !a.some((x) => e.contains(x) && x !== e)), () => M('CategoryColumns', 'more'));

  const ft = () => Q('.news-section-layout-3');
  add('8.section', () => first(ft()), () => M('FeatureSection', 'section'));
  add('8.column', () => kids(Q('.lg\\:grid-cols-4', ft())), () => kids(M('FeatureSection', 'grid')[0]));
  add('8.overlay', () => QA('.card-overlay', ft()), () => M('news', 'overlay', M('FeatureSection', 'section')[0]));

  add('9.bar', () => first(Q('.block-district-block > div')), () => M('RegionalNewsSearch', 'bar'));
  add('9.heading', () => first(Q('.block-district-block h3')), () => M('RegionalNewsSearch', 'heading'));
  add('9.select', () => QA('.block-district-block select'), () => M('RegionalNewsSearch', 'select'));
  add('9.button', () => first(Q('.block-district-block button')), () => M('RegionalNewsSearch', 'button'));

  add('10.row', () => first(Q('.block-most-popular .row')), () => M('page', 'pickRow'));
  add('10.tabs', () => first(Q('.counter-tabs')), () => M('Tabs', 'track'));
  add('10.tab', () => QA('.counter-tabs .tabs-title a').slice(0, 2), () => M('Tabs', 'tab'));
  add('10.item', () => QA('.type-counter > li'), () => M('EditorsPick', 'item').slice(0, 5));
  add('11.panel', () => first(Q('.most-popular-layout-2 div.bg-gray_1')), () => M('MultimediaSection', 'panel'));
  add('11.banner', () => first(Q('.most-popular-layout-2 div.bg-gray_1 img')), () => QA('img', M('MultimediaSection', 'panel')[0]).slice(0, 1));
  add('11.video', () => kids(Q('.most-popular-layout-2 div.bg-gray_1 .grid')), () => kids(M('MultimediaSection', 'grid')[0]));

  const ic = () => Q('.news-section-layout-15');
  add('12.section', () => first(ic()), () => M('MissedNews', 'section'));
  add('12.lead', () => first(Q('.card-image-aside', ic())), () => M('MissedNews', 'lead'));
  add('12.lead.image', () => first(Q('.card-image-aside .card-image', ic())), () => first(M('ArticleImage', 'frame', M('MissedNews', 'lead')[0])[0]));
  add('12.beside', () => kids(ic().querySelectorAll('.grid')[0].children[1]), () => kids(M('MissedNews', 'beside')[0]));
  add('12.row', () => kids(Q('.lg\\:grid-cols-5', ic())), () => kids(M('MissedNews', 'row')[0]));
  add('12.row.image', () => QA('.lg\\:grid-cols-5 .card-image', ic()), () => M('ArticleImage', 'frame', M('MissedNews', 'row')[0]));

  const gl = () => Q('.category-gallery');
  add('13.section', () => first(gl()), () => M('PhotoGallery', 'section'));
  add('13.tile', () => QA('.max-lg\\:hidden .card-overlay', gl()), () => M('news', 'overlay', M('PhotoGallery', 'section')[0]));

  add('14.footer', () => first(Q('footer')), () => M('Footer', 'footer'));

  window.__landmarks = L;
})();
