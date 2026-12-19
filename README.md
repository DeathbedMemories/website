# Deathbed Memories — Website

Live site: https://deathbedmemories.ca (also https://deathbedmemories.github.io/website/)
Repo: github.com/DeathbedMemories/website

A static HTML/CSS/JS site (no build step, no backend) built for editing
directly on GitHub's web interface. Every file can be opened, edited,
and committed from an iPad in Safari. No local dev environment needed.

Brand: dark `#1C1C1A`, cream `#F5EDD6`, terracotta `#C85C38`, forest
`#4A7C59`, yellow `#D4A843`. Headings in Georgia, body text in Inter.
Contact email: dbmems@proton.me. Forms use Formspree (ID `mgaezpkg`).

---

## Folder map

| Folder / file | What lives there |
|---|---|
| `*.html` | One file per page (see the page inventory below) |
| `css/style.css` | All site styling |
| `js/` | `main.js`, `reveal.js`, `blog.js` (diary + audio player), `photos.js` (photography page + enlarge viewer), `social.js`, `hat-swatches.js` |
| `data/` | `posts.json` (diary), `photos.json` (photography), `products.json`, `social.json` |
| `images/blog/` | Every diary post's photos |
| `images/photography/` | Photography page photos and their watermarked `-large` versions |
| `images/shop/`, `images/backgrounds/`, `images/about/` | Shop photos, section background photos, About page photos |
| `files/` | Downloadable PDFs (see the PDF table below) |

---

## Page inventory

| Page | In the nav? | Purpose |
|---|---|---|
| `index.html` | Yes | Homepage |
| `services.html` | Yes | Itinerary planning tiers, booking add-on, travel host, consult form |
| `shop.html` | Yes | "No Gracias" cap, colour swatches, purchase-request form |
| `blog.html` | Yes | "Diary" — personal travel posts |
| `photography.html` | Yes | Print sales gallery, with click-to-enlarge watermarked photos |
| `contact.html` | Yes | General contact form, with `?topic=` prefill support |
| `process.html` | Footer only | Process & Terms (payment, cancellation, legal) |
| `about.html` | **Not linked** | Hidden About/CV/portfolio page for job applications |
| `tours.html` | **Not linked** | Cannabis walking tours (hidden/future) |
| `marketing.html` | **Not linked** | Digital marketing services (hidden/future) |
| `css-editor.html`, `editor.html` | N/A | Your own design/content editing tools, not for visitors |

To add a page to the menu, put `<li><a href="page.html">Label</a></li>`
in the `.nav-links` list in the header of **every** page, and usually in
the footer "Site" list too. The page you're on gets `class="active"` on
its own link.

---

## The homepage (`index.html`)

- **Numbered trail bar** under the hero: 1 Do it yourself, 2 Tips,
  3 Follow along, 4 Services, 5 Shop, 6 Diary, 7 Photography. To add a
  stop, copy a `<a class="trail-stop">` line with its `<span class="num">`
  and the `<span class="trail-connector">···</span>` before it.
- **Follow along** section has TikTok, Instagram and YouTube buttons.
  The YouTube address is `youtube.com/@deathbed.memoriess` (two s's — that
  is the working one).
- **The homepage footer intentionally has no social links** (the buttons
  above replace them). Every other page keeps the TikTok / Instagram /
  YouTube links in its footer.
- The Google Analytics snippet sits at the top of `<head>`.

---

## The Diary (blog system)

**Files involved:** `blog.html`, `js/blog.js`, `data/posts.json`, and each
post's photos in `images/blog/`.

### Adding a new post
Add a new object to the **top** of the array in `data/posts.json`
(newest first):

```json
{
  "slug": "unique-url-safe-id",
  "title": "Main title",
  "subtitle": "Second line / tagline",
  "date": "YYYY-MM-DD",
  "location": "City, Country",
  "image": "images/blog/hero-photo.jpg",
  "content": "<img class=\"post-hero\" ...> ... full HTML ..."
}
```

- `slug` must be unique. It ties the post to its comment thread, so
  **never change the slug of a published post** (you would lose its comments).
- `image` is the thumbnail in the collapsed list. By convention it is
  the same photo as the banner at the top of the post.
- `content` is raw HTML. The standard post layout, in order:
  1. `<img class="post-hero" ...>` — the landscape banner photo.
  2. An italic opening `<h3>` line, then the story paragraphs.
  3. `<div class="diary-block"><h3>Feelings check</h3>...</div>` — the green
     feelings section.
  4. `<div class="post-gallery">` with 4 portrait photos (2×2 grid).
  5. Review sections: a `<div class="section-head">` (eyebrow such as
     "on the trail" or "where I stayed", an `<h2>` like "Trail review", and a
     one-line summary) followed by a `<div class="review-grid">` of
     `.review-item` blocks (`<h5>` label + `<p>`).
  6. `<div class="diary-block"><h3>Balanced reflections</h3>` containing a
     `<div class="joy-pain-grid">` with two columns headed **Highs** and
     **Lows** (each a `<ul>`).
  - Post 1 is the exception: it uses `<div class="journal-gallery">`
    (handwritten journal photos as polaroids) and has no reflections box.

