<script setup lang="ts">
import { withBase } from "@vuepress/client";
import commands from "../../command-index.json";

const descriptions = {
  B_AddDot: "把物件属性批量标成文字点",
  B_Make2D: "按方向线或当前视图生成剖面线",
  B_SelSimilar: "按参考物件的特征选取相似物件",
  B_LayerNameReplace: "批量替换图层名称中的文字",
  B_ImportPoints: "从文本或表格导入点坐标",
  B_Area: "统计曲面、网格或闭合曲线的面积",
};

const shortcuts = Object.entries(descriptions).flatMap(([title, description]) => {
  const command = commands.find((item) => item.title === title);
  return command ? [{ ...command, description }] : [];
});
</script>

<template>
  <p>共 {{ commands.length }} 个命令。复制命令名，在 Rhino 命令行粘贴后按回车运行。</p>
  <nav class="command-shortcuts" aria-label="最近更新">
    <RouterLink v-for="item in shortcuts" :key="item.title" :to="item.link + '.html'">
      <img :src="withBase(item.icon)" alt="" width="36" height="36" />
      <strong>{{ item.label }}</strong>
      <span>{{ item.description }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.command-shortcuts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 0.875rem;
  margin-block: 1.5rem;
}

.command-shortcuts a {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 0.5rem 0.75rem;
  padding: 1rem;
  border: 1px solid var(--app-card-border);
  border-radius: 12px;
  color: var(--app-breadcrumb-ink);
  background: var(--app-card-surface);
  text-decoration: none;
}

.command-shortcuts a:hover,
.command-shortcuts a:focus-visible {
  color: var(--app-breadcrumb-ink-hover);
  border-color: currentColor;
  box-shadow: var(--app-card-shadow);
}

.command-shortcuts span {
  grid-column: 1 / -1;
  font-size: 0.9rem;
  line-height: 1.6;
}
</style>
