import type { Article, ArticleImage, ArticleType, Region } from '@/types/article';
import { minutesAgo } from '@/lib/edition';

/**
 * Demonstration content for the educational clone. Every headline, summary and
 * paragraph is original copy; photographs are AI-generated local assets.
 * Replace this module with an API/CMS adapter that returns `Article[]`.
 */

type PhotoKey =
  | 'port' | 'street' | 'garment' | 'cricket' | 'paddy' | 'conference'
  | 'river' | 'football' | 'theatre' | 'campus' | 'phone' | 'fog';

const PHOTO_ALT: Record<PhotoKey, string> = {
  port: 'Shipping containers and gantry cranes at a river port at dawn',
  street: 'Rickshaws and buses on a busy Dhaka street under a monsoon sky',
  garment: 'Workers at sewing machines on a garment factory floor',
  cricket: 'A batter plays a cover drive in a floodlit stadium',
  paddy: 'A farmer in green paddy fields with a railway bridge in the distance',
  conference: 'Officials seated at a conference table with microphones',
  river: 'Wooden passenger boats and a cargo barge on a wide river',
  football: 'Footballers contest the ball during an evening match',
  theatre: 'Folk theatre performers in costume under stage lights',
  campus: 'Students walking across a red brick university campus',
  phone: 'Hands holding a smartphone showing a warning alert',
  fog: 'A woman walks beside trucks on a fog-covered highway',
};

function img(key: PhotoKey, position = 'center', bw = false): ArticleImage {
  return {
    src: `/images/photos/${key}${bw ? '-bw' : ''}.jpg`,
    alt: PHOTO_ALT[key],
    position,
    caption: `${PHOTO_ALT[key]}. Illustrative photo: AI-generated for this educational demo.`,
  };
}

const DAY = 1440;

interface Seed {
  id: string;
  cat: string;
  sub?: string;
  h: string;
  s: string;
  img: ArticleImage;
  min: number;
  prefix?: string;
  type?: ArticleType;
  author?: string;
  region?: Region;
  byline?: string;
  duration?: string;
  featured?: boolean;
}

const CATEGORY_CONTEXT: Record<string, string> = {
  news: 'Local officials said they were reviewing the situation and promised an update within the week, while residents described the practical effects on their daily routines.',
  opinion: 'The argument here is not that easy answers exist, but that the cost of continued inaction is now visible in households, workplaces and public services.',
  business: 'Industry representatives said the measures would take at least two quarters to show results, and urged regulators to communicate timelines more clearly.',
  sports: 'The coaching staff will review footage before the next fixture, with selectors expected to name the squad later this week.',
  lifestyle: 'Experts interviewed for this piece suggested starting small, setting realistic expectations, and paying attention to what actually works in your own routine.',
  culture: 'Organisers said they hoped the programme would reach audiences outside the capital, with touring performances planned for the new year.',
  'slow-reads': 'Taken together, these accounts suggest a story more complicated than the one usually told, and one that rewards patience from the reader.',
  youth: 'Students said they wanted clearer information, fair processes, and a voice in the decisions that shape their campuses.',
  'ds-plus': 'This report draws on documents reviewed by our team and interviews conducted over several weeks.',
  'ds-multimedia': 'The video report includes interviews recorded on location and archival footage used for context.',
};

function buildBody(seed: Seed): string[] {
  return [
    seed.s,
    CATEGORY_CONTEXT[seed.cat] ?? CATEGORY_CONTEXT.news!,
    'Several people interviewed for this report asked that their names be withheld. Their accounts were consistent on the main points: the problem has been building for some time, and the response so far has been uneven across districts.',
    'Analysts noted that similar situations in the past were resolved only after sustained public attention, and that the coming months would show whether commitments made this week translate into measurable change.',
    'This is demonstration copy written for an unofficial educational clone of a newspaper homepage. It does not describe real events.',
  ];
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’‘"“”]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const DEFAULT_AUTHOR: Record<string, string> = {
  opinion: 'farhana-akter',
  business: 'tanvir-hossain',
  sports: 'arif-chowdhury',
  culture: 'sumaiya-islam',
  'slow-reads': 'rafiq-uddin',
  lifestyle: 'sumaiya-islam',
  youth: 'nadia-rahman',
};