**Important:** never put `class="reveal"` on anything inside a post's
`content`. `reveal.js` only watches elements that exist when the page first
loads, and post content loads when tapped, so those elements would stay
invisible forever.

### Photo specs for posts
1 landscape banner (about 1.4:1) and 4 portrait photos (3:4). Resize so
the long edge is at most 1600 px, save as JPEG (quality about 80), and
strip location data. Use lowercase filenames ending in `.jpg`.

### Quick way to add a post
Send the text and photos in one message and ask for the next post. You get
back an updated `posts.json` (all posts) and a small zip of that post's
photos. Upload the zip's photos into `images/blog/`, and upload
`posts.json` into `data/` using **Upload files** — see the workflow
reminders below for why not to paste it.

### Comments
Powered by **Giscus** (free, uses GitHub Discussions, no tracking). Each
post gets its own thread, matched by its `slug`. The repo and category
IDs are already set in `js/blog.js`. Nothing to configure per post.

### Audio reader
Every expanded post has a "Listen to this post" player that uses the
browser's built-in text-to-speech (Web Speech API): no cost, no account.
It does these things:

- Reads the title and subtitle, then the headings, paragraphs and list
  items in order.
- **Pauses:** short at a comma break, longer at a sentence, longest at a
  paragraph or heading. A **Pauses** control (Tight / Natural / Relaxed)
  stretches them; Relaxed also adds more comma breaks.
- **Speeds:** 0.75×, 1×, 1.25×, 1.5×, 2×.
- **Voice list:** English voices only, best-sounding first (marked ★);
  novelty voices sort last. Voices come from the visitor's device, so they
  differ from person to person.
- **Follow along:** the paragraph being read is highlighted and the page
  scrolls to keep it in view (it backs off if the visitor scrolls by hand).
- Back / forward buttons skip by paragraph.
- Speed, pause length and voice are remembered on the visitor's device.
- Text is prepared for speech: "5–10" is read "5 to 10", "km" becomes
  "kilometres", dashes and brackets become comma pauses.

All of this is inside `js/blog.js` (it adds its own styling). To change how
long the pauses are, edit the `GAPS` and `PAUSE_PRESETS` lists near the top
of the audio section in that file.

Planned for later: recorded MP3 audio per post, made with Google Cloud
Text-to-Speech. The player would use `audio/<slug>.mp3` when it exists
and fall back to the browser voice otherwise.

---

## Photography / Prints page

**Files involved:** `photography.html`, `js/photos.js`, `data/photos.json`,
and images in `images/photography/`.

