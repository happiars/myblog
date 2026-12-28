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

function tapeTone(index: number): string {
  const tones = ['', 'sage', 'rose']
  return tones[index % tones.length]
}

function formatDay(dateStr: string): { monthDay: string; year: string } {
  const parts = dateStr.split('-')
  if (parts.length === 3) {
    return { year: parts[0], monthDay: `${parts[1]}.${parts[2]}` }
  }
  return { year: '', monthDay: dateStr }
}
</script>

<template>
  <div class="timeline-list">
    <p v-if="visiblePosts.length === 0" class="post-empty">
      手账还是空白的，在 <code>docs/posts/</code> 目录下新建 Markdown 文件即可自动收录。
    </p>

    <article
      v-for="(post, idx) in visiblePosts"
      :key="post.url"
      class="timeline-entry"
    >
      <!-- 左侧时间线日期刻度 -->
      <div class="timeline-rail" aria-hidden="true">
        <div class="date-stamp">
          <span class="stamp-md">{{ formatDay(post.date.string).monthDay }}</span>
          <span class="stamp-y">{{ formatDay(post.date.string).year }}</span>
        </div>
        <span class="rail-dot"></span>
        <span class="rail-line"></span>
      </div>

      <!-- 右侧手账卡片 -->
      <a :href="withBase(post.url)" class="journal-card">
        <span
          class="washi-tape card-tape"
          :class="tapeTone(idx)"
          aria-hidden="true"
        ></span>

        <div class="card-top-meta">
          <span class="entry-index">PAGE {{ String(visiblePosts.length - idx).padStart(2, '0') }}</span>
          <span class="meta-sep">·</span>
          <span>{{ post.wordCount.toLocaleString() }} 字</span>
          <span class="meta-sep">·</span>
          <span>约 {{ post.readingMinutes }} 分钟</span>
        </div>

        <h3 class="card-title">{{ post.title }}</h3>

        <p v-if="post.description" class="card-desc">
          {{ post.description }}
        </p>

        <div class="card-footer">
          <div v-if="post.tags.length > 0" class="card-tags">
            <span v-for="tag in post.tags" :key="tag" class="tag-sticker">
              # {{ tag }}
            </span>
          </div>
          <span class="open-note">翻开这一页 →</span>
        </div>
      </a>
    </article>
  </div>
</template>

<style scoped>
.timeline-list {
  display: flex;
  flex-direction: column;
  gap: 1.35rem;
  margin-top: 1rem;
}

.post-empty {
  color: var(--vp-c-text-2);
  font-size: 0.95rem;
}

.timeline-entry {
  display: grid;
  grid-template-columns: 76px 1fr;
  gap: 1.1rem;
  align-items: stretch;
}

.timeline-rail {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  padding-top: 0.85rem;
  padding-right: 1rem;
}

.date-stamp {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-family: var(--vp-font-family-mono);
  line-height: 1.2;
  padding: 0.32rem 0.5rem;
  border-radius: 10px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  backdrop-filter: var(--glass-blur);
  -webkit-backdrop-filter: var(--glass-blur);
  box-shadow: var(--journal-shadow);
}

.stamp-md {
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--vp-c-brand-1);
}

.stamp-y {
  font-size: 0.72rem;
  color: var(--vp-c-text-3);
  margin-top: 0.12rem;
}

.rail-dot {
  position: absolute;
  top: 1.15rem;
  right: -5px;
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: var(--journal-paper-bg);
  border: 2px solid var(--vp-c-brand-1);
  z-index: 1;
}

.rail-line {
  position: absolute;
  top: 1.85rem;
  bottom: -1.4rem;
  right: -1px;
  width: 1px;
  border-right: 1px dashed var(--vp-c-divider);
}

.timeline-entry:last-child .rail-line {
  display: none;
}

.journal-card {
  position: relative;
  display: block;
  padding: 1.35rem 1.55rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
  text-decoration: none !important;
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}

.journal-card:hover {
  transform: translateY(-2px);
  border-color: var(--journal-paper-hover-border);
  box-shadow: var(--journal-hover-shadow);
}

.card-tape {
  top: -9px;
  right: 22px;
  width: 62px;
  height: 18px;
  transform: rotate(3deg);
}

.card-top-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.42rem;
  font-family: var(--vp-font-family-mono);
  font-size: 0.76rem;
  color: var(--vp-c-text-3);
}

.entry-index {
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.meta-sep {
  opacity: 0.55;
}

.card-title {
  margin: 0.5rem 0 0 !important;
  padding: 0 !important;
  border: none !important;
  font-family: var(--vp-font-family-serif);
  font-size: 1.2rem !important;
  font-weight: 700 !important;
  line-height: 1.45 !important;
  color: var(--vp-c-text-1);
  transition: color 0.2s ease;
}

.journal-card:hover .card-title {
  color: var(--vp-c-brand-1);
}

.card-desc {
  margin: 0.5rem 0 0 !important;
  font-size: 0.93rem;
  line-height: 1.72;
  color: var(--vp-c-text-2);
}

.card-footer {
  margin-top: 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.7rem;
}

.card-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.42rem;
}

.tag-sticker {
  display: inline-block;
  padding: 0.16rem 0.58rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 500;
  background: var(--badge-bg);
  color: var(--badge-text);
}

.open-note {
  margin-left: auto;
  font-size: 0.83rem;
  font-weight: 500;
  color: var(--vp-c-brand-1);
  transition: transform 0.2s ease;
}

.journal-card:hover .open-note {
  transform: translateX(3px);
}

@media (max-width: 640px) {
  .timeline-entry {
    grid-template-columns: 1fr;
    gap: 0.45rem;
  }

  .timeline-rail {
    flex-direction: row;
    align-items: center;
    padding: 0 0.2rem;
  }

  .date-stamp {
    flex-direction: row;
    align-items: baseline;
    gap: 0.4rem;
  }

  .rail-dot,
  .rail-line {
    display: none;
  }

  .journal-card {
    padding: 1.2rem 1.25rem;
  }
}
</style>
