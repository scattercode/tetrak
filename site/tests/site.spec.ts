import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Smoke tests for the Tetrak site.
 *
 * These check the things a passing Hugo build cannot: that the benchmark table
 * carries the real numbers, that the behaviour attached by script actually
 * attaches, and that the page does not scroll sideways. Every one of them
 * corresponds to something that broke during the migration while the build
 * stayed green.
 */

test("the landing page renders with its branding", async ({ page }) => {
  await page.goto("./");
  // "Tetrak", not "Tetrak OCR": since brief 017 the site is the home of every
  // Tetrak tool and the services, and the OCR tool has its own page at /ocr/.
  await expect(page).toHaveTitle("Tetrak");
  await expect(page.locator(".masthead__name")).toHaveText("Tetrak");
  await expect(page.locator("main h1")).toHaveText("Readable, searchable archives");
});

test("the home page says who we are, what the tools are, and that there are services", async ({ page }) => {
  // The brief's own test of success: a visitor landing on / can tell within a
  // screen what the four products are and that we offer services.
  await page.goto("./");
  const tiles = page.locator(".grid.cards li > p:first-child a");
  await expect(tiles).toHaveCount(4);
  await expect(tiles.nth(0)).toHaveText("Tetrak OCR");
  await expect(tiles.nth(1)).toHaveText("Armenian text recognition");
  await expect(tiles.nth(2)).toHaveText("Transliteration and cross-script search");
  await expect(tiles.nth(3)).toHaveText("sillybos");
  await expect(page.locator('main a[href$="/services/"]').first()).toBeVisible();

  // And the three most recent articles, through the same row the index uses.
  await expect(page.locator(".home-articles .article-row")).toHaveCount(3);
});

test("the products dropdown opens and closes from the keyboard", async ({ page }) => {
  await page.goto("./");
  const group = page.locator(".masthead__group").first();
  const button = group.locator("[data-submenu-toggle]");
  const submenu = group.locator(".masthead__submenu");

  // The parent label is itself a link to the overview, so the dropdown is
  // never the only way to reach the products.
  await expect(group.locator("> a")).toHaveAttribute("href", /\/products\/$/);

  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(submenu).toBeHidden();

  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(submenu).toBeVisible();
  await expect(submenu.locator("a")).toHaveCount(4);
  await expect(submenu.locator("a").first()).toHaveText("Tetrak OCR");
  await expect(submenu.locator("a").last()).toHaveText("sillybos");

  // Tab moves into the list; Escape closes it and hands focus back.
  await page.keyboard.press("Tab");
  await expect(submenu.locator("a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(submenu).toBeHidden();
  await expect(button).toBeFocused();

  // Tabbing out of the group closes it too, so an open menu is never left
  // hanging over the page for a keyboard user who moved on.
  await page.keyboard.press("Enter");
  await expect(submenu).toBeVisible();
  for (let n = 0; n < 5; n++) await page.keyboard.press("Tab");
  await expect(submenu).toBeHidden();
});

test("the phone menu shows the products under Products", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("./");

  const nav = page.locator(".masthead__nav");
  await expect(nav).toBeHidden();
  await page.locator("[data-menu-toggle]").click();
  await expect(nav).toBeVisible();

  // No disclosure on a phone: the four products are simply listed, indented
  // under their parent, which still links to the overview.
  await expect(page.locator("[data-submenu-toggle]")).toBeHidden();
  const products = nav.locator(".masthead__submenu a");
  await expect(products).toHaveCount(4);
  for (const link of await products.all()) await expect(link).toBeVisible();
  await expect(nav.locator('.masthead__group > a[href$="/products/"]')).toBeVisible();
});

test("the security watch renders the advisory record everywhere it is promised", async ({ page, request, baseURL }) => {
  // The rows, the per-advisory pages, the feed and the JSON export all come
  // from one fetch of sillybos's record at build time. A fetch that fails
  // fails the build; this checks that one that succeeded reached the page.
  await page.goto("security/");
  const rows = page.locator("table.watch tbody tr");
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  for (const row of await rows.all()) {
    // A record is keyed by its CVE, or by the GHSA or PYSEC id when no CVE
    // was assigned; the first GHSA-keyed record arrived with sillybos 4.2.0.
    await expect(row.locator("td:nth-child(2) a")).toHaveAttribute(
      "href",
      /\/security\/(cve|ghsa|pysec)-[\w-]+\/$/
    );
    await expect(row.locator(".verdict")).not.toBeEmpty();
  }

  // Newest first. The adapter set the date under the wrong key once, and
  // every page sat at year 1: the table shuffled, the feed went out undated.
  const shown = await rows.locator("td.watch__date").allInnerTexts();
  const dates = shown.map((t) => t.match(/\d{4}-\d{2}-\d{2}/)![0]);
  expect(dates).toEqual([...dates].sort().reverse());

  const json = await (await request.get(new URL("security/index.json", baseURL!).href)).json();
  expect(json.records).toHaveLength(count);
  expect(json.generated).toMatch(/^\d{4}-\d{2}-\d{2}/);

  const feed = await (await request.get(new URL("security/index.xml", baseURL!).href)).text();
  expect((feed.match(/<item>/g) ?? []).length).toBeGreaterThanOrEqual(count);
  expect(feed).not.toContain("0001 00:00:00");

  // The first row's own page carries the verdict and links back to the record.
  await rows.first().locator("td:nth-child(2) a").click();
  await expect(page.locator("main h1")).not.toBeEmpty();
  await expect(page.locator(".verdict").first()).toBeVisible();
  await expect(page.locator('a[href*="scattercode/sillybos"]').first()).toBeVisible();
});

test("every old URL still lands on its page", async ({ request, baseURL }) => {
  // Brief 017 moved the tutorial and the reference under /ocr/. PyPI, the
  // READMEs, the user guide and published articles link to the old paths, so
  // each is kept as an alias: a meta-refresh stub whose target must itself be
  // a real page. Checked with request rather than page.goto, because landing
  // on a stub navigates away underneath anything that runs next.
  const old = [
    ["tutorial/", "/ocr/tutorial/"],
    ["install/", "/ocr/tutorial/"],
    ["reference/", "/ocr/reference/"],
    ["reference/cli/", "/ocr/reference/cli/"],
    ["reference/api/", "/ocr/reference/cli/"],
    ["batch/", "/ocr/reference/cli/"],
    ["reference/corpus/", "/ocr/reference/corpus/"],
    ["evaluation/ocr/corpus/", "/ocr/reference/corpus/"],
    ["research/corpus/", "/ocr/reference/corpus/"],
    ["reference/engines/", "/ocr/reference/engines/"],
    ["backends/", "/ocr/reference/engines/"],
    ["research/backends/", "/ocr/reference/engines/"],
    ["reference/licensing/", "/ocr/reference/licensing/"],
    ["licensing/", "/ocr/reference/licensing/"],
    ["reference/routing/", "/ocr/reference/routing/"],
    ["auto-local/", "/ocr/reference/routing/"],
    ["research/auto-local/", "/ocr/reference/routing/"],
  ];
  const bad: string[] = [];
  for (const [from, to] of old) {
    const stub = await request.get(new URL(from, baseURL!).href);
    if (stub.status() !== 200) { bad.push(`${from}: ${stub.status()}`); continue; }
    const target = (await stub.text()).match(/http-equiv="?refresh"? content="?0; ?url=([^"\s>]+)/i)?.[1];
    if (!target || new URL(target, baseURL!).pathname !== to) { bad.push(`${from} -> ${target ?? "no redirect"}, expected ${to}`); continue; }
    const page = await request.get(new URL(target, baseURL!).href);
    if (page.status() !== 200) bad.push(`${from} -> ${to}: ${page.status()}`);
  }
  expect(bad, `old URLs that no longer land:\n${bad.join("\n")}`).toHaveLength(0);
});

