<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# bobine

Drop-in media players for React and plain HTML, distributed as a shadcn
registry and as the `bobinejs` package on npm. `app/page.tsx` is the landing
page. The docs are five pages under `app/docs/` (Getting started, Guides,
Reference, Examples, Changelog) sharing `app/docs/layout.tsx`.

This file is the one source of project rules for every coding agent.
`CLAUDE.md` only imports it, so edit the rules here and nowhere else. The
block above is managed by `next dev`; leave it as it is.

## Stack declaration

| Parameter | Value |
| --- | --- |
| Package manager | pnpm |
| Framework | Next.js 16, App Router |
| Components | Base UI primitives, shadcn registry format |
| Icons | Phosphor (`@phosphor-icons/react`), `*Icon`-suffixed imports. Server components import from `@phosphor-icons/react/dist/ssr`. Brand marks come from svgl.app into `public/brands/` |
| Fonts | Inter (body), Geist Mono (code), Instrument Serif italic (one hero word only) |
| Theme | Light and dark, following `prefers-color-scheme`, overridable with `.light` / `.dark` on `html` |
| Type scale | `text-display` (landing hero only) / `text-title` / `text-body` / `text-action` / `text-meta` / `text-code` |
| Page width | `CONTENT_WIDTH` in `lib/constants.ts` |
| Focus pattern | `focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none` |
| Class helper | `cn()` from `lib/utils.ts` |

## Directories

```
app/                 landing (`/`), docs (`/docs`, `/docs/guides`, `/docs/reference`, `/docs/examples`, `/docs/changelog`), root layout, icons, the one stylesheet
components/ui/       registry components: the React adapter. These ship to consumers.
components/site/     docs-page chrome. Never shipped.
lib/                 the framework-free core (shipped): `media-store`, `media-behaviors`, `media-labels`, `media-group`, `media-icons`, `media-element` and `media-hls`. Plus site helpers and page content
styles/              the player CSS (shipped): `bobine.css`, `themes/shadcn.css` and `tailwind.css`. Plain CSS, no Tailwind classes, no reset
fixtures/            install fixtures: a static page, React 18 + Vite, React 19 + Next.js and an npm workspace capped at React 18. `pnpm fixtures` packs the package, installs it into a temp copy of each, runs `npm ci`, builds and checks it in Chromium. Not linted or typechecked with the site
hooks/               React hooks for the site (`useCopy`, `useIsApple`). Never shipped; the players' hooks stay in `components/ui/media.tsx`
proxy.ts             serves markdown at / and /docs for Accept: text/markdown
packages/bobine/       the npm package build
skills/bobine/         the agent skill, installed with `npx skills add SanyamPunia/bobine`. Update it when the API changes
public/brands/       third-party marks from svgl.app: OpenAI and Claude (page actions), TypeScript, CSS and Bash (code block labels), GitHub (header)
public/team/         author avatars for the footer credit, 96px JPEGs cropped to the face
public/media/        demo video, captions and audio
.github/workflows/   CI: `pnpm check`, the package build and `pnpm fixtures` on every push and pull request
.github/assets/      README screenshots, taken from the landing page players at 2x and saved as WebP. The root README loads them by relative path, which works while the repo is private. The npm README has no images, because npm needs absolute URLs and raw.githubusercontent.com returns 404 for a private repo. Retake them when the controls change
```

## Architecture

The player is one design with two renderings over one core.

- `lib/media-behaviors.ts` holds every interaction as a controller:
  `createXController(store, getOptions, getLabels)` returns native-event
  `handlers` and `attach(el)`. It never imports React.
- `components/ui/media.tsx` renders the parts and calls the controllers from
  its own handlers, after the caller's, through `chain()`. It renders the
  state attributes itself, so they are in the server HTML.
- `lib/media-element.ts` builds the same parts as DOM for `<bobine-video>`
  and `<bobine-audio>`, wires the controllers with `bind()`, and turns on
  `writeState`. It appends its parts after the page's media element and never
  moves the page's children.
