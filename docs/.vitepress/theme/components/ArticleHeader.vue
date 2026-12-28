<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { data as posts } from '../../posts.data.mts'

const { page } = useData()

const isArticlePage = computed(() => {
  const rel = page.value.relativePath || ''
  return rel.startsWith('posts/') && rel !== 'posts/index.md'
})

const currentPost = computed(() => {
  if (!isArticlePage.value) return null
  const slug = page.value.relativePath.replace(/\.md$/, '')
  return (
    posts.find((p) => {
      const normalized = p.url.replace(/^\/|\/$/g, '').replace(/\.html$/, '')
      return normalized === slug
    }) || null
  )
})
</script>

<template>
  <header v-if="isArticlePage && currentPost" class="article-note-header">
    <span class="washi-tape sage note-tape" aria-hidden="true"></span>

    <div class="note-top-row">
      <a :href="withBase('/posts/')" class="back-link">← 返回手账时间线</a>
      <span v-if="currentPost.date.string" class="date-badge">
        {{ currentPost.date.string }}
      </span>
    </div>

    <div class="meta-bar">
      <span class="meta-chip">✎ 约 {{ currentPost.wordCount.toLocaleString() }} 字</span>
      <span class="meta-sep">·</span>
      <span class="meta-chip">◷ 预计阅读 {{ currentPost.readingMinutes }} 分钟</span>
    </div>

    <div v-if="currentPost.tags.length > 0" class="header-tags">
      <span v-for="tag in currentPost.tags" :key="tag" class="header-tag">
        # {{ tag }}
      </span>
    </div>
  </header>
</template>

<style scoped>
.article-note-header {
  position: relative;
  margin-bottom: 1.85rem;
  padding: 1.2rem 1.35rem;
  border-radius: 14px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.note-tape {
  top: -9px;
  right: 26px;
  width: 68px;
  height: 18px;
  transform: rotate(2.5deg);
}

.note-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.7rem;
}

.back-link {
  display: inline-flex;
  align-items: center;
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--vp-c-brand-1);
  text-decoration: none !important;
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.back-link:hover {
  opacity: 0.8;
  transform: translateX(-2px);
}

.date-badge {
  font-family: var(--vp-font-family-mono);
  font-size: 0.78rem;
  padding: 0.14rem 0.55rem;
  border-radius: 6px;
  border: 1px dashed var(--journal-paper-hover-border);
  color: var(--vp-c-text-2);
}

.meta-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.84rem;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
}

.meta-sep {
  opacity: 0.55;
}

.header-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: 0.8rem;
}

.header-tag {
  display: inline-block;
  padding: 0.16rem 0.6rem;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 500;
  background: var(--badge-bg);
  color: var(--badge-text);
}
</style>
