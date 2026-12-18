<script setup lang="ts">
import { usePageData } from "@vuepress/client";
import { ref } from "vue";
import { home, docs, releases } from "../../navbar";

const page = usePageData();
const highlight = ref<{ left: string; width: string }>();

function pointAt(event: PointerEvent) {
  if (event.pointerType !== "mouse") return;
  const link = event.currentTarget as HTMLElement;
  highlight.value = { left: link.offsetLeft + "px", width: link.offsetWidth + "px" };
}
</script>

<template>
  <nav class="vp-nav-links medbox-nav" aria-label="主导航" @pointerleave="highlight = undefined">
    <span v-if="highlight" class="nav-highlight" :style="highlight" aria-hidden="true" />
    <RouterLink
      v-for="item in [home, docs]"
      :key="item.link"
      :to="item.link"
      class="nav-link"
      :class="{ active: item === home ? page.path === home.link : page.path.startsWith(docs.link) }"
      @pointerenter="pointAt"
    >
      {{ item.text }}
    </RouterLink>
    <a :href="releases.link" class="nav-link" target="_blank" rel="noopener noreferrer" @pointerenter="pointAt">
      {{ releases.text }}
    </a>
  </nav>
</template>