test("every real page has exactly one h1, including the home page", async ({ page, request, baseURL }) => {
  // The home page shipped with no h1 at all: layouts/index.html overrides the
  // `main` block and used to emit only .Content, so it never got the
  // `<h1>{{ .Title }}</h1>` that _default/single.html gives every other page.
  // Nothing hid it and nothing failed -- it was simply absent from the one page
  // most likely to be linked to and indexed.
  // allPages, not a hand-rolled sitemap parse: the sitemap carries production
  // URLs and the helper remaps them onto the local origin. Parsing it here
  // instead is how this suite once ended up reporting on the deployed site.
  const bad: string[] = [];
  for (const url of await allPages(request, baseURL!)) {
    await page.goto(url);
    // Alias stubs are meta-refresh redirects with no content of their own.
    if (await page.locator('meta[http-equiv="refresh"]').count()) continue;
    const n = await page.locator("main h1").count();
    if (n !== 1) bad.push(`${url} has ${n}`);
  }
  expect(bad, `pages without exactly one h1:\n${bad.join("\n")}`).toHaveLength(0);
});

test("the benchmark table is built from the CSV, not transcribed", async ({ page }) => {
  await page.goto("research/");

  const table = page.locator("table.benchmark").first();
  await expect(table).toBeVisible();

  // Every fixture plus the Average row, counted off the CSV itself: the page
  // must follow the data, and a hardcoded count broke when the corpus doubled.
  const csv = readFileSync(join(__dirname, "..", "..", "evaluation", "ocr", "benchmark.csv"), "utf8");
  const rows = csv.trim().split("\n").length - 1;
  await expect(table.locator("tbody tr")).toHaveCount(rows);

  // A value that only exists if the CSV was actually read.
  await expect(table).toContainText("kinema-theater-ad-1920.tif");

  // Claude is marked as a ceiling reference rather than a competitor.
  await expect(page.locator(".benchmark__ref").first()).toBeVisible();
});

test("the walkthrough renders its figures from the CSV, not from prose", async ({ page }) => {
  // The walkthrough carries the same argument as the slide deck, and both read
  // site/data/walkthrough.toml for the prose and evaluation/benchmark.csv for
  // every number. The deck's previous version had the figures typed into its
  // source and disagreed with the harness within a fortnight; this checks the
  // page cannot repeat that.
  await page.goto("research/");

  const csv = readFileSync(join(__dirname, "..", "..", "evaluation", "ocr", "benchmark.csv"), "utf8");
  const header = csv.split("\n")[0].split(",");
  // Five document plates, each with a full set of per-engine figures. The
  // count is derived from the CSV header, like every other count here — a
  // hardcoded 6 broke the day Vision became the eighth backend.
  await expect(page.locator(".wt-plate")).toHaveCount(5);
  const firstScores = page.locator(".wt-scores").first();
  await expect(firstScores.locator(".wt-scores__row")).toHaveCount(header.filter(c => c.endsWith("_chr")).length);

  // Best local is marked, and the ceiling is marked as a ceiling.
  await expect(firstScores.locator(".is-best").first()).toBeVisible();
  await expect(firstScores.locator(".is-ceiling")).toHaveCount(1);
});

test("the walkthrough shows the whole corpus and gives it the full column", async ({ page }) => {
  await page.goto("research/");

  // Nine items, each one a lightbox into its full-size rendition.
  await expect(page.locator(".wt-sheet__item")).toHaveCount(9);

  // `wide: true` collapses the rail track. Without the modifier .page reserves
  // 220px plus the gap for a rail it never renders, and the page sits off
  // centre — which is invisible until you put another page beside it.
  await expect(page.locator("main.page")).toHaveClass(/page--wide/);
  await expect(page.locator(".rail")).toHaveCount(0);
});

test("the seconds view labels its summary row as a total, not an average", async ({ page }) => {
  // The harness writes totals into the Average row's _sec columns. Labelling
  // that row "Average" would publish something false; it caught us once.
  await page.goto("research/in-depth/");
  const seconds = page.locator("table.benchmark").nth(1);
  await expect(seconds.locator(".benchmark__summary")).toContainText("Total seconds");
});

test("search finds pages by body text, not just titles", async ({ page }) => {
  await page.goto("research/");
  await page.locator("[data-search-open]").click();

  const input = page.locator(".search__input");
  await expect(input).toBeFocused();
  await input.fill("triage");

  // "triage" appears below the fold on most of these pages. A title-only or
  // truncated index finds one or two; the full index finds several.
  await expect(page.locator(".search__hit").first()).toBeVisible();
  const hits = await page.locator(".search__hit").count();
  expect(hits).toBeGreaterThan(3);

  await page.keyboard.press("Escape");
  await expect(page.locator(".search")).toBeHidden();
});

