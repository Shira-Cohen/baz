import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  escapeHtml,
  renderHome,
  renderMotionCheck,
  renderNotFound,
  renderProjectPage,
  renderSitemap,
} from "../src/render.ts";
import { projects, type Project } from "../src/projects.ts";

const options = { year: 2026, canonicalUrl: "https://bazy.co.il/" };

test("escapeHtml escapes every HTML-significant character", () => {
  assert.equal(
    escapeHtml(`<a href="x">Tom & Jerry's</a>`),
    "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;",
  );
  assert.equal(escapeHtml("שלום"), "שלום");
});

test("project config is well-formed", () => {
  const ids = new Set<string>();
  for (const project of projects) {
    assert.ok(project.id.length > 0, "id required");
    assert.ok(!ids.has(project.id), `duplicate id ${project.id}`);
    ids.add(project.id);
    assert.match(project.id, /^[a-z0-9-]+$/, `id ${project.id} must be a lowercase slug`);
    assert.ok(project.url.startsWith("https://"), `${project.id}: url must be https://`);
    assert.ok(project.image.startsWith("/"), `${project.id}: image must be site-relative`);
    assert.ok(project.name.trim().length > 0, `${project.id}: name required`);
    assert.ok(project.description.trim().length > 0, `${project.id}: description required`);
    assert.ok(project.category.trim().length > 0, `${project.id}: category required`);
  }
});

test("every project preview file exists in public/", () => {
  for (const project of projects) {
    const file = fileURLToPath(new URL(`../public${project.image}`, import.meta.url));
    assert.ok(existsSync(file), `${project.id}: missing preview ${file}`);
  }
});

test("home page renders every project as one clickable card", () => {
  const html = renderHome(projects, options);
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes('<html lang="he" dir="rtl">'));
  for (const project of projects) {
    assert.ok(html.includes(`<a class="card" href="${project.url}">`), `${project.id}: card link`);
    assert.ok(html.includes(`<img src="${project.image}"`), `${project.id}: preview image`);
    assert.ok(html.includes(project.name), `${project.id}: name`);
    assert.ok(html.includes(project.description), `${project.id}: description`);
    assert.ok(html.includes(project.category), `${project.id}: category`);
  }
  assert.ok(html.includes("© 2026"));
  assert.ok(html.includes('rel="canonical" href="https://bazy.co.il/"'));
});

test("cards are numbered in array order", () => {
  const html = renderHome(projects, options);
  const numbers = [...html.matchAll(/class="card-number" dir="ltr">(\d\d)</g)].map((m) => m[1]);
  assert.deepEqual(numbers, projects.map((_, i) => String(i + 1).padStart(2, "0")));
});

test("project fields are escaped in the output", () => {
  const hostile: Project = {
    id: "x",
    name: "<b>x</b>",
    description: `a & b "c"`,
    category: "C",
    url: "https://example.com/?a=1&b=2",
    image: "/previews/x.svg",
  };
  const html = renderHome([hostile], options);
  assert.ok(!html.includes("<b>x</b>"));
  assert.ok(html.includes("&lt;b&gt;x&lt;/b&gt;"));
  assert.ok(html.includes("a &amp; b &quot;c&quot;"));
  assert.ok(html.includes('href="https://example.com/?a=1&amp;b=2"'));
});

test("inline SVG previews replace the <img> only for registered projects", () => {
  const [first, second] = projects;
  assert.ok(first && second, "needs at least two projects");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect class="pv-test"/></svg>';
  const html = renderHome(projects, { ...options, inlinePreviews: { [first.id]: svg } });
  assert.ok(html.includes(`<span class="card-preview card-preview-inline" aria-hidden="true">${svg}</span>`));
  assert.ok(!html.includes(`<img src="${first.image}"`), "registered project must not also render an <img>");
  assert.ok(html.includes(`<img src="${second.image}"`), "unregistered project keeps the <img> fallback");
});

test("stylesheet URL carries the deployment version when one is known", () => {
  const plain = renderHome(projects, options);
  assert.ok(plain.includes('<link rel="stylesheet" href="/styles.css">'));
  const versioned = renderHome(projects, { ...options, assetVersion: "4e33d9e1" });
  assert.ok(versioned.includes('<link rel="stylesheet" href="/styles.css?v=4e33d9e1">'));
  assert.ok(renderNotFound({ ...options, assetVersion: "4e33d9e1" }).includes("/styles.css?v=4e33d9e1"));
});

