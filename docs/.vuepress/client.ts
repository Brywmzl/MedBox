import { defineClientConfig, usePageData } from "@vuepress/client";
import { defineComponent, h } from "vue";
import hopeThemeClientConfig from "./.temp/theme-hope/config.js";
import CommandSidebar from "./theme/components/CommandSidebar";
import PageTitleEnhancer from "./theme/components/PageTitleEnhancer";

const HopeLayout = hopeThemeClientConfig.layouts?.Layout;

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