- `tests/parity.test.tsx` compares the two renderings. A change to the markup
  of one goes into the other in the same commit.
- Both read `bobine-*` classes from `styles/bobine.css`. The site imports it
  into `layer(bobine)` in `app/globals.css`, the way a Tailwind host does.
- The npm package has one entry per audience: `.` (core), `./element`,
  `./react` and `./hls`. Only `dist/react.js` gets `"use client"`. React and
  hls.js are optional peers.

## Checks

`pnpm check` runs typecheck, lint, test and build. Run it before every push.
CI runs it on every push and pull request, then builds the npm package
(`pnpm package:build`, which also runs publint and attw) and runs
`pnpm fixtures`.

Lint uses `eslint-config-next`, the config that `create-next-app` gives new
projects. The registry files land in those projects, so they must pass it with
no disable comments: a user's `pnpm lint` fails on any error in them.

## Code comments

Follow these roughly in every TS, TSX and CSS file:

- Always `/* */`, never `//`. In JSX that is `{/* */}`.
- `/** */` only for multi-line comments; a single-line comment stays `/* */`.
- Max 80 characters per comment line. Wrap anything longer.
- A blank line before every comment, except where it opens a block or file.

```tsx
const swap = "transition-[opacity,scale,filter] duration-300"

/* the check replaces the copy icon in the same grid cell */
const cell = "grid *:col-start-1 *:row-start-1"

/**
 * One of two icons that cross-fade on a state change. Reduced motion keeps
 * the fade and drops the scale and blur.
 */
export function swapIcon(shown: boolean) {
```

## Color

The site and the players use separate tokens.

- **Site tokens** (`bg`, `surface`, `fill`, `fill-hover`, `stroke-soft`,
  `stroke`, `stroke-strong`, `text-primary`, `text-secondary`, `text-muted`)
  live in `app/globals.css` and are for `components/site/` and `app/`. Each
  has a light and a dark value.
- **Player tokens** are the `--bobine-*` custom properties in
  `styles/bobine.css`. Each resolves once, on `[data-bobine]`, into a private
  `--_bobine-*` property: `var(--bobine-x, var(--bobine-theme-x, default))`.
  A host sets `--bobine-*`. A theme file sets `--bobine-theme-*`. The parts
  read only the private properties. Registry code never uses a site token or
  a shadcn token directly.
- `styles/themes/shadcn.css` maps the theme tokens onto shadcn names
  (`card`, `muted-foreground`, `border`, `primary`, `radius`). The site
  imports it, and its shadcn names point at site tokens, so the players match
  the page. That alias block is declared on `:root`, `.light` and `.dark`
  alike, because a `var()` resolves where it is declared. A `.dark` or
  `.light` wrapper then re-themes what is inside it.

The players draw with tokens only, never `dark:` or a fixed colour, so a
theme wrapper changes every part of them. The defaults use `light-dark()`
inside `@supports`, so they follow the host's `color-scheme`. Do not add a
prop with fixed colours: it would drop the user's own palette.

The `dark:` variant follows the same switch as the tokens: `.dark` on `html`,
or the system preference unless `html` is `.light`. Keep the two in step.

`--shadow-frame` draws demo stages, code blocks and `kbd` chips. Its edge is
the `stroke` token, so it matches every border in both themes.

## Type scale

The named sizes are registered with `tailwind-merge` in `lib/utils.ts`.
Without that, `cn("text-meta text-text-muted")` drops `text-meta`, because
tailwind-merge reads it as a colour. Add a new size in both places.

## Docs page

- Every section renders through `components/site/section.tsx`. `PageRail`
  builds "On this page" from the rendered `main section[id]` elements, so a
  section built another way is missing from the rail.
- Live examples sit in `Demo`. `bleed` makes a bezel for a full-width player.
- Absolute URLs come from `SITE_URL` in `lib/site.ts`, fixed at build time.
  Never read the request host in a page: it makes the page dynamic, which
  disables prefetch and makes every click wait on a server render.
- Every page's `<main>` carries `id="content"`. The root layout's "Skip to
  content" link targets it, past the header and the docs sidebar.
