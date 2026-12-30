# Privacy

This page lists what the viewer at [planumatlas.com](https://planumatlas.com/) keeps in the browser, and which other servers it contacts. The [Claude connector](connector-privacy.md) has a page of its own.

## Files and tables

Scans, subject folders, FreeSurfer licences and statistical maps are read and processed in the browser. Planum does not upload them. The same holds for a pasted table of peaks.

A link to a view contains the settings of the view, including an open coordinate and the position and radius of a simulated lesion. It contains no file, and it does not reopen a scan or a map opened from a file.

## What the browser keeps

| Stored data | When | Removal |
| :--- | :--- | :--- |
| Theme, language, keyboard shortcuts, and which hints and tours were seen | When they are changed or seen | Browser settings |
| Number of GitHub stars of the project, reused for an hour | During a visit | Browser settings |
| The viewer and the atlas files already downloaded, for later visits and offline use | During a visit | Browser settings |
| FreeSurfer licence | When FreeSurfer's check accepts it | **Remove licence** in **Open your scan** |
| Processed anatomy of a user's scan, the whole MRI resampled to 1 mm, and the names of the scan file or folder and of any lesion mask | After **Keep in this browser** | **Remove from this browser** |

Anyone who uses the same browser profile can open a scan kept in it. Deleting the site data of `planumatlas.com` in the settings of the browser removes every item in the table. The viewer sets no cookies.

## Servers contacted

The viewer and the atlas files are served from `planumatlas.com` by GitHub Pages. The viewer also contacts the servers below. As with any web request, each receives the network address of the computer, the type of browser and the address of the site, `https://planumatlas.com/`. The settings of the view follow the `#` in the address of the page, and browsers do not send that part.

| Server | When | What it receives |
| :--- | :--- | :--- |
| `static.cloudflareinsights.com` | At each visit | The request for the script of Cloudflare Web Analytics |
| `cloudflareinsights.com` | At each visit | The report of that script: the address of the page without the settings of the view, the referring site, the browser and operating system with their versions, memory use, loading and response times, and the page elements that were timed |
| `api.github.com` | Once the brain is displayed, at most once an hour | A request for the public record of the project, which gives the number of stars |
| `neurovault.org` | When a NeuroVault image is opened by its number, or by a link that contains one | The number of the image, then a request for its file |
| `feedback.planumatlas.com` | When the feedback form is sent | The message, the link to the view on screen, and the name, email address and device details if the user adds them |

A link that contains a NeuroVault image requests it as soon as the viewer opens. The feedback server, a Cloudflare Worker, sends the message by email to Joshua Duquette, who develops Planum. It counts messages by network address to limit their rate.

## Embedded views

A page that [embeds a view](../features/sharing-and-snapshots.md#embedded-views) loads the viewer in a frame. Cloudflare Web Analytics runs in the frame before the visitor chooses **Load the 3D brain**, and its report then gives the embedding site as the referring site. An embedded view does not contact GitHub and has no feedback form. It downloads the brain and any NeuroVault image only after that choice. It does not keep the viewer for offline use.

## Contact

Questions about this page can be sent to Joshua Duquette at <joshua.duquette.1@ulaval.ca>.