test("search still works when the index is slow to arrive", async ({ page }) => {
  // The index is fetched when the modal opens, and results only rendered on an
  // input event. Typing faster than the fetch therefore left "No pages match"
  // on screen for good, since nothing re-rendered once the index landed. It
  // passed locally on an instant fetch and failed in CI, which is the tell for
  // a race rather than a broken feature -- and a reader on a slow connection
  // would have hit it every time.
  await page.route("**/index.json", async route => {
    await new Promise(resolve => setTimeout(resolve, 1200));
    await route.continue();
  });

  await page.goto("research/");
  await page.locator("[data-search-open]").click();
  await page.locator(".search__input").fill("triage");

  await expect(page.locator(".search__hit").first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(".search__empty")).toHaveCount(0);
});

test("the theme toggle flips and persists", async ({ page }) => {
  await page.goto("./");
  const html = page.locator("html");

  await page.locator("[data-theme-toggle]").click();
  const chosen = await html.getAttribute("data-theme");
  expect(chosen).toBeTruthy();

  const stored = await page.evaluate(() => localStorage.getItem("theme"));
  expect(stored).toBe(chosen);

  // And it survives a reload, applied before paint.
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", chosen!);
});

test("the site keeps nothing in the browser but what the privacy notice says", async ({ page, context }) => {
  // The privacy notice makes two claims a reader can check for themselves: no
  // cookies, and nothing stored in the browser except the theme they chose
  // and, if they asked not to be counted, that choice.
  // Both are true by construction today, and both would stay green through a
  // build if someone added an embed or a script that broke them.
  //
  // What this cannot see is Plausible: the snippet is emitted in production
  // only, so it never runs here. That half of the notice rests on Plausible's
  // own data policy, not on this test.
  await page.goto("privacy/");
  await expect(page.locator("main h1")).toHaveText("Privacy notice");
  await expect(page.locator('.footer__links a[href$="/privacy/"]')).toHaveText("Privacy");

  // Use what a reader would use: the search, then the theme toggle.
  await page.locator("[data-search-open]").click();
  await page.locator(".search__input").fill("armenian");
  await expect(page.locator(".search__hit").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("[data-theme-toggle]").click();

  const stored = () => page.evaluate(() => Object.keys(localStorage).sort());
  expect(await stored()).toEqual(["theme"]);

  // The opt-out button. The flag and its value are Plausible's, not ours: its
  // script sends nothing when localStorage.plausible_ignore is "true". A
  // button that wrote anything else would tell the reader they were not
  // counted while they were.
  const status = page.locator("[data-opt-out-status]");
  const toggle = page.locator("[data-opt-out-toggle]");
  await expect(status).toHaveText("Visits from this browser are being counted.");
  await toggle.click();
  await expect(status).toHaveText("Visits from this browser are not being counted.");
  expect(await stored()).toEqual(["plausible_ignore", "theme"]);
  expect(await page.evaluate(() => localStorage.getItem("plausible_ignore"))).toBe("true");

  // It survives moving around the site, and the page says so on return.
  await page.goto("./");
  await page.goto("privacy/");
  await expect(status).toHaveText("Visits from this browser are not being counted.");
  await expect(toggle).toHaveText("Count my visits again");
  await toggle.click();
  await expect(status).toHaveText("Visits from this browser are being counted.");
  expect(await stored()).toEqual(["theme"]);

  expect(await context.cookies(), "the site set a cookie").toHaveLength(0);
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toHaveLength(0);
});

test("copy buttons attach to code blocks", async ({ page }) => {
  await page.goto("ocr/tutorial/");
  await expect(page.locator(".copy-btn").first()).toBeVisible();
});

/**
 * Every page on the site, read from the sitemap Hugo generates, so a page added
 * later is covered without anyone remembering to list it here.
 */
async function allPages(request: APIRequestContext, baseURL: string): Promise<string[]> {
  const xml = await (await request.get(new URL("sitemap.xml", baseURL).href)).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs.length, "sitemap is empty").toBeGreaterThan(10);

  // The sitemap carries production URLs, because that is what a sitemap is for.
  // Visiting them directly would crawl the deployed site over the network and
  // report on that instead of the working tree -- which is exactly what these
  // tests did until a deliberately broken page kept passing. Keep the path,
  // drop the origin.
  const base = new URL(baseURL);
  return locs.map((loc) => {
    const path = new URL(loc).pathname.replace(/^\/+/, "");
    const prefix = base.pathname.replace(/^\/+/, "");
    return new URL(path.startsWith(prefix) ? `/${path}` : `${prefix}${path}`, base.origin).href;
  });
}

test("every image on every page actually loads", async ({ page, request, baseURL }) => {
  // Every page, with a wait for the network to go quiet on each. The security
  // watch took the site past a hundred pages, and the completed backfill past
  // the tripled default of 90 s, so the budget follows the page count: two
  // seconds a page, and never less than the old 90.
  const pages = await allPages(request, baseURL!);
  test.setTimeout(Math.max(90_000, pages.length * 2_000));
  // The migration published a site on which all 19 corpus images were dead
  // links, behind a green build and a green test suite: the markdown still
  // carried mkdocs-relative paths. Parsing the HTML for src attributes is what
  // missed it the first time -- Hugo's minifier strips the quotes, so the
  // pattern found nothing and reported success. Asking the browser whether the
  // bytes arrived cannot be fooled that way.
  const broken: string[] = [];

  for (const url of pages) {
    await page.goto(url);
    // Lazy images below the fold never load in a short viewport, so force them.
    await page.evaluate(() =>
      document.querySelectorAll("img[loading=lazy]").forEach((i) => i.setAttribute("loading", "eager"))
    );
    await page.waitForLoadState("networkidle");

    const bad = await page.evaluate(() =>
      [...document.querySelectorAll("img")]
        // The lightbox overlay holds an empty <img> until something is opened
        // into it. No src is a placeholder, not a broken image.
        .filter((i) => i.getAttribute("src"))
        .filter((i) => !i.complete || i.naturalWidth === 0)
        .map((i) => i.getAttribute("src")!)
    );
    broken.push(...bad.map((src) => `${new URL(url).pathname} -> ${src}`));
  }

  expect(broken, `broken images:\n${broken.join("\n")}`).toHaveLength(0);
});