- `SiteHeader` takes `current`, the href of the page rendering it, to mark
  the active link.
- `CodeBlock` highlights with `sugar-high` on the server. Shell commands
  (`prompt`) skip the highlighter.

## Touch

The players are tested against a phone's touch sequence: tap plays, the
controls stay up after the finger lifts, they sleep after `idleTimeout`, a tap
while playing only reveals them, and the next tap pauses.

- The root controller hides the controls on `pointerleave` for a mouse only. A finger
  lifting fires `pointerleave` too, and hiding on it flashed the controls off
  after every tap.
- Hovering the control bar keeps it awake only where `(hover: hover)` matches,
  because `:hover` sticks to the last tapped control on touch.
- The root sets `touch-action: manipulation`, no tap highlight and no
  long-press callout, so apps that never set these globally still get them.
  Control buttons get a 36px hit area on `(pointer: coarse)` without changing
  size.
- Volume sliders show for `(pointer: fine)` only: phones use hardware buttons,
  and iOS ignores volume set from the page.
- The seek and volume sliders track the finger 1:1: the fill is a direct
  `transform` write with no transition, and touch moves never set state. They are value sliders, so no momentum, spring or rubber-band.
- Every drag ends on `pointercancel` as well as `pointerup`. The system can
  take a touch away mid-drag, and the seek bar used to stay paused with its
  fill frozen.
- The seek bar has a 44px-tall hit area on `(pointer: coarse)`, and its
  track thickens while pressed (`:active`), the only grab feedback touch has.
- No haptics. iOS Safari has no vibration API, and Android's
  `navigator.vibrate` is a buzz, not a tap, so it would feel worse than none.
- Any text input is 16px on `(pointer: coarse)`, or iOS zooms the page into
  it.
- The player clips its children, so the settings panel caps its height to
  the space above its trigger and scrolls. Its scrollbar is hidden, so the
  list inside it fades at the bottom while more options sit below. The fade
  is the distance left to scroll, capped at 24px, so it shrinks with the
  scroll. It masks the inner list, never the panel, so the panel's edge and
  background stay whole.

## Player layout

- Sizes inside the video player follow the player (the `bobine-player`
  container), not the viewport, because the same player sits in a page, a
  card and a sidebar. Caption text steps up with the player width, and the
  time label hides below 20rem so the seek bar keeps its room.
- The control bars, `MediaTime` and the rate button are `dir="ltr"`, because
  the seek math reads from the left edge. Cues, titles, descriptions and track
  labels are `dir="auto"`, so each follows its own text.
- Every time in one player has the same fields: `formatTime` takes the
  duration as its second argument, so `0:00:05` sits beside `10:00:01`.

## Social metadata

Every page builds its metadata with `pageMetadata()` in `lib/metadata.ts`:
title, description, canonical URL, Open Graph and the X card. Next merges
metadata shallowly, so a page that set `openGraph` by hand would drop the
site name and the image. The root layout sets `metadataBase` from `SITE_URL`,
which turns the relative canonical, og:url and image paths into absolute
`https://bobine.fyi` URLs. Production needs `NEXT_PUBLIC_SITE_URL` set, or
they resolve to the Vercel domain.

