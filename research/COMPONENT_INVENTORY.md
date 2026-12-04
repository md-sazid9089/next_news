# Component inventory

| Area | Components |
|---|---|
| layout | Header (sticky, search/menu state), Masthead, Wordmark, Navigation (hover/focus dropdowns), HeaderUtilities, SearchPanel, MobileNavigation (desktop grid / mobile accordion), Footer |
| news | NewsMetadata, Headline (red prefix), StandardNewsCard, LeadNewsCard, HorizontalNewsCard, CompactNewsCard, TextNewsCard, OverlayNewsCard, VideoNewsCard, PlayIcon |
| homepage | TopAdvertisement, MainNewsGrid, TopNews, LeadStory, NewsCarousel, SupportingStories, AdvertisementRail, PromotionalBanner, Spotlight, CategoryColumns, FeatureSection, RegionalNewsSearch, EditorsPick, MultimediaSection, MissedNews, PhotoGallery |
| common | SectionHeading, Advertisement, ArticleImage, ImagePlaceholder, Tabs (WAI-ARIA), SearchBox |
| pages | CategoryPage, ListingPage, ArticlePage, StaticPageView, SubNav, BackButton, ShareButton, VideoPlayerDemo, GalleryViewer |

Data: `articles`, `categories`, `authors`, `galleries`, `regions`, `advertisements`, `homepage` (section → article IDs), `staticPages`.
Replace `src/data/*` and `src/lib/articles.ts` with an API adapter to go CMS-driven.
