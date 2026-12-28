<script setup lang="ts">
import { withBase } from 'vitepress'
import { data as posts } from '../../posts.data.mts'

const totalWords = posts.reduce((sum, p) => sum + p.wordCount, 0)
const latestDate = posts[0]?.date.string || '2026'
</script>

<template>
  <section class="journal-cover">
    <!-- 顶部两侧和纸胶带装饰 -->
    <span class="washi-tape tape-left" aria-hidden="true"></span>
    <span class="washi-tape sage tape-right" aria-hidden="true"></span>

    <div class="cover-stamp-row">
      <span class="journal-code">NO. 01 · PERSONAL JOURNAL</span>
      <span class="journal-stamp">UPDATED {{ latestDate }}</span>
    </div>

    <div class="cover-body">
      <div class="polaroid-avatar" aria-hidden="true">
        <div class="polaroid-inner">H</div>
        <span class="polaroid-caption">happiars</span>
      </div>

      <div class="cover-info">
        <div class="title-line">
          <h1 class="cover-title">happiars 的手账本</h1>
          <span class="mood-tag">☀ 慢慢翻阅</span>
        </div>

        <p class="cover-bio">
          像一间可以慢慢翻阅的小房间。这里夹着技术笔记、灵感碎片与生活里的温柔瞬间，愿每一页都清爽耐看。
        </p>

        <div class="cover-chips">
          <span class="info-chip">✦ {{ posts.length }} 篇记录</span>
          <span class="info-chip">✎ {{ totalWords.toLocaleString() }} 字</span>
          <span class="info-chip sage-chip">☘ 暖调手账模式</span>
        </div>
      </div>
    </div>

    <div class="cover-footer">
      <span class="footer-note">“把有意思的念头贴进纸页里，留给以后的自己。”</span>
      <div class="cover-actions">
        <a :href="withBase('/posts/')" class="btn-journal-primary">翻开时间线</a>
        <a :href="withBase('/about')" class="btn-journal-ghost">关于这本手账</a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.journal-cover {
  position: relative;
  margin-top: 1.25rem;
  padding: 2rem 2.1rem 1.75rem;
  border-radius: 18px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.tape-left {
  top: -10px;
  left: 28px;
  transform: rotate(-5deg);
}

.tape-right {
  top: -10px;
  right: 32px;
  width: 72px;
  transform: rotate(4deg);
}

.cover-stamp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.35rem;
  font-family: var(--vp-font-family-mono);
  font-size: 0.74rem;
  letter-spacing: 0.08em;
  color: var(--vp-c-text-3);
}

.journal-stamp {
  padding: 0.14rem 0.52rem;
  border: 1px dashed var(--journal-paper-hover-border);
  border-radius: 6px;
  color: var(--vp-c-brand-1);
}

.cover-body {
  display: flex;
  align-items: center;
  gap: 1.6rem;
}

.polaroid-avatar {
  flex-shrink: 0;
  padding: 0.45rem 0.45rem 0.55rem;
  background: var(--vp-c-bg);
  border: 1px solid var(--journal-paper-border);
  border-radius: 12px;
  box-shadow: 0 6px 16px rgba(58, 42, 24, 0.09);
  transform: rotate(-3deg);
  transition: transform 0.25s ease;
  text-align: center;
}

.journal-cover:hover .polaroid-avatar {
  transform: rotate(-1deg) translateY(-2px);
}

.polaroid-inner {
  width: 74px;
  height: 74px;
  border-radius: 8px;
  background: linear-gradient(135deg, #cf834c 0%, #9f5626 100%);
  color: #fffdf8;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--vp-font-family-serif);
  font-size: 2rem;
  font-weight: 700;
}

.polaroid-caption {
  display: block;
  margin-top: 0.35rem;
  font-family: var(--vp-font-family-mono);
  font-size: 0.7rem;
  color: var(--vp-c-text-3);
}

.cover-info {
  flex: 1;
  min-width: 0;
}

.title-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.7rem;
}

.cover-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-family: var(--vp-font-family-serif);
  font-size: 1.72rem !important;
  font-weight: 700 !important;
  line-height: 1.3 !important;
  color: var(--vp-c-text-1);
}

.mood-tag {
  display: inline-flex;
  align-items: center;
  padding: 0.18rem 0.62rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 500;
  background: var(--badge-bg);
  color: var(--badge-text);
}

.cover-bio {
  margin: 0.65rem 0 0 !important;
  font-size: 0.96rem;
  line-height: 1.78;
  color: var(--vp-c-text-2);
}

.cover-chips {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.95rem;
}

.info-chip {
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
  padding: 0.2rem 0.62rem;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  border: 1px solid var(--journal-paper-border);
}

.sage-chip {
  background: var(--sage-bg);
  color: var(--sage-text);
  border-color: transparent;
}

.cover-footer {
  margin-top: 1.5rem;
  padding-top: 1.15rem;
  border-top: 1px dashed var(--vp-c-divider);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.9rem;
}

.footer-note {
  font-family: var(--vp-font-family-serif);
  font-size: 0.88rem;
  color: var(--vp-c-text-3);
}

.cover-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.btn-journal-primary,
.btn-journal-ghost {
  display: inline-flex;
  align-items: center;
  padding: 0.46rem 1.02rem;
  border-radius: 10px;
  font-size: 0.86rem;
  font-weight: 500;
  text-decoration: none !important;
  transition: transform 0.18s ease, background-color 0.18s ease, border-color 0.18s ease;
}

.btn-journal-primary {
  background: var(--vp-c-brand-1);
  color: #fffdf8 !important;
}

.dark .btn-journal-primary {
  color: #181410 !important;
}

.btn-journal-primary:hover {
  background: var(--vp-c-brand-2);
  transform: translateY(-1px);
}

.btn-journal-ghost {
  background: transparent;
  color: var(--vp-c-text-1) !important;
  border: 1px solid var(--journal-paper-border);
}

.btn-journal-ghost:hover {
  border-color: var(--journal-paper-hover-border);
  background: var(--vp-c-bg-soft);
  transform: translateY(-1px);
}

@media (max-width: 640px) {
  .journal-cover {
    padding: 1.5rem 1.35rem;
  }

  .cover-body {
    flex-direction: column;
    align-items: flex-start;
    gap: 1.1rem;
  }

  .cover-title {
    font-size: 1.45rem !important;
  }
}
</style>