const seeds: Seed[] = [
  // Masthead video stories
  { id: 'm1', cat: 'ds-multimedia', sub: 'explainers', type: 'video', duration: '06:24', h: 'How misleading clips travel across borders during an election season', s: 'We traced three viral videos from their first upload to millions of shares, and found the same small network behind each one.', img: img('phone', 'center 40%'), min: 5 * 60 },
  { id: 'm2', cat: 'ds-multimedia', sub: 'videos', type: 'video', duration: '04:51', h: 'Inside the river ports that keep the southern economy moving through winter', s: 'Boatmen, porters and traders explain how a single delayed ferry ripples through markets in three districts.', img: img('river', 'center'), min: 9 * 60 },

  // Top News
  { id: 't1', cat: 'news', sub: 'bangladesh', h: 'Bhola fishermen return empty-handed as hilsa catch falls for a third straight season', s: 'Boat owners say rising fuel costs and shifting river channels have pushed many crews into debt.', img: img('river', '30% center'), min: 22, region: { division: 'Barishal', district: 'Bhola' } },
  { id: 't2', cat: 'sports', sub: 'cricket', prefix: 'Interview', h: "'Young players need a clear pathway, not promises'", s: 'A former national selector on why talent leaves domestic cricket before it ever reaches the top.', img: img('cricket', '60% center'), min: 6 * 60, type: 'interview' },
  { id: 't3', cat: 'business', sub: 'economy', h: 'World Bank backs $310m plan to upgrade commuter rail around Dhaka', s: 'The financing will fund new signalling, station access and rolling stock on three suburban lines.', img: img('paddy', '80% 40%'), min: 3 * 60, region: { division: 'Dhaka', district: 'Gazipur' } },
  { id: 't4', cat: 'news', sub: 'technology', h: 'Fake delivery texts: How to tell a scam link from the real thing', s: 'Fraudsters are impersonating courier services. Here are five checks that take less than a minute.', img: img('phone', 'center'), min: 3 * 60 + 20 },
  { id: 't5', cat: 'news', sub: 'technology', h: 'Chip makers race to build new plants as AI demand stretches supply', s: 'New factories are planned on three continents, but engineers warn of a skills shortage.', img: img('conference', 'center'), min: 6 * 60 + 15 },
  { id: 't6', cat: 'sports', sub: 'football', h: 'Can the new strike partnership survive the tough away games?', s: 'Two forwards who scored five goals between them at home now face harder tests on the road.', img: img('football', 'center'), min: 10 },
  { id: 't7', cat: 'news', sub: 'bangladesh', h: 'Metro rail to extend late-night service hours from next week', s: 'Trains will run until 11:30pm on weekdays in a six-month trial, the operator said.', img: img('street', '70% center'), min: 60, region: { division: 'Dhaka', district: 'Dhaka' } },

  // Lead story
  { id: 'lead', cat: 'business', sub: 'economy', prefix: 'Analysis', type: 'analysis', featured: true, author: 'rafiq-uddin', h: "Exporters face a three-year test as trade privileges wind down", s: 'Preferential access ends soon, and the next three years will decide who can climb the value chain.', img: img('port', 'center 55%'), min: DAY - 2 * 60 },

  // Lead carousel
  { id: 'c1', cat: 'news', sub: 'bangladesh', h: 'Two boatmen found alive after three days adrift in the Bay of Bengal off Kutubdia, say local coast guard officials', s: 'The pair survived on rainwater and dried fish before a trawler spotted them near Kutubdia.', img: img('river', '70% 60%'), min: 4 * 60, region: { division: 'Chattogram', district: "Cox's Bazar" } },
  { id: 'c2', cat: 'news', sub: 'accidents-fires', h: 'Fire at Gazipur warehouse brought under control after five hours', s: 'No casualties were reported, but traders estimate losses running into crores.', img: img('fog', '75% center'), min: 4 * 60 + 30, region: { division: 'Dhaka', district: 'Gazipur' } },
  { id: 'c3', cat: 'news', sub: 'education', h: 'Rangpur teachers demand release of overdue stipends', s: 'More than 2,000 non-government teachers have not received allowances since August.', img: img('campus', 'center'), min: 5 * 60, region: { division: 'Rangpur', district: 'Rangpur' } },
  { id: 'c4', cat: 'news', sub: 'environment', h: 'Embankment repairs lag ahead of cyclone season', s: 'Only a third of the planned work in Satkhira has been completed, officials admit.', img: img('river', '20% center'), min: 6 * 60, author: 'mehnaz-karim', region: { division: 'Khulna', district: 'Satkhira' } },
  { id: 'c5', cat: 'news', sub: 'politics', h: 'Panel seeks bridge report', s: 'Lawmakers asked the ministry to explain cost overruns on four river crossings.', img: img('paddy', '90% 35%'), min: 7 * 60 },
  { id: 'c6', cat: 'news', sub: 'bangladesh', h: 'City corporation launches pilot to separate household waste', s: 'Residents in two wards will receive colour-coded bins under the six-month scheme.', img: img('street', '30% center'), min: 8 * 60, region: { division: 'Chattogram', district: 'Chattogram' } },
  { id: 'c7', cat: 'news', sub: 'world', h: 'Regional ministers meet in Dhaka to discuss cross-border power trade', s: 'A draft framework would allow surplus hydropower to flow through a shared grid.', img: img('conference', '30% center'), min: 9 * 60 },
  { id: 'c8', cat: 'business', sub: 'industry', h: 'Garment workers rally for safety audits at subcontracting units', s: 'Unions say smaller factories outside export zones remain largely uninspected.', img: img('garment', 'center'), min: 10 * 60, region: { division: 'Dhaka', district: 'Narayanganj' } },
  { id: 'c9', cat: 'news', sub: 'bangladesh', h: 'Dense fog delays flights and ferries across northern districts', s: 'Visibility dropped below 50 metres in parts of Panchagarh early this morning.', img: img('fog', 'center'), min: 11 * 60, region: { division: 'Rangpur', district: 'Panchagarh' } },
  { id: 'c10', cat: 'youth', sub: 'academics', h: 'Admission test schedule announced for the new university session', s: 'Cluster-based exams will begin in late January with results due in March.', img: img('campus', '70% center'), min: 12 * 60 },

  // Supporting stories column
  { id: 's1', cat: 'slow-reads', sub: 'in-focus', prefix: 'Part II', h: 'Letters from 1971: A forgotten correspondence finally resurfaces', s: 'A trunk of letters found in an old Barishal house sheds new light on a family separated by war.', img: img('paddy', 'center', true), min: DAY + 3 * 60, region: { division: 'Barishal', district: 'Barishal' } },
  { id: 's2', cat: 'slow-reads', sub: 'geopolitical-insights', h: 'Is the region ready for a new era of climate diplomacy?', s: 'Smaller nations are building coalitions to demand faster adaptation finance.', img: img('conference', '60% center'), min: DAY + 5 * 60 },
  { id: 's3', cat: 'opinion', sub: 'views', author: 'rafiq-uddin', h: 'Banking reform needs more than mergers to restore public trust', s: 'Consolidation can stabilise weak lenders, but only transparent governance will bring depositors back.', img: img('street', 'center', true), min: 6 * 60 },
  { id: 's4', cat: 'opinion', sub: 'views', author: 'farhana-akter', h: 'Diaspora voters want a voice that goes beyond symbolism', s: 'Remittance senders keep the economy afloat; their political participation should be practical, not ceremonial.', img: img('campus', 'center', true), min: 5 * 60 },

  // Spotlight
  { id: 'sp1', cat: 'slow-reads', sub: 'in-focus', h: 'The surrender that redrew a map, and the lessons still left unlearned', s: 'Fifty-five years on, historians revisit the final days of the war and the stories that official accounts left out.', img: img('conference', 'center', true), min: 2 * DAY + 60 },
  { id: 'sp2', cat: 'slow-reads', sub: 'wisdom', h: 'What a lifetime of patient investing teaches about money and restraint', s: 'Discipline, long horizons and the courage to do nothing are lessons that apply far beyond the stock market.', img: img('fog', 'center', true), min: 2 * DAY + 2 * 60 },
  { id: 'sp3', cat: 'slow-reads', sub: 'big-picture', h: 'Water summit 2026: Why Bangladesh needs a sharper water diplomacy', s: 'With upstream dams multiplying, negotiators must link river flows to trade, energy and climate talks.', img: img('paddy', 'center'), min: 2 * DAY + 3 * 60 },
  { id: 'sp4', cat: 'slow-reads', sub: 'in-focus', prefix: 'Long Read', h: 'The archivists racing to save a generation of private letters', s: 'Volunteers are scanning thousands of family papers before damp and termites claim them.', img: img('campus', '40% center', true), min: 3 * DAY },
  { id: 'sp5', cat: 'slow-reads', sub: 'wisdom', h: 'Why oral histories matter more as the last witnesses grow old', s: 'Recording memories is a race against time, and a reminder of whose stories get written down.', img: img('theatre', 'center', true), min: 3 * DAY + 60 },
  { id: 'sp6', cat: 'slow-reads', sub: 'wisdom', h: "Life on the char islands runs on the river's moods", s: 'Life on shifting sandbars demands a resilience that rarely makes headlines.', img: img('river', '50% 70%'), min: 2 * DAY + 4 * 60, region: { division: 'Rangpur', district: 'Kurigram' } },

  // Opinion column
  { id: 'o1', cat: 'opinion', sub: 'editorial', h: 'Teen gang recruitment starts locally', s: 'Policing alone will not work; young people need safe spaces, mentors and a reason to stay in school.', img: img('street', '50% 30%'), min: 4 * 60 },
  { id: 'o2', cat: 'opinion', sub: 'views', h: 'Fighting gender violence must include justice for women with disabilities and their families', s: 'Courts, shelters and helplines remain largely inaccessible to the women who need them most.', img: img('campus', '20% center'), min: DAY + 2 * 60 },
  { id: 'o3', cat: 'opinion', sub: 'editorial', h: 'Why is a spy gear purchase so secret?', s: 'Public money demands public scrutiny, especially when civil liberties are at stake.', img: img('phone', '30% center'), min: DAY + 3 * 60 },
  { id: 'o4', cat: 'opinion', sub: 'views', author: 'rafiq-uddin', h: "Can new gas wells really ease the country's energy crunch?", s: 'Fresh discoveries help, but without pipeline investment the gas will not reach factories.', img: img('port', '80% center'), min: DAY + 4 * 60 },
  { id: 'o5', cat: 'opinion', sub: 'views', prefix: 'Accessibility Day', h: 'Public websites must work for every single citizen, disabled or not', s: 'Screen readers, plain language and offline options are not luxuries for government services.', img: img('phone', '70% center'), min: DAY + 5 * 60 },

  // Business column
  { id: 'b1', cat: 'business', sub: 'agriculture', h: 'Bank awards honour twelve farmers for climate-smart practices', s: 'Winners included a Jashore vegetable grower who cut water use by 40 percent.', img: img('paddy', '20% center'), min: DAY + 60, region: { division: 'Khulna', district: 'Jashore' } },
  { id: 'b2', cat: 'business', sub: 'economy', h: 'Central bank sells $140m more to calm the forex market', s: 'Reserves dipped slightly as the regulator intervened for the fourth week running.', img: img('port', '30% center'), min: DAY + 2 * 60 },
  { id: 'b3', cat: 'business', sub: 'industry', h: 'Exporters urge factories to avoid mass layoffs', s: 'Buyers have cut winter orders, but associations want owners to protect skilled staff.', img: img('garment', '30% center'), min: DAY + 3 * 60 },
  { id: 'b4', cat: 'business', sub: 'economy', h: 'Regulator sets three-month deadline for IPO approvals', s: 'Companies will receive a decision within 90 days under the revised listing rules.', img: img('street', '80% 30%'), min: DAY + 4 * 60 },
  { id: 'b5', cat: 'business', sub: 'economy', h: 'Inactive trade bodies risk losing their licences', s: 'The commerce ministry has listed 58 associations that have not held elections in three years.', img: img('conference', '80% center'), min: DAY + 5 * 60 },

  // Sports column
  { id: 'x1', cat: 'sports', sub: 'cricket', h: 'Captain calls for consistency after a narrow defeat in Chattogram', s: 'A late collapse cost the hosts a match they had controlled for most of the day.', img: img('cricket', 'center'), min: 2 * 60, region: { division: 'Chattogram', district: 'Chattogram' } },
  { id: 'x2', cat: 'sports', sub: 'football', h: 'Under-17 side reach quarter-final', s: 'A stoppage-time header sealed a 2-1 win and a place in the last eight.', img: img('football', '30% center'), min: 3 * 60 },
  { id: 'x3', cat: 'sports', sub: 'football', h: 'Young midfielder finds his rhythm in a title chase abroad', s: 'Three assists in four matches have made him a fixture in the starting eleven.', img: img('football', '70% center'), min: 4 * 60 },
  { id: 'x4', cat: 'sports', sub: 'other-sports', h: 'Rajshahi archer sets national record at the winter championship', s: 'The 19-year-old scored 682 points in the ranking round, beating a mark set in 2019.', img: img('campus', '50% 70%'), min: 5 * 60, region: { division: 'Rajshahi', district: 'Rajshahi' } },
  { id: 'x5', cat: 'sports', sub: 'cricket', h: 'Selectors weigh fresh faces for the home series against Zimbabwe', s: 'Two uncapped pacers and a wicketkeeper-batter are in contention after strong domestic seasons.', img: img('cricket', '20% center'), min: DAY + 2 * 60 },

  // Entertainment column
  { id: 'e1', cat: 'culture', sub: 'theatre-arts', h: 'Shilpakala to host a week-long folk theatre festival this month, with troupes from 18 districts', s: 'Troupes from 18 districts will perform pala gaan, jatra and puppet shows.', img: img('theatre', 'center'), min: 42 },
  { id: 'e2', cat: 'culture', sub: 'tv-film', h: 'Echoes on screen: Remembering the golden age of television dramas', s: 'Writers and actors recall the era when a single weekly play could empty the streets.', img: img('theatre', '20% center'), min: 50 },
  { id: 'e3', cat: 'culture', sub: 'entertainment', prefix: 'Speaking Up', h: 'Performers describe harassment behind the scenes and why so many choose silence', s: 'Actors say contracts, gatekeepers and fear of being blacklisted keep complaints hidden.', img: img('theatre', '80% center'), min: DAY + 2 * 60 },
  { id: 'e4', cat: 'culture', sub: 'music', h: 'Indie bands bring Baul songs to a whole new generation of listeners', s: 'Streaming numbers suggest that young audiences are rediscovering mystic folk music.', img: img('street', '60% 40%'), min: 3 * 60 },
  { id: 'e5', cat: 'culture', sub: 'theatre-arts', h: 'Young directors revive jatra with smaller casts, shorter shows and cheaper tickets for rural audiences', s: 'A leaner format is helping travelling troupes survive rising costs.', img: img('theatre', '50% 30%'), min: 4 * 60 },

  // Feature section
  { id: 'f1', cat: 'news', sub: 'technology', h: 'Tech firms push for stronger encryption as data leaks keep multiplying', s: 'Security researchers say most breaches start with weak passwords and old software.', img: img('phone', 'center'), min: DAY + 3 * 60 },
  { id: 'f2', cat: 'lifestyle', sub: 'relationships-family', h: 'Couples now split chores by sheet', s: 'A growing number of young couples are negotiating domestic work in writing.', img: img('street', 'center'), min: DAY + 4 * 60 },
  { id: 'f3', cat: 'lifestyle', sub: 'life-living', prefix: 'Humour', h: 'My music app thinks I am retired, and it may be right', s: 'An algorithm studied my listening habits and reached an uncomfortable conclusion.', img: img('phone', '20% center'), min: DAY + 5 * 60 },
  { id: 'f4', cat: 'youth', sub: 'campus', prefix: 'Campus Safety', h: 'Students wait years for justice in harassment complaints', s: 'Committees exist on paper, but complainants say hearings are delayed and outcomes rarely published.', img: img('campus', 'center'), min: DAY + 60 },
  { id: 'f5', cat: 'lifestyle', sub: 'fashion', prefix: 'Trends', h: "The colour of the year arrives in Dhaka's winter wardrobes, and it is anything but subtle", s: 'Designers are pairing the season’s shade with handloom textures.', img: img('garment', '70% center'), min: DAY + 2 * 60 },
  { id: 'f6', cat: 'news', sub: 'technology', h: 'Local engineer’s AI startup raises seed funding', s: 'The company builds Bangla speech recognition for call centres.', img: img('conference', '50% 40%'), min: DAY + 6 * 60 },
  { id: 'f7', cat: 'culture', sub: 'books-literature', prefix: 'From Pages to Pixels', h: 'Why faithful adaptations win', s: 'Viewers reward films that respect the novels they love.', img: img('paddy', '40% center'), min: 2 * DAY + 60 },
  { id: 'f8', cat: 'news', sub: 'technology', h: "How does a music app build your 'listening twin'?", s: 'Recommendation engines compare you with millions of strangers.', img: img('phone', '80% center'), min: DAY + 7 * 60 },
  { id: 'f9', cat: 'lifestyle', sub: 'life-living', prefix: 'Women in Focus', h: 'Fashion labels that celebrate everyday strength', s: 'Three designers on dressing women for work, not for display.', img: img('garment', '20% 30%'), min: DAY + 8 * 60 },
  { id: 'f10', cat: 'culture', sub: 'books-literature', prefix: 'Book Review: Nonfiction', h: 'Travel diaries of women pilgrims', s: 'A new anthology gathers accounts written over three centuries.', img: img('fog', '30% center'), min: 2 * DAY + 2 * 60 },
  { id: 'f11', cat: 'youth', sub: 'academics', prefix: 'Education', h: 'What to expect at a business school viva', s: 'Recent applicants share the questions that caught them off guard.', img: img('campus', '30% 40%'), min: 2 * DAY + 3 * 60 },
  { id: 'f12', cat: 'youth', sub: 'campus', prefix: 'Campus Life', h: 'Inside a free evening school run by university volunteers for slum children', s: 'Undergraduates teach 120 children from nearby slums five nights a week.', img: img('campus', '80% center'), min: DAY + 9 * 60 },

  // Editor's Pick
  { id: 'ep1', cat: 'news', sub: 'bangladesh', h: "A long road home: Rohingya families weigh the risks of return", s: 'In the camps, talk of repatriation brings as much fear as hope.', img: img('fog', 'center'), min: 3 * DAY, region: { division: 'Chattogram', district: "Cox's Bazar" } },
  { id: 'ep2', cat: 'news', sub: 'environment', author: 'mehnaz-karim', h: 'It is not just you: Bangladesh’s nights are getting warmer', s: 'Weather data from 35 stations show night-time temperatures rising faster than daytime highs.', img: img('street', 'center'), min: 4 * DAY },
  { id: 'ep3', cat: 'business', sub: 'industry', h: 'Buyers refuse to pay more even as factory costs keep climbing', s: 'Manufacturers say wage and energy costs have risen 30 percent while prices have not moved.', img: img('garment', 'center'), min: 4 * DAY + 60 },
  { id: 'ep4', cat: 'news', sub: 'environment', author: 'mehnaz-karim', h: "Climate finance talks leave frontline nations short-changed again", s: 'Pledges fell far below what vulnerable countries say they need for adaptation.', img: img('conference', 'center'), min: 5 * DAY },
  { id: 'ep5', cat: 'business', sub: 'global-economy', h: "New tariff walls abroad: How should exporters respond?", s: 'Diversifying markets and products is now urgent, trade experts argue.', img: img('port', 'center'), min: 5 * DAY + 60 },

  // Slow Reads tab
  { id: 'sr1', cat: 'slow-reads', sub: 'unheard-voices', h: 'The ferry captains who know every bend of the Meghna', s: 'Three generations of river pilots on navigating a waterway that never stays still.', img: img('river', 'center'), min: 3 * DAY + 2 * 60 },
  { id: 'sr2', cat: 'slow-reads', sub: 'big-picture', h: "What a vanished cinema hall tells us about a city's memory", s: 'When single-screen theatres close, neighbourhoods lose more than a place to watch films.', img: img('theatre', 'center'), min: 4 * DAY + 2 * 60 },
  { id: 'sr3', cat: 'slow-reads', sub: 'in-focus', h: 'Learning from the great flood of 1998, nearly three decades on', s: 'Survivors and planners reflect on what changed and what was forgotten.', img: img('river', '30% center'), min: 5 * DAY + 2 * 60 },
  { id: 'sr4', cat: 'slow-reads', sub: 'wisdom', h: 'The quiet economics of the neighbourhood tea stall and the people around it', s: 'A cup of tea costs ten taka. The social network around it is priceless.', img: img('street', '40% center'), min: 6 * DAY },
  { id: 'sr5', cat: 'slow-reads', sub: 'in-focus', h: 'Mapping the many languages spoken in the hill districts before they fade', s: 'Linguists are documenting endangered tongues before the last fluent speakers are gone.', img: img('paddy', '70% center'), min: 6 * DAY + 60, region: { division: 'Chattogram', district: 'Rangamati' } },

  // Star Multimedia
  { id: 'v1', cat: 'ds-multimedia', sub: 'videos', type: 'video', duration: '05:12', h: "Inside the control room that keeps Dhaka's metro running on schedule, day after day", s: 'Engineers and dispatchers explain how 200 daily trips are planned, monitored and recovered after delays.', img: img('street', '60% center'), min: 4 * DAY },
  { id: 'v2', cat: 'ds-multimedia', sub: 'explainers', type: 'video', duration: '07:40', h: 'Explained: What a transition timetable could mean for parties, voters and the next polls, step by step', s: 'Key dates, institutions and open questions.', img: img('conference', '40% center'), min: 5 * DAY },

  // In Case You Missed It
  { id: 'i1', cat: 'news', sub: 'bangladesh', prefix: 'News Analysis', h: 'Why a distant tariff dispute hits the poorest exporters', s: 'When a large economy needs a pretext for tariffs, small producers on the other side of the world pay the price.', img: img('port', '60% center', true), min: 8 * DAY },
  { id: 'i2', cat: 'news', sub: 'healthcare', h: 'Drug-resistant infections rise as antibiotic misuse continues', s: 'More than half the samples analysed in a national surveillance study showed resistance to common antibiotics.', img: img('conference', '20% center'), min: 9 * DAY },
  { id: 'i3', cat: 'news', sub: 'bangladesh', h: 'A medical college built too fast', s: 'Inspectors found classrooms ready before laboratories, faculty or a teaching hospital.', img: img('campus', '50% 30%'), min: 8 * DAY + 60 },
  { id: 'i4', cat: 'news', sub: 'bangladesh', h: 'Home buyers squeezed by a web of informal fees', s: 'Brokers, middlemen and unofficial approvals add up to a fifth of an apartment’s price.', img: img('street', '50% 20%'), min: 9 * DAY + 60 },
  { id: 'i5', cat: 'news', sub: 'healthcare', h: 'Public hospitals strain as families flee private care costs', s: 'Outpatient visits at district hospitals rose by a third in two years.', img: img('fog', '60% center', true), min: 10 * DAY },
  { id: 'i6', cat: 'news', sub: 'crime-justice', h: 'Customs tighten airport checks after a spike in gold seizures', s: 'Officials say smugglers are using new routes and concealment methods.', img: img('phone', '50% 60%'), min: 11 * DAY },
  { id: 'i7', cat: 'business', sub: 'economy', h: 'New cargo terminal expected to lift airport revenue by a quarter, officials say', s: 'Faster handling could cut export lead times for perishable goods.', img: img('port', '40% 30%'), min: 11 * DAY + 60 },
  { id: 'i8', cat: 'news', sub: 'crime-justice', h: 'Job scams lure young women across the border, survivors say', s: 'Offers of factory work turned into weeks of captivity, according to accounts gathered by rights groups.', img: img('fog', '20% 40%'), min: 12 * DAY, region: { division: 'Chattogram', district: "Cox's Bazar" } },
  { id: 'i9', cat: 'business', sub: 'economy', h: 'Bank boards set for overhaul under new governance rules', s: 'Independent directors will make up at least a third of every board.', img: img('conference', 'center'), min: 13 * DAY },
  { id: 'i10', cat: 'news', sub: 'healthcare', h: 'Delays in reaching hospital linked to rising maternal deaths in rural areas', s: 'Distance and cost remain the biggest barriers for rural mothers.', img: img('street', 'center'), min: 13 * DAY + 60 },
  { id: 'i11', cat: 'news', sub: 'bangladesh', h: 'Volunteer firefighters fill the gaps in remote upazilas', s: 'Trained villagers are often first on the scene, long before engines arrive.', img: img('fog', 'center'), min: 14 * DAY, region: { division: 'Sylhet', district: 'Sunamganj' } },
  { id: 'i12', cat: 'news', sub: 'world', h: 'International court hears final rights case arguments', s: 'A ruling is expected next year.', img: img('conference', 'center'), min: 15 * DAY },
  { id: 'i13', cat: 'business', sub: 'economy', h: 'Why banks still hold bonds that earn them almost nothing', s: 'Accounting rules let lenders carry low-yield securities at face value.', img: img('port', 'center'), min: 16 * DAY },

  // Additional regional reporting (used by search and category pages)
  { id: 'r1', cat: 'news', sub: 'bangladesh', h: 'Sylhet tea workers win a modest daily wage increase', s: 'Estate owners agreed to raise wages by 15 taka after week-long talks.', img: img('paddy', '10% center'), min: 2 * DAY + 5 * 60, region: { division: 'Sylhet', district: 'Sylhet' } },
  { id: 'r2', cat: 'news', sub: 'environment', h: 'Khulna salinity creeps further inland, threatening rice crops', s: 'Farmers are switching to salt-tolerant varieties as groundwater turns brackish.', img: img('paddy', '60% 60%'), min: 3 * DAY + 4 * 60, author: 'mehnaz-karim', region: { division: 'Khulna', district: 'Khulna' } },
  { id: 'r3', cat: 'news', sub: 'bangladesh', h: 'Mymensingh fish farmers turn to cooperative cold storage', s: 'Shared facilities are cutting post-harvest losses by nearly half.', img: img('river', '80% center'), min: 4 * DAY + 3 * 60, region: { division: 'Mymensingh', district: 'Mymensingh' } },
  { id: 'r4', cat: 'news', sub: 'education', h: 'Jamalpur schools reopen after flood repairs', s: 'Classes resumed in 46 schools after classrooms were cleaned and rebuilt.', img: img('campus', '10% center'), min: 2 * DAY + 6 * 60, region: { division: 'Mymensingh', district: 'Jamalpur' } },
  { id: 'r5', cat: 'news', sub: 'bangladesh', h: 'Bogura brick kilns ordered to switch to cleaner technology', s: 'The environment department has given owners six months to comply.', img: img('fog', '90% center'), min: 5 * DAY + 3 * 60, region: { division: 'Rajshahi', district: 'Bogura' } },
  { id: 'r6', cat: 'news', sub: 'bangladesh', h: 'Barishal river port gets a new passenger terminal', s: 'The terminal will handle up to 30,000 passengers a day during festivals.', img: img('river', '40% 40%'), min: 6 * DAY + 3 * 60, region: { division: 'Barishal', district: 'Barishal' } },
  { id: 'r7', cat: 'news', sub: 'bangladesh', h: 'Dinajpur litchi growers plan early export push', s: 'Growers hope new packaging will help fruit reach Middle East markets fresh.', img: img('paddy', '30% 70%'), min: 7 * DAY, region: { division: 'Rangpur', district: 'Dinajpur' } },
  { id: 'r8', cat: 'news', sub: 'bangladesh', h: 'Narayanganj dyeing units face river pollution fines', s: 'Inspectors found untreated effluent at nine factories along the Shitalakshya.', img: img('garment', '50% 70%'), min: 7 * DAY + 60, region: { division: 'Dhaka', district: 'Narayanganj' } },
];

function toArticle(seed: Seed): Article {
  const type: ArticleType = seed.type ?? (seed.cat === 'opinion' ? 'opinion' : 'news');
  return {
    id: seed.id,
    slug: slugify(seed.h),
    headline: seed.h,
    prefix: seed.prefix,
    summary: seed.s,
    category: seed.cat,
    subcategory: seed.sub,
    authorId: seed.author ?? DEFAULT_AUTHOR[seed.cat] ?? 'desk-report',
    image: seed.img,
    publishedAt: minutesAgo(seed.min),
    updatedAt: minutesAgo(Math.max(0, seed.min - 35)),
    type,
    body: buildBody(seed),
    featured: seed.featured,
    relatedIds: [],
    region: seed.region,
    byline: seed.byline,
    duration: seed.duration,
  };
}

const built = seeds.map(toArticle);

// Related stories: the next articles in the same category.
for (const article of built) {
  article.relatedIds = built
    .filter((a) => a.id !== article.id && a.category === article.category)
    .slice(0, 4)
    .map((a) => a.id);
}

export const articles: Article[] = built;