test("every internal link resolves", async ({ page, request, baseURL }) => {
  // The masthead and footer built their links with `"/path" | relURL`. A
  // leading slash makes Hugo treat the path as already rooted, so it drops the
  // baseURL's /ocr-pipeline/ segment -- every nav link pointed at the domain
  // root and the whole navigation was dead. Nothing failed: the links were
  // well-formed, just aimed at the wrong place. Only following them finds that.
  const seen = new Map<string, number>();
  const bad: string[] = [];

  for (const url of await allPages(request, baseURL!)) {
    await page.goto(url);
    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll("a[href]")]
        .map(a => (a as HTMLAnchorElement).href)
        .filter(h => h.startsWith(location.origin))
    );

    for (const href of new Set(hrefs)) {
      const target = href.split("#")[0];
      if (!seen.has(target)) {
        seen.set(target, (await request.get(target)).status());
      }
      const status = seen.get(target)!;
      if (status >= 400) bad.push(`${new URL(url).pathname} -> ${new URL(target).pathname} (${status})`);
    }
  }

  expect(seen.size, "no internal links found at all").toBeGreaterThan(5);
  expect(bad, `dead links:\n${[...new Set(bad)].join("\n")}`).toHaveLength(0);
});

test("the masthead links into the site, not to the domain root", async ({ page, baseURL }) => {
  // Distinct from the check above because a link to "/" is not dead -- it is a
  // real page, just the wrong one, and served locally it silently resolves.
  // Every masthead link must sit under the baseURL's path.
  //
  // Honest caveat since the move to tetrak.dev: the site now publishes at a
  // root baseURL, so `prefix` is "/" and every absolute link passes. This
  // assertion currently proves only that the masthead has links at all. It is
  // kept rather than deleted because it costs nothing and becomes load-bearing
  // again the moment anything is served from a subdirectory -- but do not read
  // it as live cover for the bug in its name.
  await page.goto("research/");
  const prefix = new URL(baseURL!).pathname;

  const hrefs = await page.evaluate(() =>
    [...document.querySelectorAll(".masthead__nav a, .masthead__brand")]
      .map(a => new URL((a as HTMLAnchorElement).href).pathname)
  );

  expect(hrefs.length, "masthead has no links").toBeGreaterThan(5);
  for (const href of hrefs) {
    expect(href.startsWith(prefix), `${href} is outside ${prefix}`).toBe(true);
  }
});

test("links into the repository point at files that exist", async () => {
  // The internal-link check only follows same-origin URLs, so links out to
  // GitHub go unverified. The content port rewrote `.md` links into Hugo's
  // directory-style form and applied that to absolute github.com URLs too,
  // turning four of them into 404s -- SOURCES.md became SOURCES/.
  //
  // Checked against the filesystem rather than by fetching: it needs no
  // network, cannot flake, and the repository is right here.
  // Two roots now: the site owns content/, but the links point into the
  // repository, which is a level above it since the site moved into site/.
  const siteRoot = join(__dirname, "..");
  const repoRoot = join(siteRoot, "..");
  // The repository IS now scattercode/tetrak. It was held back at
  // ocr-pipeline while the site published under /ocr-pipeline/ on GitHub
  // Pages; moving to tetrak.dev removed that constraint, and the rename
  // followed. GitHub redirects the old URL, which is exactly why this pattern
  // has to track the new name: a stale link would keep working in a browser
  // and quietly stop being checked here.
  const pattern = /https:\/\/github\.com\/scattercode\/tetrak\/blob\/main\/([^)"'|\s]+)/g;
  const bad: string[] = [];

  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(e =>
      e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".md") ? [join(dir, e.name)] : []
    );

  // The repository's own top-level markdown carries these links too --
  // LICENSING.md alone has four, and they are the ones a licence reader
  // follows. Scanning only site/content/ left them unguarded, which the
  // rename to scattercode/tetrak made concrete: every one of them was
  // rewritten and nothing here would have noticed if a path went with it.
  // Top level only, not a recursive walk: the repository root holds
  // node_modules/, public/ and product/, and none of them are ours to check.
  const topLevelDocs = readdirSync(repoRoot, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith(".md"))
    .map(e => join(repoRoot, e.name));

  for (const file of [...walk(join(siteRoot, "content")), ...topLevelDocs]) {
    const body = readFileSync(file, "utf8");
    for (const m of body.matchAll(pattern)) {
      const target = m[1].replace(/[.,)]+$/, "");
      if (!existsSync(join(repoRoot, target))) {
        bad.push(`${relative(repoRoot, file)} -> ${target}`);
      }
    }
  }

  // The pattern above only matches absolute github.com/.../blob/main URLs, so
  // the repo-relative links in the top-level docs went unchecked -- CLAUDE.md
  // pointed at site/content/research/method.md and results.md for two days
  // after those pages were consolidated into one narrative.
  //
  // Top-level docs only. The same syntax inside site/content/ is a *site* link
  // resolved by Hugo against the page's URL, not a path into the repository,
  // and "every internal link resolves" already covers those.
  const relPattern = /\]\((?!https?:|#|mailto:)([^)\s]+\.(?:md|py|ya?ml|toml|txt|json|sh))\)/g;
  for (const file of topLevelDocs) {
    for (const m of readFileSync(file, "utf8").matchAll(relPattern)) {
      const target = m[1];
      const resolved = join(repoRoot, target);

      // A link carrying `..` resolves outside the repository, where something
      // may well exist -- the sibling checkouts share a parent directory. That
      // would pass the existence check while pointing at a file no clone of
      // this repository contains. Escaping the root is itself the defect, so
      // it is reported rather than followed.
      const inside = relative(repoRoot, resolved);
      if (inside.startsWith("..")) {
        bad.push(`${relative(repoRoot, file)} -> ${target} (escapes the repository)`);
        continue;
      }
      if (!existsSync(resolved)) {
        bad.push(`${relative(repoRoot, file)} -> ${target}`);
      }
    }
  }

  expect(bad, `repo links with no file behind them:\n${[...new Set(bad)].join("\n")}`).toHaveLength(0);
});

