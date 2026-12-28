<script setup lang="ts">
import { computed } from 'vue'
import { data as posts } from '../../posts.data.mts'
import { momentsData } from '../../../data/moments'

interface DayCell {
  date: string
  count: number
  level: 0 | 1 | 2 | 3
}

const WEEKS = 18

const heatmapData = computed(() => {
  const counts = new Map<string, number>()

  for (const p of posts) {
    if (p.date.string) {
      counts.set(p.date.string, (counts.get(p.date.string) || 0) + 1)
    }
  }
  for (const m of momentsData) {
    const day = m.date.slice(0, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      counts.set(day, (counts.get(day) || 0) + 1)
    }
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const totalDays = WEEKS * 7
  const start = new Date(today)
  start.setDate(today.getDate() - (totalDays - 1))

  const weeks: DayCell[][] = []
  let activeDays = 0
  let totalEntries = 0

  for (let w = 0; w < WEEKS; w++) {
    const col: DayCell[] = []
    for (let d = 0; d < 7; d++) {
      const cur = new Date(start)
      cur.setDate(start.getDate() + w * 7 + d)
      const y = cur.getFullYear()
      const m = String(cur.getMonth() + 1).padStart(2, '0')
      const day = String(cur.getDate()).padStart(2, '0')
      const key = `${y}-${m}-${day}`
      const count = counts.get(key) || 0
      if (count > 0) {
        activeDays += 1
        totalEntries += count
      }
      const level: DayCell['level'] = count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : 3
      col.push({ date: key, count, level })
    }
    weeks.push(col)
  }

  return { weeks, activeDays, totalEntries }
})
</script>

<template>
  <section class="heatmap-card glass-panel">
    <div class="hm-head">
      <div class="hm-title">
        <span class="hm-dot"></span>
        <span>写作与说说活跃度</span>
      </div>
      <span class="hm-summary">
        近 {{ WEEKS }} 周 · 活跃 {{ heatmapData.activeDays }} 天 · 共 {{ heatmapData.totalEntries }} 条记录
      </span>
    </div>

    <div class="hm-grid-scroll">
      <div class="hm-grid">
        <div v-for="(week, wi) in heatmapData.weeks" :key="wi" class="hm-col">
          <div
            v-for="cell in week"
            :key="cell.date"
            class="hm-cell"
            :class="`lv-${cell.level}`"
            :title="`${cell.date}：${cell.count} 条动态/文章`"
          ></div>
        </div>
      </div>
    </div>

    <div class="hm-legend">
      <span>少</span>
      <i class="hm-cell lv-0"></i>
      <i class="hm-cell lv-1"></i>
      <i class="hm-cell lv-2"></i>
      <i class="hm-cell lv-3"></i>
      <span>多</span>
    </div>
  </section>
</template>

<style scoped>
.heatmap-card {
  margin-top: 1.35rem;
  padding: 1.25rem 1.45rem;
  border-radius: 18px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-shadow);
}

.hm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.9rem;
}

.hm-title {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.hm-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--vp-c-brand-1);
}

.hm-summary {
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
}

.hm-grid-scroll {
  overflow-x: auto;
  padding-bottom: 0.25rem;
}

.hm-grid {
  display: inline-flex;
  gap: 5px;
}

.hm-col {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.hm-cell {
  width: 13px;
  height: 13px;
  border-radius: 3.5px;
  transition: transform 0.14s ease;
}

.hm-cell:hover {
  transform: scale(1.2);
}

.hm-cell.lv-0 {
  background: rgba(148, 163, 184, 0.2);
}

.hm-cell.lv-1 {
  background: rgba(79, 110, 247, 0.42);
}

.hm-cell.lv-2 {
  background: rgba(79, 110, 247, 0.72);
}

.hm-cell.lv-3 {
  background: var(--vp-c-brand-1);
}

.dark .hm-cell.lv-0 {
  background: rgba(148, 163, 184, 0.14);
}

.hm-legend {
  margin-top: 0.7rem;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
  font-size: 0.72rem;
  color: var(--vp-c-text-3);
}
</style>
