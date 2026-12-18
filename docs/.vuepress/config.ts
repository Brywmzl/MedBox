import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { defineUserConfig } from "vuepress";
import theme from "./theme.js";

const docsFile = /[\\/]guide[\\/](README|B_\w+)\.md$/;

export default defineUserConfig({
  lang: "zh-CN",
  base: "/MedBox/",
  title: "MedBox",
  description: "MedBox Rhino Utility Plugin & GH Component",

  theme,

  extendsPageOptions(options) {
    const name = options.filePath?.match(docsFile)?.[1];
    if (name) options.path = name === "README" ? "/docs/" : `/docs/${name}/`;
  },

  // GitHub Pages needs a real file for bookmarks opened before Vue Router runs.
  async onGenerated(app) {
    for (const page of app.pages) {
      const name = page.filePath?.match(docsFile)?.[1];
      if (!name) continue;

      const target = app.options.base + page.path.slice(1);
      const label = name === "README" ? "Docs" : name;
      const aliases = name === "README"
        ? ["guide/index.html"]
        : [`guide/${name}/index.html`, `guide/${name}.html`, `docs/${name}.html`];
      const html = `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<title>${label} · MedBox</title>
<link rel="canonical" href="${target}">
<script>location.replace("${target}" + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0;url=${target}"></noscript>
</head><body><a href="${target}">${label}</a></body></html>
`;
      for (const alias of aliases) {
        const file = app.dir.dest(alias);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, html);
      }
    }
  },

  head: [
    [
      "style",
      {},
      `
      .vp-page-title h1 > .icon { width: 48px !important; height: 48px !important; object-fit: contain; }
      html[data-theme="dark"] { background-color: #12010d !important; }
      @media (max-width: 719px) { .vp-page-title h1 > .icon { width: 36px !important; height: 36px !important; } }
      `,
    ],
  ],

  shouldPrefetch: false,
  
});
