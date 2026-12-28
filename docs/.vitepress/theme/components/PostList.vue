<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { data as posts } from '../../posts.data.mts'

const props = withDefaults(
  defineProps<{
    limit?: number
  }>(),
  {
    limit: 0
  }
)

const visiblePosts = computed(() =>
  props.limit > 0 ? posts.slice(0, props.limit) : posts
)
</script>

<template>
  <div class="post-list">
    <p v-if="visiblePosts.length === 0" class="post-empty">
      还没有文章，在 <code>docs/posts/</code> 目录下新建 Markdown 文件即可自动展示。
    </p>

    <article
      v-for="post in visiblePosts"
      :key="post.url"
      class="post-item"
    >
      <a :href="withBase(post.url)" class="post-link">
        <div class="post-header">
          <h3 class="post-title">{{ post.title }}</h3>
          <time v-if="post.date.string" class="post-date">
            {{ post.date.string }}
          </time>
        </div>
        <p v-if="post.description" class="post-desc">
          {{ post.description }}
        </p>
      </a>
    </article>
  </div>
</template>

<style scoped>
.post-list {
  margin-top: 1.5rem;
}

.post-empty {
  color: var(--vp-c-text-2);
  font-size: 0.95rem;
}

.post-item {
  border-bottom: 1px solid var(--vp-c-divider);
}

.post-item:first-child {
  border-top: 1px solid var(--vp-c-divider);
}

.post-link {
  display: block;
  padding: 1.35rem 0;
  text-decoration: none !important;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.post-link:hover {
  opacity: 0.85;
}

.post-link:hover .post-title {
  color: var(--vp-c-brand-1);
}

.post-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

.post-title {
  margin: 0 !important;
  font-size: 1.12rem !important;
  font-weight: 600 !important;
  line-height: 1.5 !important;
  color: var(--vp-c-text-1);
  border: none !important;
  padding: 0 !important;
  transition: color 0.2s ease;
}

.post-date {
  flex-shrink: 0;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
}

.post-desc {
  margin: 0.45rem 0 0 !important;
  font-size: 0.94rem;
  line-height: 1.65;
  color: var(--vp-c-text-2);
}

@media (max-width: 640px) {
  .post-header {
    flex-direction: column;
    gap: 0.25rem;
  }
}
</style>
