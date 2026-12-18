import { writeFile } from "node:fs/promises";
import { defineUserConfig } from "vuepress";
import theme from "./theme.js";

const commandFile = /[\\/]guide[\\/](B_\w+)\.md$/;

export default defineUserConfig({
  lang: "zh-CN",
  base: "/MedBox/",
  title: "MedBox",
  description: "MedBox Rhino Utility Plugin & GH Component",

  theme,

  extendsPageOptions(options) {
    const name = options.filePath?.match(commandFile)?.[1];
    if (name) options.path = `/guide/${name}/`;
  },

  // GitHub Pages needs a real file for bookmarks opened before Vue Router runs.
  async onGenerated(app) {
    for (const page of app.pages) {
      const name = page.filePath?.match(commandFile)?.[1];
      if (!name) continue;

      const target = `./${name}/`;
      await writeFile(app.dir.dest(`guide/${name}.html`), `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<title>${name} · MedBox</title>
<link rel="canonical" href="${target}">
<script>location.replace("${target}" + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0;url=${target}"></noscript>
</head><body><a href="${target}">${name}</a></body></html>
`);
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
