import { defineClientConfig, usePageData } from "@vuepress/client";
import { defineComponent, h } from "vue";
import hopeThemeClientConfig from "./.temp/theme-hope/config.js";
import CommandSidebar from "./theme/components/CommandSidebar";
import MedBoxNavigation from "./theme/components/MedBoxNavigation.vue";
import PageTitleEnhancer from "./theme/components/PageTitleEnhancer";

const HopeLayout = hopeThemeClientConfig.layouts?.Layout;

// Hope's two-state toggle needs a concrete mode before its enhance hook runs.
if (typeof window !== "undefined") {
  const key = "vuepress-theme-hope-scheme";
  try {
    const mode = localStorage.getItem(key);
    if (mode !== "light" && mode !== "dark") {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      localStorage.setItem(key, prefersDark ? "dark" : "light");
    }
  } catch {
    // Keep the in-memory toggle available when storage is blocked.
  }
}

// The PWA plugin reloads controlled tabs on controllerchange. Skip the extra
// reload on first install and only check the worker registered for MedBox.
const setupServiceWorkerUpdates = async (): Promise<void> => {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration?.scope === new URL("/MedBox/", location.origin).href) {
      await registration.update();
    }
  } catch (error) {
    console.warn("MedBox 更新检查失败", error);
  }
};

const RouteAwareCommandSidebar = defineComponent({
  name: "RouteAwareCommandSidebar",
  setup() {
    const pageData = usePageData();

    return () => h(CommandSidebar, { key: pageData.value.path });
  },
});

const RouteAwareLayout = defineComponent({
  name: "RouteAwareLayout",
  setup(_, { attrs, slots }) {
    const pageData = usePageData();

    return () => h(HopeLayout, { ...attrs, key: pageData.value.path }, slots);
  },
});

export default defineClientConfig({
  enhance({ app }) {
    app.component("MedBoxNavigation", MedBoxNavigation);
  },
  setup() {
    void setupServiceWorkerUpdates();
  },
  rootComponents: [
    () => h(RouteAwareCommandSidebar),
    () => h(PageTitleEnhancer),
  ],
  layouts: {
    Layout: RouteAwareLayout,
  },
});