The social card is `public/og.jpg` (1200 by 630, under X's 5MB limit), set on
every page by the helper. It is not an `opengraph-image` file, because a page
that sets its own `openGraph` loses an image inherited from a parent segment.
It is deliberately minimal: the real paused player on the dark ground, with
the orb, the wordmark and one muted line centred in its frame and the control
bar at the bottom. Re-render it from the live player when the mark, that line
or the controls change.

## Icon

`app/icon.svg` is the mark: a soft gradient orb. It is the favicon through the
App Router file convention, and `SiteHeader` renders it from `/icon.svg`. Its
colours are fixed in the SVG, because a favicon has no theme. They are pastel
so the orb reads on both grounds.

`app/apple-icon.png` is a 180px render of the same SVG on a light ground,
because iOS fills transparent pixels with black. Re-render it whenever the SVG
changes.

## Content source

`lib/docs.ts`, `lib/landing.ts` and `lib/examples.ts` hold every word and
snippet the pages show. The pages render them, and `lib/markdown.ts` turns the same data into
markdown. Edit copy there, never inline in a page, or the HTML and the
markdown drift apart. Only the live demos exist in the pages alone.

`/docs/changelog` is the exception: `lib/changelog.ts` reads `CHANGELOG.md`
at build time and parses it, and `/docs/changelog.md` serves the file as it
is. Edit release notes in `CHANGELOG.md` only. The parser covers headings,
paragraphs, `-` lists, pipe tables, inline code and links. Text between a
`##` version and its first `###` must be plain paragraphs, because it
renders as the section description. The build fails otherwise.

Releases render as rows in one card (`components/site/changelog-view.tsx`),
not through `Section`, and the page has no "On this page" rail
(`DocsMain rail={false}`). Each row is a `section[id]` with its version in an
`h2`, so a hash link still lands on it. Each row head shows the version and a
count per group on one line (the counts wrap under the version on phones),
then the intro, in the same place open and closed. A closed
release with no intro also shows its first change on one line, last in the
head. Opening replaces that line with the full notes, so nothing above moves
and the truncated line never shows beside the notes. The whole row head toggles it:
the trigger's `after:` box covers the head. The badge compares each version
with `packages/bobine/package.json`: equal is Latest, higher is Unreleased.
The newest release starts open and every other row starts closed. A hash
link to a release opens it. Closed notes use `hidden="until-found"`, so find
in page still reaches them.

## Agent readiness

| Path | Serves |
| --- | --- |
| `/llms.txt` | Index per llmstxt.org: when to use bobine, then every doc and registry link |
| `/llms-full.txt` | The full docs as one file |
| `/docs.md`, `/index.md`, `/docs/examples.md`, `/docs/changelog.md` | Markdown copies of the pages, `noindex` |
| `/sitemap.xml`, `/robots.txt` | Generated from `app/sitemap.ts` and `app/robots.ts` |

- `proxy.ts` rewrites `/`, the docs pages and `/docs/examples` to their markdown
  copy when the request sends `Accept: text/markdown`. The HTML responses
  cannot carry `Vary: Accept`, because Next replaces Vary on App Router pages.
- Absolute URLs use `SITE_URL` (see Docs page above). Set
  `NEXT_PUBLIC_SITE_URL` on the host if the domain is not Vercel's production
  domain.
- The docs title carries `PageActions`, a small split button: "Copy page",
  plus a menu with Copy prompt, View as Markdown, Open in ChatGPT and Open in
  Claude. The landing hero uses `CopyAction` for the agent prompt alone.
- Server pages pass these client components strings only. `CopyAction` takes
  an icon **name**, since a component is a function and cannot cross the
  server/client boundary.

## Motion

- There are no page transitions. Both pages are static and prefetched, so a
  click shows the next page at once, and an animation would only delay it.
- `SketchUnderline` draws two pencil strokes under the hero word on every
  render. The strokes are `text-primary`, so they are white in dark mode.
- Copy buttons morph their label with `torph` through `MorphLabel`, and the
  button width animates to fit. The docs title has its own `max-w-sm` so it
  never re-wraps when the button changes width. Tooltips do not morph,
  because Base UI closes a tooltip when its trigger is clicked.
- Every copy control swaps its icon through `swapIcon()` in
  `components/site/copy-swap-icon.tsx`, so they all animate alike. Press
  feedback is `motion-safe:active:scale-[0.98]`.
- The header logo (`LogoLink`) plays cuelume's `tap` cue on click, and
  only the orb presses in, to `scale-90`. Six clicks less than 600ms apart
  play `success` and send two blurred copies of the orb out as rings.
  cuelume synthesizes the sound with Web Audio, so there is no audio file.
  These are the only sounds on the site.
- The header is sticky on every page, with no border. A
  blurred page-coloured layer behind it runs 24px past its bottom and fades
  out through `mask-b-from-70%`. Three values depend on its height (about
  60px, plus the 24px fade): sections use `scroll-mt-24`, the
  rail's `THRESHOLD` is 112, and popups sit at `z-50` above its `z-20`. Change
  them together.
- `ColumnGuides` (in the root layout) draws hairlines at the column edges from
  `sm` up. The landing title carries faded blueprint rules on each line box,
  pitched with `1lh`. They run past the column, so `body` has
  `overflow-x: clip` (not `hidden`, which would break the sticky header).
- The header shows the version from `packages/bobine/package.json`. Bump it
  there on release. Nothing else stores the version. `PUBLISHING.md` has the
  release steps.

## Docs structure

- `docPages` in `lib/docs.ts` is the page list: href, markdown path, title,
  description and section ids. The sidebar (`DocsNav`), the pager
  (`DocsPager`), the `.md` routes, the proxy map, the sitemap, llms.txt and
  the search index all read it. A new page needs an entry there, its
  `page.tsx`, its `.md` route, and its path in the proxy `matcher`, which Next
  reads at build time and so cannot be derived.
- `DocsNav` takes the left margin and `PageRail` the right, both from the
  `rail` breakpoint. Below it, a bar naming the current page opens the same
  list as a left drawer (Base UI `Dialog`). Both render one `NavLinks`, so
  the two lists cannot drift.
- Once that bar has scrolled fully behind the sticky header,
  `DocsMenuButton` slides in left of the logo and opens the same drawer. It
  is a detached trigger on one `Dialog.createHandle()`, and it reaches the
  header through `SiteHeader`'s `leading` slot, so the header stays a
  server component.
- Code blocks are a double bezel (`fill` tray, `bg` panel with
  `--shadow-well`). The label shows a language mark from `public/brands/`.

## Search

`CommandMenu` (Cmd+K / Ctrl+K, and the header button) uses `cmdk` for
filtering inside Base UI's `Dialog`, not cmdk's built-in Radix dialog, so the
site keeps one dialog system. `searchItems()` in `lib/search.ts` builds the
index on the server from `docPages`, so new sections appear without changes.
The palette is a double bezel like the code blocks: a `fill` tray with an
inset panel (`--shadow-well`), lifted by `--shadow-overlay`, with framed icon
tiles and a key hint strip in the tray. The filter is word matching, not cmdk's fuzzy default: pages match on their
title only, because a page description names every topic and outranked the
section the reader typed. The backdrop uses the `scrim` token, 30% black in
light and 60% in dark.

Overscroll bounce is off site-wide (`overscroll-behavior: none` on `html`
and `body`).

## Examples page

`/docs/examples` has a playground and recipes. It lives under the docs
layout, so the layout supplies its header, sidebar and footer. Its words and
snippets live in `lib/examples.ts`, which the page, `/docs/examples.md`,
llms.txt and search all
read, so a new recipe needs an entry there and its live player in the page.
Each recipe is one card: the live player on top and its code below, split by
a single border and the change of tone. `Demo` rounds only its top corners
and `CodeBlock` only its bottom ones (`components/site/recipe-card.ts`). The
card must not clip them: a player's volume popover rises past the card's top
edge. The playground (`components/site/playground.tsx`) builds its code from the
same toggles it renders, so the two cannot disagree.

The header holds Docs, search and a GitHub icon, nothing else. Examples is a
docs page, reached from the sidebar and search. Registry is in the sidebar
and search, npm only in search.
Below `sm` the version pill and the divider hide, and the search trigger
becomes a 32px circle, so a phone shows the logo, Docs, search and GitHub. Decorative lines (column guides, title rules, header divider)
are all off below `sm`. Anything hidden on phones must stay
reachable through search.

The docs sidebar lists Examples in the Docs group, after Reference
(`docExtras` in `lib/docs.ts`). The pager walks `docsReadingOrder`, which is
`docPages` then `docExtras`, so Reference links on to Examples. A "Resources" group closes the sidebar: `registry.json`,
`llms.txt` and `llms-full.txt`, which open in a new tab. The footer holds
only the credit and the licence. The landing page has no sidebar, so all
three files are also in search.
