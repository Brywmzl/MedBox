import { defineUserConfig } from "vuepress";
import theme from "./theme.js";

export default defineUserConfig({
  lang: "zh-CN",
  base: "/MedBox/",
  title: "MedBox",
  description: "MedBox Rhino Utility Plugin & GH Component",

  theme,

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
