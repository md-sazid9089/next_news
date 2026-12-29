# Video advertisements

Both video placements on the homepage (`spotlight-video` and `after-spotlight-video`) take either a direct MP4 address or a YouTube address, in the **Video URL** field of Advertisements.

## What readers see

| | MP4 | YouTube |
|---|---|---|
| Player | The browser's own, with no controls, title, logo or progress bar | YouTube's player with its controls hidden |
| Playback | Silent, looping, inline | Silent, looping, inline |
| Off screen | Pauses when less than a quarter is visible or the tab is hidden, resumes on return | Pauses below half (YouTube's rule for autoplay), resumes on return unless the reader paused it |
| Two on screen | Both play | One at a time (YouTube's rule) |
| Cannot play | The campaign's fallback image (required) | The fallback image if one is set, otherwise a short message |

YouTube still shows its title and logo at times. They cannot be switched off (`modestbranding` and `showinfo` no longer do anything) and [YouTube's rules](https://developers.google.com/youtube/terms/required-minimum-functionality) forbid covering any part of the player. Only an MP4 looks like a clean banner. Never download a YouTube video to turn it into one: ask the advertiser for the file.

Nothing is downloaded until the advertisement is about to be seen. Readers who ask their device for reduced motion get the still image. A phone that refuses autoplay (iPhone low-power mode) shows it too.

## Reporting

Impressions and clicks are unchanged. Plays and pauses follow the player's changes of state, so scrolling away and back counts one pause and one more play. A looping video would otherwise report endlessly, so a completion is counted once per page view.

## Where to keep advertisers' files

Checked on 29 December 2026.

| | Hostinger (existing plan) | Cloudinary (free plan) |
|---|---|---|
| Traffic | [No stated limit](https://www.hostinger.com/support/6976044-parameters-and-limits-of-hostinger-plans-in-hostinger/) | 25 credits a month, shared with every news photo. 1 GB is one credit |
| A 2 MB file shown 10,000 times | About 20 GB, no extra charge | About 20 GB: 20 of the 25 credits |
| Space | 50 GB on the current plan; older Business plans keep their own limits | Shared credits |

**Hostinger is the better place.** The site's own header banner is already an MP4 served this way: it answers partial requests (needed by Safari) and passes through Hostinger's CDN. The CDN did not keep a copy, though: the banner was a `MISS` on four requests in a row, so every new reader is served from the plan itself. That is one more reason to keep files small.

Limits to respect: Hostinger does not support [streaming services](https://www.hostinger.com/support/1583684-is-streaming-supported-at-hostinger/) on web hosting, only media embedded in a site, and its terms do not allow using the plan as file storage for other sites. Keep only running advertisements there, as short files.

A deployment [replaces everything](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) in the site's own folder, so files uploaded there by hand disappear. Two places survive:

1. A small separate site on the same plan, for example `media.nextnews.online`, filled through File Manager. No deployment per advertisement. Needs a DNS record, which the owner approves.
2. `public/ads/` in this repository. Works today, but every file needs a deployment and the repository is public.

File advice for advertisers: MP4 with H.264 video, 16:9, 1280 × 720, 10 to 20 seconds, no sound track, "fast start", 2 MB or less.

```
ffmpeg -i input.mov -an -vf scale=1280:-2 -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p -movflags +faststart ad.mp4
```

An advertiser's own https address also works, but then their server sees each reader's address and can change or remove the file at any time.