**Everything must be uploaded for this page to work:** `photography.html`,
`js/photos.js`, `data/photos.json`, every image named in `photos.json`
(plus each one's `-large` version), and the gallery CSS in `style.css`.
If one piece is missing the gallery quietly fails to load.

### How it works
- `photos.js` reads `data/photos.json`, builds one card per photo, and
  fills the "which photo?" dropdown (`#print-photo-choice`) in the print
  order form with the photo titles.
- **Tap a photo** to open a larger, watermarked version. It has previous /
  next arrows (also swipe and the arrow keys) and an **Order a print of this
  photo** button that jumps to the order form with that photo already
  chosen.

### Adding a new photo
1. Add an entry to `data/photos.json`:
   ```json
   { "id": "lone-palm", "title": "Lone Palm", "location": "Where it was taken", "image": "images/photography/lone-palm.jpg" }
   ```
2. Upload the normal photo to `images/photography/` under the same name.
3. Upload a **watermarked large version** named like the photo with
   `-large` before `.jpg` (for the example: `lone-palm-large.jpg`, long
   edge about 1800 px). The viewer finds it automatically. If it is missing,
   the viewer falls back to the normal photo. An optional `"large"` field
   in the JSON can point at a different file.
4. Keep every `title` **unique** (the order dropdown uses titles).

Naming rule used on this site: the filename is the title in lowercase with
dashes, so a filename always matches what the photo shows.

### Print pricing
Stated directly in `photography.html`: 8×10 ($35 CAD), 11×14 ($55 CAD),
16×20 ($85 CAD), custom sizes/framing on request. Orders go through the
contact form (`?topic=print`), not an automated checkout. You follow up
personally with a quote and payment link.

### Theft protection — what this actually does
- Right-click saving, drag-and-drop and the iPhone/iPad long-press "Save
  Image" menu are blocked on the gallery and the enlarged viewer.
- The enlarged versions carry a tiled "© DEATHBED MEMORIES" watermark plus
  a corner credit.
- The small grid photos are **not** watermarked, and nothing on a website
  can stop a screenshot or someone using browser developer tools. The
  watermark on the large versions is the real deterrent.

---

## The About / CV page (`about.html`)

Hidden from navigation on purpose: it is reachable only by direct link, for
sending to prospective employers. It has the résumé content (experience
timeline, education, stats strip), a "How to work with me" section, and a
"Get in touch" button linking to `contact.html?topic=hire`. The downloadable
résumé on this page is `files/resume.pdf`; replace that file (same name)
whenever you update it.

The circular portrait photo at the top uses the `.portrait-overlap` CSS class
to straddle the hero and the section below it.

---

## Background photos (`has-bg-photo`)

Any `<section>` can get a full-width background photo with a dark overlay
for text readability:
```html
<section class="has-bg-photo" style="background-image:url('images/photography/some-photo.jpg')">
```
Works with any photo already in the repo (`images/backgrounds/`,
`images/photography/`, `images/blog/`).

---

## Downloadable PDFs (all in `files/`)

| File | Linked from |
|---|---|
| `5-tips-travel-booking.pdf` | Homepage "More to help you get started" |
| `5-packing-tips.pdf` | Homepage (the original, simpler guide) |
| `personal-item-packing-guide.pdf` | Homepage "Full Packing Checklist" (interactive, with real tick-boxes; open it in a PDF app, not the browser) and the first Diary post |
| `resume.pdf` | About page |
| `Amanda_Kohler_Resume_One_Page.pdf` | One-page colour résumé with photo collage. Link it with: `<a href="files/Amanda_Kohler_Resume_One_Page.pdf" target="_blank" rel="noopener">Download my résumé</a>` |

---

## Email & domain

The custom domain is connected through the `CNAME` file in the repo root
(DNS is on Cloudflare). Email for `@deathbedmemories.ca` (MX / SPF / DKIM /
DMARC) is a separate task that is **not done yet**.

## Google Analytics
Measurement ID `G-LZJ85S4954`. GitHub Pages has no shared layout, so the
snippet has to be pasted into the `<head>` of **each** HTML page. It is on
`index.html` and `photography.html`; paste it into the other pages' `<head>`
whenever you can.

---

## Known open items
- Google Analytics snippet still to be added to the remaining pages.
- Footer redesign: social links first, then site links, then the email.
- `contact.html?topic=hire` needs its own prefilled message.
- Process & Terms (`process.html`) needs expanding.
- `blog.html` needs a `has-bg-photo` hero like the other pages.
- `css-editor.html`: the preview panel should stay in view while scrolling
  (sticky preview fix).
- Email setup for `@deathbedmemories.ca` (see above).
- Photo locations on `photography.html` are best guesses; correct them in
  `data/photos.json`.
- Diary post dates other than the Huaraz and Misti ones are estimates.
- Recorded audio for the diary (see Audio reader).
- Translating the site (the free Google Website Translator widget was due
  to retire on 1 Oct 2026; options are browser translate, a third-party
  widget, or pre-translated posts with a language toggle).
- `about.html` wording is a first draft; `tours.html` and `marketing.html`
  remain hidden and unfinished.

---

## Workflow reminders (iPad / GitHub web only)
- Edit a file on github.com: open it, tap the pencil icon, change it, then
  **Commit changes** (directly to `main`).
- New code files: **Add file → Create new file**. Images, PDFs and big JSON
  files: **Add file → Upload files** (uploading a file with the same name
  replaces the old one).
- **Never paste a large JSON file** (like `posts.json`) into the editor on
  the iPad. Pasting can be cut off or doubled and the whole diary stops
  showing. Upload the file instead.
- To upload a zip of photos: unzip it in the Files app first, then upload
  the photos from inside the folder.
- **Deleting a file:** open the repo, change `github.com` to `github.dev`
  in the address bar, press and hold the file and choose Delete, then commit
  from the Source Control tab. Or open
  `github.com/deathbedmemories/website/delete/main/<path-to-file>`.
- File names are case-sensitive on GitHub Pages. `.jpg` and `.jpeg` are
  different, and `Photo.jpg` is not `photo.jpg`. Double-check names match
  exactly what the HTML or JSON references.
- Changes take a minute or two to appear. If an old version still shows,
  refresh the page (phones cache scripts and images).
- There is no live preview before committing, so for big changes ask for
  the finished file, check it, and then upload it.
