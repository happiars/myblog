<script setup lang="ts">
import { friendsList } from '../../../data/friends'
</script>

<template>
  <div class="friends-page">
    <section class="friends-banner glass-panel">
      <h1 class="fb-title">友情链接</h1>
      <p class="fb-sub">
        欢迎串门！这里收藏着常去逛的宝藏小站与灵感来源，也欢迎在评论区或 GitHub 交换友链。
      </p>
    </section>

    <div class="friends-grid">
      <a
        v-for="f in friendsList"
        :key="f.url"
        :href="f.url"
        target="_blank"
        rel="noopener noreferrer"
        class="friend-card glass-panel"
      >
        <div class="f-avatar">
          <img v-if="f.avatar" :src="f.avatar" :alt="f.name" />
          <span v-else>{{ f.name.slice(0, 1).toUpperCase() }}</span>
        </div>
        <div class="f-body">
          <div class="f-top">
            <span class="f-name">{{ f.name }}</span>
            <span v-if="f.tag" class="f-tag">{{ f.tag }}</span>
          </div>
          <p class="f-bio">{{ f.bio }}</p>
        </div>
      </a>
    </div>

    <section class="exchange-card glass-panel">
      <h3>交换友链 · 本站信息</h3>
      <ul>
        <li><strong>名称</strong>：happiars 的博客</li>
        <li><strong>地址</strong>：<code>https://happiars.github.io/myblog/</code></li>
        <li><strong>简介</strong>：毛玻璃风个人数字花园，记录技术笔记与日常说说。</li>
      </ul>
      <p class="exchange-tip">
        在 <code>docs/data/friends.ts</code> 中添加一条记录并推送即可自动展示。
      </p>
    </section>
  </div>
</template>

<style scoped>
.friends-page {
  margin-top: 0.75rem;
}

.friends-banner {
  padding: 1.65rem 1.8rem;
  border-radius: 18px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.fb-title {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: 1.55rem !important;
  font-weight: 700 !important;
  color: var(--vp-c-text-1);
}

.fb-sub {
  margin: 0.45rem 0 0 !important;
  font-size: 0.92rem;
  color: var(--vp-c-text-2);
}

.friends-grid {
  margin-top: 1.35rem;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 1rem;
}

.friend-card {
  display: flex;
  align-items: flex-start;
  gap: 0.9rem;
  padding: 1.2rem 1.25rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
  text-decoration: none !important;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.friend-card:hover {
  transform: translateY(-3px);
  border-color: var(--journal-paper-hover-border);
  box-shadow: var(--journal-hover-shadow);
}

.f-avatar {
  flex-shrink: 0;
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--vp-c-brand-1), #a855f7);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1.15rem;
  overflow: hidden;
}

.f-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.f-body {
  flex: 1;
  min-width: 0;
}

.f-top {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.f-name {
  font-weight: 600;
  font-size: 0.98rem;
  color: var(--vp-c-text-1);
}

.f-tag {
  font-size: 0.72rem;
  padding: 0.1rem 0.48rem;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--badge-text);
}

.f-bio {
  margin: 0.35rem 0 0 !important;
  font-size: 0.84rem;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}

.exchange-card {
  margin-top: 1.5rem;
  padding: 1.35rem 1.5rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.exchange-card h3 {
  margin: 0 0 0.65rem !important;
  font-size: 1rem;
  color: var(--vp-c-text-1);
}

.exchange-card ul {
  margin: 0;
  padding-left: 1.2rem;
  font-size: 0.88rem;
  color: var(--vp-c-text-2);
  line-height: 1.8;
}

.exchange-tip {
  margin: 0.75rem 0 0 !important;
  font-size: 0.8rem;
  color: var(--vp-c-text-3);
}
</style>