test("/motion self-check page shows the deployment version and its own stylesheet", () => {
  const html = renderMotionCheck({ ...options, assetVersion: "ec3a0101" });
  assert.ok(html.includes('<meta name="robots" content="noindex">'));
  assert.ok(html.includes('href="/motion-check.css?v=ec3a0101"'));
  assert.ok(html.includes('class="mc-dot"'));
  assert.ok(html.includes('<dd dir="ltr">ec3a0101</dd>'));
});

test("footer shows the brand mark when provided, on every page", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="currentColor"><path d="M0 0h64v64z"/></svg>';
  const withMark = { ...options, brandMark: svg };
  for (const html of [renderHome(projects, withMark), renderNotFound(withMark), renderMotionCheck(withMark)]) {
    assert.ok(html.includes(`<span class="footer-mark" aria-hidden="true">${svg}</span>`));
  }
  assert.ok(!renderHome(projects, options).includes("footer-mark"), "no mark markup without a mark");
});

test("head links both favicons and the touch icon, all versioned", () => {
  const html = renderHome(projects, { ...options, assetVersion: "abc12345" });
  assert.ok(html.includes('<link rel="icon" href="/favicon-192.png?v=abc12345" type="image/png" sizes="192x192">'));
  assert.ok(html.includes('<link rel="icon" href="/favicon-32.png?v=abc12345" type="image/png" sizes="32x32">'));
  assert.ok(html.includes('<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=abc12345">'));
});

test("a project marked soon renders as a card without a link", () => {
  const soon: Project = {
    id: "next-thing",
    name: "הדבר הבא",
    description: "עוד לא.",
    category: "Tools / Soon",
    url: "https://example.com/soon",
    image: "/previews/x.svg",
    status: "soon",
  };
  const html = renderHome([...projects, soon], options);
  assert.ok(html.includes('<div class="card card-soon">'));
  assert.ok(!html.includes('href="https://example.com/soon"'), "soon card must not link anywhere");
  assert.ok(html.includes("בקרוב"));
  assert.ok(html.includes('class="card-number" dir="ltr">04<'), "soon card still takes its number");
});

test("fonts are self-hosted and the share image is absolute and versioned", () => {
  const html = renderHome(projects, { ...options, assetVersion: "abc12345" });
  assert.ok(!html.includes("googleapis") && !html.includes("gstatic"), "no Google Fonts references");
  assert.ok(html.includes('<link rel="preload" href="/fonts/heebo-hebrew.woff2" as="font" type="font/woff2" crossorigin>'));
  assert.ok(html.includes('<meta property="og:image" content="https://bazy.co.il/og.png?v=abc12345">'));
  assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
});

test("Bazy appears in the hero, the about block and the 404 page, from files that exist", () => {
  const pages = [renderHome(projects, options), renderNotFound(options)].join("");
  const files = [...pages.matchAll(/src="(\/brand\/[^"]+)"/g)].map((m) => m[1]!);
  assert.deepEqual(files, ["/brand/bazy.webp", "/brand/bazy-flying.webp", "/brand/bazy-confused.webp"]);
  for (const file of files) {
    assert.ok(existsSync(fileURLToPath(new URL(`../public${file}`, import.meta.url))), `missing ${file}`);
  }
});

test("404 page links back home", () => {
  const html = renderNotFound(options);
  assert.ok(html.includes("404"));
  assert.ok(html.includes('href="/"'));
});

test("home page carries one well-formed JSON-LD graph with WebSite, Organization and ItemList", () => {
  const html = renderHome(projects, options);
  const match = html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/);
  assert.ok(match, "expected a JSON-LD script element");
  const data = JSON.parse(match![1]!.replaceAll("\\u003c", "<"));
  assert.equal(data["@context"], "https://schema.org");
  const types = data["@graph"].map((node: { "@type": string }) => node["@type"]);
  assert.deepEqual(types, ["WebSite", "Organization", "ItemList"]);
  const itemList = data["@graph"][2];
  assert.equal(itemList.itemListElement.length, projects.filter((p) => p.localPath).length);
  assert.equal(itemList.itemListElement[0].url, "https://bazy.co.il/family-calendar");
});