test("the site does not link into internal product material", async () => {
  // product/ is the internal product-management zone: briefs, research notes,
  // the roadmap, licence audits. The site is public-facing, and a results page
  // linking out to an internal roadmap couples the two -- it also broke the
  // moment product-management/ was renamed to product/.
  //
  // The site may of course be *informed* by that material. It must not cite it.
  const siteRoot = join(__dirname, "..");
  const offenders: string[] = [];

  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(e =>
      e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".md") ? [join(dir, e.name)] : []
    );

  for (const file of walk(join(siteRoot, "content"))) {
    const body = readFileSync(file, "utf8");
    for (const m of body.matchAll(/(?:blob\/main\/|\]\(\s*\.{0,2}\/?)(product(?:-management)?)\//g)) {
      offenders.push(`${relative(siteRoot, file)} -> ${m[1]}/`);
    }
  }

  expect(offenders, `site content citing internal product material:\n${[...new Set(offenders)].join("\n")}`)
    .toHaveLength(0);
});

test("an included file does not put its own title on the page as well", async ({ page }) => {
  // LICENSING.md is a standalone document at the repository root and carries its
  // own "# Licensing" for the benefit of anyone reading it on GitHub. The page
  // template already renders a title from front matter, so including the file
  // whole produced two h1s saying the same thing. The build stayed green
  // throughout, which is why this is a test rather than a code comment.
  await page.goto("ocr/reference/licensing/");
  await expect(page.locator("main h1")).toHaveCount(1);

  // The rest of the file still has to arrive: stripping too much would leave a
  // page that passes the count above and says nothing.
  //
  // A floor rather than an exact count. LICENSING.md gains a section whenever
  // the project takes on material with its own terms -- the Armenian model
  // added one -- and pinning the exact number turned each of those into a
  // failing build on main that had nothing to do with the change. Duplication,
  // which is what this test exists to catch, is already covered by the h1
  // count above.
  expect(await page.locator("main h2").count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator("main")).toContainText("three kinds of material");
});