test("JSON-LD survives a hostile string without breaking out of its <script> tag", () => {
  const hostile: Project = {
    id: "x",
    name: "</script><script>alert(1)</script>",
    description: "d",
    category: "C",
    url: "https://example.com",
    image: "/previews/x.svg",
    localPath: "/x",
  };
  const html = renderHome([hostile], options);
  assert.ok(!html.includes("</script><script>alert"), "must not literally close and reopen a script tag");
});

test("each project with a localPath gets a landing page with its own title, canonical and breadcrumb", () => {
  for (const project of projects) {
    if (!project.localPath) continue;
    const html = renderProjectPage(project, options);
    assert.ok(html.includes(`<title>${project.name} — BAZ</title>`), `${project.id}: title`);
    assert.ok(
      html.includes(`<link rel="canonical" href="https://bazy.co.il${project.localPath}">`),
      `${project.id}: canonical`,
    );
    assert.ok(html.includes(`href="${project.url}"`), `${project.id}: links out to the real app`);
    assert.ok(html.includes((project.longDescription ?? project.description)), `${project.id}: description`);
    assert.ok(html.includes('"@type": "BreadcrumbList"') || html.includes('"@type":"BreadcrumbList"'));
  }
});

test("a project with a screenshot gets it rendered under the product head, sized to avoid layout shift, and used as og:image", () => {
  // A synthetic fixture, not a real project: whether any current product
  // actually has a screenshot wired in is a separate, content-dependent
  // decision (see src/projects.ts) — this test covers the rendering feature.
  const withShot: Project = {
    id: "fixture",
    name: "דוגמה",
    description: "d",
    category: "C",
    url: "https://example.com",
    image: "/previews/x.svg",
    localPath: "/x",
    screenshot: { src: "/screens/fixture.webp", width: 800, height: 600 },
  };
  const html = renderProjectPage(withShot, options);
  const { src, width, height } = withShot.screenshot!;
  assert.ok(html.includes(`<img src="${src}"`), "screenshot image present");
  assert.ok(html.includes(`width="${width}" height="${height}"`), "explicit dimensions to avoid layout shift");
  assert.ok(html.includes('class="product-shot"'));
  assert.ok(
    html.includes(`<meta property="og:image" content="https://bazy.co.il${src}">`),
    "og:image uses the product's own screenshot, not the generic /og.png",
  );
  assert.ok(html.includes(`<meta property="og:image:width" content="${width}">`));
  assert.ok(html.includes(`<meta property="og:image:height" content="${height}">`));
});

test("a project without a screenshot renders no product-shot figure and falls back to the generic og:image", () => {
  const noShot = projects.find((p) => p.localPath && !p.screenshot);
  assert.ok(noShot, "fixture needs at least one localPath project without a screenshot");
  const html = renderProjectPage(noShot, options);
  assert.ok(!html.includes('class="product-shot"'));
  assert.ok(html.includes('<meta property="og:image" content="https://bazy.co.il/og.png">'));
});

test("sitemap lists the home page and every project localPath, as absolute URLs", () => {
  const xml = renderSitemap(projects, options.canonicalUrl);
  assert.ok(xml.startsWith("<?xml"));
  assert.ok(xml.includes("<loc>https://bazy.co.il/</loc>"));
  for (const project of projects) {
    if (project.localPath) {
      assert.ok(xml.includes(`<loc>https://bazy.co.il${project.localPath}</loc>`), `${project.id} in sitemap`);
    }
  }
});

test("home page renders the chosen 'what is BAZ' section with its final copy", () => {
  const html = renderHome(projects, options);
  assert.ok(html.includes('id="about-title" class="about-label">מה זה<br>'));
  assert.ok(html.includes("BAZ הוא המקום שבו צורך אמיתי הופך לרעיון, ורעיון הופך למוצר שימושי."));
  assert.ok(html.includes("פשוט לשימוש, נוח, ועם מחשבה על הפרטים."));
});