test("deep links land on a heading that exists, not just a page that does", async ({ page, request, baseURL }) => {
  // "every internal link resolves" strips the fragment -- `href.split("#")[0]`
  // -- so it proves the page exists and says nothing about the heading. When
  // the research narrative moved to /research/in-depth/ that left twelve links
  // pointing at anchors on a page that no longer had them, with a green build
  // and a green suite. This checks the other half.
  const pages = await allPages(request, baseURL!);
  const idsFor = new Map<string, Set<string>>();
  const bad: string[] = [];

  for (const url of pages) {
    await page.goto(url);
    if (await page.locator('meta[http-equiv="refresh"]').count()) continue;

    const links = await page.locator('main a[href*="#"]').evaluateAll(as =>
      as.map(a => (a as HTMLAnchorElement).href).filter(h => h.includes("#")));

    for (const href of links) {
      const u = new URL(href);
      if (u.origin !== new URL(baseURL!).origin || !u.hash || u.hash === "#") continue;
      const key = u.origin + u.pathname;
      if (!idsFor.has(key)) {
        const p2 = await request.get(key);
        const html = await p2.text();
        idsFor.set(key, new Set([...html.matchAll(/\bid=(?:"([^"]+)"|([^\s>]+))/g)].map(m => m[1] ?? m[2])));
      }
      const id = decodeURIComponent(u.hash.slice(1));
      if (!idsFor.get(key)!.has(id)) bad.push(`${new URL(url).pathname} -> ${u.pathname}#${id}`);
    }
  }
  expect([...new Set(bad)], `links to headings that do not exist:\n${[...new Set(bad)].join("\n")}`).toHaveLength(0);
});

test("no mkdocs markup leaks into the rendered text", async ({ page, request, baseURL }) => {
  // attr_list and md_in_html are mkdocs-material extensions. Hugo renders the
  // markdown and then prints the attribute list as visible text, so `{
  // loading=lazy }` and `{ .glightbox ... }` appeared in the prose on two
  // pages. Nothing about that fails a build -- it is valid markdown producing
  // wrong output -- so it needs checking against what a reader sees.
  const offenders: string[] = [];

  for (const url of await allPages(request, baseURL!)) {
    await page.goto(url);
    const text = await page.locator("body").innerText();
    for (const pattern of ["{ loading=", "{ .glightbox", "glightbox", "data-type=\"image\"", " markdown>"]) {
      if (text.includes(pattern)) offenders.push(`${new URL(url).pathname}: ${pattern}`);
    }
  }

  expect(offenders, `leaked markup:\n${offenders.join("\n")}`).toHaveLength(0);
});

test("the lightbox opens a corpus scan, takes focus, and closes again", async ({ page }) => {
  await page.goto("ocr/reference/corpus/");

  await page.locator("[data-lightbox]").first().click();
  const overlay = page.locator(".lightbox-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay.locator("img")).toBeVisible();
  // The caption carries the provenance, which is the reason for enlarging it.
  await expect(overlay.locator(".lightbox-overlay__caption")).not.toBeEmpty();

  // Focus must move into the dialog. A plain <div> is not focusable, so calling
  // focus() on it does nothing at all and a keyboard user stays on the page
  // behind the overlay -- silently, since the overlay still looks correct.
  await expect(overlay.locator(".lightbox-overlay__inner")).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(overlay).toBeHidden();
});

test("themed figures show exactly one rendition", async ({ page }) => {
  // Both renditions ship and CSS picks one. A shortcode bug put the resource's
  // path into the class attribute instead of "light"/"dark", so
  // .figure__light / .figure__dark matched nothing and the page displayed the
  // chart twice, stacked. Both images loaded, so the image test passed.
  await page.goto("research/");

  const figure = page.locator(".figure--themed").first();
  await expect(figure).toBeVisible();
  await expect(figure.locator(".figure__light, .figure__dark")).toHaveCount(2);

  const visible = await figure.evaluate(f =>
    [...f.querySelectorAll("img")].filter(i => getComputedStyle(i).display !== "none").length
  );
  expect(visible, "exactly one rendition should be displayed").toBe(1);
});

test("the seconds view never marks a best value", async ({ page }) => {
  // "Best" is computed from the accuracy columns. Bolding it over a duration
  // would read as "fastest" and state something the data does not.
  await page.goto("research/in-depth/");
  const seconds = page.locator("table.benchmark").nth(1);
  await expect(seconds.locator(".is-best")).toHaveCount(0);
});

test("no page scrolls sideways", async ({ page }) => {
  // Wide content -- the nine-column benchmark table -- must scroll inside its
  // own container, never the body.
  //
  // Real pages only. research/walkthrough/ was in this list until the
  // walkthrough became the section index and that path turned into an alias:
  // the meta-refresh then navigated away underneath page.evaluate, which fails
  // with "Execution context was destroyed" -- and does so on timing, so it
  // passed locally and failed in CI.
  for (const path of ["./", "research/", "research/in-depth/", "ocr/reference/engines/", "articles/", "tags/", "services/", "products/"]) {
    await page.goto(path);
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflows, `${path} scrolls sideways`).toBe(false);
  }
});

test("the masthead fits a phone, burger included", async ({ page }) => {
  // The check above runs at the default 1280px viewport, where the masthead has
  // room to spare. It had none on a phone: below the 1000px breakpoint the nav
  // is hidden but the whole tools row remains, and at 390px the row overran the
  // viewport -- putting the burger, the only way to reach the nav at that
  // width, off the right-hand edge.
  //
  // 320px is the narrowest screen worth supporting; 390px is a current iPhone.
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("articles/");

    const burger = page.locator("[data-menu-toggle]");
    await expect(burger).toBeVisible();
    const box = await burger.boundingBox();
    expect(box, `no burger at ${width}px`).not.toBeNull();
    expect(box!.x, `burger starts off-screen at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, `burger runs off-screen at ${width}px`).toBeLessThanOrEqual(width);

    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflows, `the page scrolls sideways at ${width}px`).toBe(false);
  }
});

// --- Articles ----------------------------------------------------------------

test("the articles section is in the nav and lists what is in it", async ({ page }) => {
  await page.goto("articles/");

  await expect(page.locator('.masthead__nav a[aria-current="page"]')).toHaveText("Articles");

  // At least one row, and every row carries the three things a listing has to
  // give a reader before they click: a date, a linked title and a lead.
  const rows = page.locator(".article-row");
  expect(await rows.count()).toBeGreaterThan(0);

  const first = rows.first();
  await expect(first.locator("time")).not.toBeEmpty();
  await expect(first.locator(".article-row__title a")).not.toBeEmpty();
  await expect(first.locator(".article-row__lead")).not.toBeEmpty();
});

test("articles are listed newest first, under the year they were published", async ({ page }) => {
  await page.goto("articles/");

  // Years descend, and the rows inside each year descend too. Hugo's default
  // page order is by weight then date, which is *not* date-descending, so this
  // is the ordering the layout asks for rather than one it inherits.
  const years = await page.locator(".articles__year-label").evaluateAll(
    hs => hs.map(h => h.textContent!.trim())
  );
  expect(years).toEqual([...years].sort().reverse());

  const dates = await page.locator(".article-row time").evaluateAll(
    ts => ts.map(t => t.getAttribute("datetime")!)
  );
  expect(dates).toEqual([...dates].sort().reverse());

  // Every year heading must actually head the rows filed under it, or the
  // grouping is decoration.
  for (const group of await page.locator(".articles__year").all()) {
    const year = (await group.locator(".articles__year-label").textContent())!.trim();
    const inGroup = await group.locator(".article-row time").evaluateAll(
      ts => ts.map(t => t.getAttribute("datetime")!.slice(0, 4))
    );
    expect(new Set(inGroup)).toEqual(new Set([year]));
  }
});

test("an article carries its date, reading time and a byline from the author register", async ({ page }) => {
  await page.goto("articles/");
  await page.locator(".article-row__title a").first().click();

  const meta = page.locator(".article-meta");
  await expect(meta.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}$/);
  await expect(meta).toContainText(/\d+ min read/);

  // The byline is a key resolved against data/authors.toml, not a name typed
  // into front matter -- an unknown key fails the build in partials/author.html.
  // Checking the rendered name against the file is the only half of that
  // bargain a browser test can see, and it is the half that would go wrong
  // silently if the partial ever stopped resolving and started printing the key.
  const register = readFileSync(join(__dirname, "..", "data", "authors.toml"), "utf8");
  const names = [...register.matchAll(/^\s*name\s*=\s*"([^"]+)"/gm)].map(m => m[1]);
  expect(names.length, "data/authors.toml lists no authors").toBeGreaterThan(0);

  // textContent, not innerText: the meta line is rendered uppercase by CSS, and
  // innerText returns what is painted rather than what the template wrote.
  const byline = (await page.locator(".article-meta span").last().textContent())!;
  expect(names).toContain(byline.trim());

  // And the same person again at the foot, with a way to read more about them.
  await expect(page.locator(".article-author__name")).toHaveText(byline.trim());
  await expect(page.locator('.article-author__links a[href$="/about/"]')).toBeVisible();
});

test("articles publish at a flat URL, and the date directories are not pages", async ({ page, request, baseURL }) => {
  // Articles are filed under content/articles/<year>/<month>/ so the section
  // stays navigable on disk. Those directories hold no _index.md, so Hugo does
  // not make sections of them -- if one ever acquired one, /articles/2026/
  // would start publishing a second, unstyled index of the same articles.
  await page.goto("articles/");
  const href = await page.locator(".article-row__title a").first().getAttribute("href");

  // Compared as a path *below* the baseURL rather than matched against a
  // literal "/articles/...". Served from a subdirectory the href carries that
  // prefix, and a pattern anchored at the domain root quietly stops describing
  // anything -- it would still match nothing and fail, but for the wrong
  // reason. Same correction "the masthead links into the site" already makes:
  // strip the prefix, do not assume it is empty.
  const base = new URL(baseURL!);
  const prefix = base.pathname.replace(/\/$/, "");
  const path = new URL(href!, base).pathname;
  expect(path.startsWith(prefix), `${path} is outside ${base.pathname}`).toBe(true);
  expect(path.slice(prefix.length)).toMatch(/^\/articles\/\d{4}\/\d{2}\/[^/]+\/$/);

  // Absolute, so the request keeps the baseURL's path: a leading-slash path
  // handed to request.get is treated as already rooted and drops it, which is
  // the same trap the masthead links fell into.
  const yearIndex = new URL(path.replace(/^(.*\/articles\/\d{4}\/).*$/, "$1"), base.origin);
  expect((await request.get(yearIndex.href)).status()).toBe(404);
});

test("tags reach their articles, and are not title-cased on the way", async ({ page }) => {
  await page.goto("articles/");

  const tag = page.locator(".article-row .tag").first();
  const label = (await tag.textContent())!.trim();
  // Rendered uppercase by CSS; the text itself must stay as written, because
  // Hugo title-cases derived list titles and turned the tag `ocr` into "Ocr".
  expect(label).toBe(label.toLowerCase());

  await tag.click();
  await expect(page.locator("h1")).toContainText(`Tagged ${label}`);
  await expect(page.locator(".article-row")).not.toHaveCount(0);

  // And on to the index of every tag, with a count beside each.
  await page.locator('.articles__foot a[href$="/tags/"]').click();
  await expect(page.locator(".tag-list--index .tag").first()).toBeVisible();
  await expect(page.locator(".tag-list--index .tag__count").first()).toContainText(/^\d+$/);
});

test("the articles feed is generated and advertised on every page", async ({ page, request, baseURL }) => {
  // A blog with no feed is a blog nobody can follow, and a <link rel=alternate>
  // pointing at a file the build did not emit is worse than none: a feed reader
  // reports the site as broken rather than as having no feed.
  await page.goto("./");
  const feed = await page.locator('link[rel="alternate"][type*="rss"]').getAttribute("href");
  expect(feed, "no feed advertised in <head>").toBeTruthy();

  const response = await request.get(new URL(feed!, baseURL!).href);
  expect(response.status()).toBe(200);

  const xml = await response.text();
  const titles = [...xml.matchAll(/<title>([^<]*)<\/title>/g)].map(m => m[1]);
  // The channel title plus one per article.
  expect(titles.length).toBeGreaterThan(1);

  await page.goto("articles/");
  const listed = await page.locator(".article-row__title a").evaluateAll(
    as => as.map(a => a.textContent!.trim())
  );
  for (const title of listed) {
    expect(titles, `"${title}" is listed but not in the feed`).toContain(title);
  }
});

test("the register tables agree with the CSV they are generated from", async ({ page }) => {
  // These tables replaced two hand-typed copies that both went stale in the
  // same cell. Generating them only removes that failure if the rendered
  // numbers are actually the CSV's, so this reads the source of truth and
  // compares -- a wrong table would otherwise pass every other test here.
  const csv = readFileSync(join("..", "evaluation", "ocr", "registers.csv"), "utf8")
    .trim()
    .split(/\r?\n/)
    .map((line) => line.match(/("[^"]*"|[^,]+)/g)!.map((cell) => cell.replace(/^"|"$/g, "")));
  const header = csv[0];
  const mean = csv.find((row) => row[0] === "mean")!;
  const engines = header.filter((h) => h.endsWith("_chr")).map((h) => h.slice(0, -4));
  const registers = csv.slice(1).filter((row) => row[0] !== "mean");

  await page.goto("articles/2026/09/the-engine-we-had-left-out/");

  // Two tables: word recall by default, then character similarity.
  const tables = page.locator("table.benchmark");
  await expect(tables).toHaveCount(2);

  // Dynamic columns: one per engine in the CSV, plus the register name.
  await expect(tables.first().locator("thead th")).toHaveCount(engines.length + 1);

  // A row per register plus the mean.
  await expect(tables.first().locator("tbody tr")).toHaveCount(registers.length + 1);

  const cellFor = (row: string[], engine: string, metric: string) =>
    Number(row[header.indexOf(`${engine}_${metric}`)]).toFixed(3);

  for (const [index, metric] of ["wrd", "chr"].entries()) {
    const summary = tables.nth(index).locator("tr.benchmark__summary td");
    for (const [column, engine] of engines.entries()) {
      await expect(summary.nth(column)).toHaveText(cellFor(mean, engine, metric));
    }
    // Exactly one engine is marked best in the mean row, and it is the
    // highest in the CSV -- the cell the published claim turns on.
    const best = engines.reduce((a, b) =>
      Number(cellFor(mean, a, metric)) >= Number(cellFor(mean, b, metric)) ? a : b,
    );
    await expect(tables.nth(index).locator("tr.benchmark__summary .is-best")).toHaveCount(1);
    await expect(tables.nth(index).locator("tr.benchmark__summary .is-best")).toHaveText(
      cellFor(mean, best, metric),
    );
  }
});

test("the summary view carries both metrics and derives its register count", async ({ page }) => {
  // The engines page renders the same CSV through the other branch. Its
  // caption used to assert "eight registers" in prose; it now counts them,
  // so adding a register cannot leave the page describing the old scope.
  const csv = readFileSync(join("..", "evaluation", "ocr", "registers.csv"), "utf8")
    .trim()
    .split(/\r?\n/);
  const registerCount = csv.length - 2; // minus the header and the mean row

  await page.goto("ocr/reference/engines/");
  const table = page.locator("table.benchmark").filter({ hasText: "Char similarity" });
  await expect(table).toHaveCount(1);
  await expect(table.locator("thead th")).toHaveCount(3);
  await expect(table.locator("tbody tr")).toHaveCount(csv[0].split(",").filter((h) => h.endsWith("_chr")).length);
  await expect(page.locator("p.benchmark__caption")).toContainText(
    `${registerCount} evaluation registers`,
  );
});

test("the reading-order table agrees with the CSV it is generated from", async ({ page }) => {
  // Same discipline as the register tables: the research page argues from
  // these cells, so the rendered numbers must be the harness's, not a copy.
  const csv = readFileSync(join("..", "evaluation", "ocr", "reading_order.csv"), "utf8")
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(","));
  const header = csv[0];
  const means = csv.slice(1).filter((row) => row[0] === "mean" && row[2] === "multi-column");
  const strategies = ["engine", "linesort", "column", "transcript"];
  expect(means.length).toBeGreaterThan(0);

  await page.goto("research/in-depth/");
  const table = page.locator("table.benchmark--reading-order").first();
  await expect(table).toBeVisible();
  await expect(table.locator("thead th")).toHaveCount(strategies.length + 1);
  await expect(table.locator("tbody tr")).toHaveCount(means.length);

  for (const [index, row] of means.entries()) {
    const tr = table.locator("tbody tr").nth(index);
    await expect(tr.locator("th")).toHaveText(row[1]);
    for (const [column, strategy] of strategies.entries()) {
      const expected = Number(row[header.indexOf(`${strategy}_chr`)]).toFixed(3);
      await expect(tr.locator("td").nth(column)).toHaveText(expected);
    }
    // Every cell marked best carries the row's maximum. Ties are real here:
    // easyocr and paddle ship engine order as their transcript, so those two
    // columns are the same text and the same score.
    const values = strategies.map((strategy) => Number(row[header.indexOf(`${strategy}_chr`)]));
    const best = Math.max(...values).toFixed(3);
    const marked = tr.locator(".is-best");
    await expect(marked.first()).toHaveText(best);
    for (let n = 0; n < (await marked.count()); n++) {
      await expect(marked.nth(n)).toHaveText(best);
    }
  }
});

/** The JSON-LD blocks in a page's head, parsed. */
async function structuredData(page: Page): Promise<Record<string, any>[]> {
  const blocks = await page.locator('head script[type="application/ld+json"]').allTextContents();
  return blocks.map((block) => JSON.parse(block));
}

test("every page carries a share card, and the image it names is in the build", async ({ page, request, baseURL }) => {
  // A link to this site is mostly passed on by hand -- a post, a message, an
  // email -- and until November 2026 it arrived as a bare URL: the head had
  // no Open Graph tags at all. Nothing on the site looks wrong when they are
  // missing, which is why this asks every page.
  const pages = await allPages(request, baseURL!);
  test.setTimeout(Math.max(90_000, pages.length * 2_000));

  const meta = (property: string) =>
    page.locator(`head meta[property="${property}"]`).getAttribute("content");

  const lacking: string[] = [];
  const images = new Set<string>();

  for (const url of pages) {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const path = new URL(url).pathname;

    for (const property of ["og:title", "og:description", "og:url", "og:image", "og:image:alt"]) {
      if (!(await meta(property))?.trim()) lacking.push(`${path} has no ${property}`);
    }

    // The card and the search result describe the page in the same words.
    const description = await page.locator('head meta[name="description"]').getAttribute("content");
    if ((await meta("og:description")) !== description) {
      lacking.push(`${path} describes itself one way to search and another when shared`);
    }

    const image = await meta("og:image");
    if (image) images.add(image);
  }

  expect(lacking, lacking.join("\n")).toHaveLength(0);

  // An og:image that 404s is a broken image in every timeline the link
  // reaches. Scrapers want an absolute URL and do not all read WebP.
  expect(images.size, "no page named a share image").toBeGreaterThan(0);
  for (const image of images) {
    expect(image, "og:image must be absolute").toMatch(/^https?:\/\//);
    const response = await request.get(image);
    expect(response.status(), `${image} is not in the build`).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^image\/(png|jpeg)/);
  }
});

test("a tag page is shared as what it is, not as a bare tag", async ({ page }) => {
  // The same correction term.html makes to the h1 and the browser tab: a card
  // titled "ocr" tells the person it is sent to nothing. The two wordings live
  // in different templates, so this is what holds them together.
  await page.goto("articles/");
  await page.locator(".article-row .tag").first().click();

  const heading = (await page.locator("main h1").textContent())!.trim();
  await expect(page.locator('head meta[property="og:title"]')).toHaveAttribute("content", heading);
});

test("an article's structured data says what the page says", async ({ page }) => {
  // The block is for a machine, and nobody reads it, so it can go on naming
  // the wrong author or the wrong day for as long as the page looks right.
  // Checked against what a reader sees rather than against the front matter.
  await page.goto("articles/");
  await page.locator(".article-row__title a").first().click();

  const [article] = await structuredData(page);
  expect(article["@type"]).toBe("TechArticle");
  expect(article.headline).toBe((await page.locator("main h1").textContent())!.trim());
  expect(article.datePublished).toBe(await page.locator(".article-meta time").getAttribute("datetime"));
  expect(article.author.name).toBe((await page.locator(".article-author__name").textContent())!.trim());
  expect(article.publisher.name).toBe("Tetrak");

  // Shared as an article, with the same date.
  await expect(page.locator('head meta[property="og:type"]')).toHaveAttribute("content", "article");
  await expect(page.locator('head meta[property="article:published_time"]'))
    .toHaveAttribute("content", article.datePublished);
});

test("each product page names its package, its repository and its licence", async ({ page }) => {
  // The four pages the home page's tiles lead to. A fifth product needs a
  // `software` map in its front matter, and this is where forgetting it shows.
  await page.goto("./");
  const products = await page.locator(".grid.cards li > p:first-child a").evaluateAll(
    as => as.map(a => (a as HTMLAnchorElement).href)
  );
  expect(products).toHaveLength(4);

  for (const url of products) {
    await page.goto(url);
    const [software] = await structuredData(page);
    expect(software?.["@type"], `${url} has no software block`).toBe("SoftwareSourceCode");
    expect(software.name).toBeTruthy();
    expect(software.license).toMatch(/^https:\/\/spdx\.org\/licenses\/[A-Za-z0-9.-]+$/);

    // The repository is typed into front matter, a second copy of a link the
    // page already carries. It has to be one a reader can follow from here.
    await expect(
      page.locator(`a[href^="${software.codeRepository}"]`).first(),
      `${url} names ${software.codeRepository} but does not link to it`
    ).toBeAttached();
  }
});

test("the home page says who publishes the site", async ({ page }) => {
  await page.goto("./");
  const [data] = await structuredData(page);
  const types = data["@graph"].map((node: Record<string, any>) => node["@type"]);
  expect(types).toEqual(["Organization", "WebSite"]);

  const [organisation, website] = data["@graph"];
  expect(organisation.name).toBe("Tetrak");
  expect(website.publisher["@id"]).toBe(organisation["@id"]);
});

test("robots.txt points crawlers at a sitemap that exists", async ({ request, baseURL }) => {
  // Hugo's built-in robots.txt is one line and names no sitemap, so a crawler
  // that nobody has told about the site has no way to find the page list.
  const robots = await (await request.get(new URL("robots.txt", baseURL!).href)).text();
  expect(robots).toMatch(/^User-agent: \*$/m);
  // Nothing is off limits: an empty Disallow, and no other.
  expect(robots.match(/^Disallow:.*$/gm)).toEqual(["Disallow:"]);

  const sitemap = robots.match(/^Sitemap: (\S+)$/m)?.[1];
  expect(sitemap, "robots.txt names no sitemap").toBeTruthy();
  expect(sitemap).toMatch(/^https?:\/\//);
  expect((await request.get(sitemap!)).status()).toBe(200);
});
