<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

interface AmbientTrack {
  id: string
  title: string
  subtitle: string
  tempoMs: number
  notes: number[]
  wave: OscillatorType
  chordNotes: number[][]
}

// 100% 原创程序化生成无版权纯音乐（零外链失效、零版权风险）
const TRACKS: AmbientTrack[] = [
  {
    id: 'starlight-piano',
    title: '星海慢板',
    subtitle: '无版权 · 柔和电钢琴',
    tempoMs: 780,
    wave: 'sine',
    notes: [261.63, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63, 293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66],
    chordNotes: [
      [130.81, 196.0, 246.94],
      [146.83, 220.0, 261.63],
      [164.81, 246.94, 293.66],
      [174.61, 220.0, 261.63]
    ]
  },
  {
    id: 'rainy-musicbox',
    title: '雨夜八音盒',
    subtitle: '无版权 · 空灵钟琴',
    tempoMs: 620,
    wave: 'triangle',
    notes: [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 440.0, 392.0, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0],
    chordNotes: [
      [261.63, 329.63],
      [220.0, 261.63],
      [174.61, 220.0],
      [196.0, 246.94]
    ]
  },
  {
    id: 'afternoon-breeze',
    title: '午后微风',
    subtitle: '无版权 · 治愈氛围弦音',
    tempoMs: 920,
    wave: 'sine',
    notes: [220.0, 261.63, 329.63, 392.0, 329.63, 293.66, 261.63, 220.0, 196.0, 246.94, 293.66, 392.0, 329.63, 293.66, 246.94, 220.0],
    chordNotes: [
      [110.0, 164.81, 196.0],
      [130.81, 196.0, 246.94],
      [146.83, 220.0, 261.63],
      [123.47, 196.0, 246.94]
    ]
  }
]

const dockRef = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const isPlaying = ref(false)
const trackIdx = ref(0)
const volume = ref(0.35)

let audioCtx: AudioContext | null = null
let stepTimer: ReturnType<typeof setInterval> | null = null
let stepCount = 0

function ensureAudioCtx(): AudioContext {
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume()
  }
  return audioCtx
}

function playNote(freq: number, durationSec: number, wave: OscillatorType, gainScale: number) {
  if (!audioCtx) return
  const now = audioCtx.currentTime
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  const filter = audioCtx.createBiquadFilter()

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(1600, now)

  osc.type = wave
  osc.frequency.setValueAtTime(freq, now)

  const peak = Math.max(0.002, volume.value * gainScale)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(peak, now + 0.04)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)

  osc.connect(filter)
  filter.connect(gain)
  gain.connect(audioCtx.destination)

  osc.start(now)
  osc.stop(now + durationSec + 0.05)
}

function startPlayback() {
  ensureAudioCtx()
  stopTimerOnly()
  isPlaying.value = true

  const track = TRACKS[trackIdx.value]
  const tick = () => {
    const note = track.notes[stepCount % track.notes.length]
    playNote(note, (track.tempoMs / 1000) * 1.9, track.wave, 0.24)

    // 每 4 拍垫入温暖和弦
    if (stepCount % 4 === 0) {
      const chord = track.chordNotes[Math.floor(stepCount / 4) % track.chordNotes.length]
      for (const cf of chord) {
        playNote(cf, (track.tempoMs / 1000) * 3.8, 'sine', 0.09)
      }
    }
    stepCount += 1
  }

  tick()
  stepTimer = setInterval(tick, track.tempoMs)
}

function stopTimerOnly() {
  if (stepTimer) {
    clearInterval(stepTimer)
    stepTimer = null
  }
}

function stopPlayback() {
  stopTimerOnly()
  isPlaying.value = false
}

function togglePlay() {
  if (isPlaying.value) {
    stopPlayback()
  } else {
    startPlayback()
  }
}

function switchTrack(delta: number) {
  trackIdx.value = (trackIdx.value + delta + TRACKS.length) % TRACKS.length
  stepCount = 0
  if (isPlaying.value) {
    startPlayback()
  }
}

function onOutsideClick(e: PointerEvent) {
  if (!isOpen.value) return
  if (dockRef.value && !dockRef.value.contains(e.target as Node)) {
    isOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onOutsideClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutsideClick)
  stopPlayback()
  if (audioCtx) {
    audioCtx.close().catch(() => {})
    audioCtx = null
  }
})
</script>

<template>
  <div ref="dockRef" class="music-dock">
    <Transition name="pop">
      <div v-if="isOpen" class="music-panel glass-panel">
        <div class="music-head">
          <div class="track-info">
            <span class="track-title">♪ {{ TRACKS[trackIdx].title }}</span>
            <span class="track-sub">{{ TRACKS[trackIdx].subtitle }}</span>
          </div>
          <button type="button" class="m-close" @click="isOpen = false">✕</button>
        </div>

        <div class="music-controls">
          <button type="button" class="ctrl-btn" title="上一首" @click="switchTrack(-1)">⏮</button>
          <button type="button" class="ctrl-btn play-btn" @click="togglePlay">
            {{ isPlaying ? '❚❚' : '▶' }}
          </button>
          <button type="button" class="ctrl-btn" title="下一首" @click="switchTrack(1)">⏭</button>
          <input
            v-model.number="volume"
            type="range"
            min="0.05"
            max="0.8"
            step="0.05"
            class="vol-slider"
            aria-label="音量"
          />
        </div>
      </div>
    </Transition>

    <button
      type="button"
      class="music-trigger glass-panel"
      :class="{ playing: isPlaying }"
      :title="isPlaying ? `播放中：${TRACKS[trackIdx].title}` : '无版权纯音乐 BGM'"
      @click="isOpen = !isOpen"
    >
      <span v-if="isPlaying" class="eq-bars" aria-hidden="true">
        <i></i><i></i><i></i>
      </span>
      <span v-else>♪</span>
    </button>
  </div>
</template>

<style scoped>
.music-dock {
  position: fixed;
  right: 20px;
  bottom: 70px;
  z-index: 42;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.55rem;
}

.music-trigger {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  border: 1px solid var(--journal-paper-border);
  background: var(--journal-paper-bg);
  box-shadow: var(--journal-shadow);
  color: var(--vp-c-text-1);
  font-size: 1.05rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.18s ease, border-color 0.18s ease;
}

.music-trigger:hover {
  transform: translateY(-2px);
  border-color: var(--journal-paper-hover-border);
}

.music-trigger.playing {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.eq-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 14px;
}

.eq-bars i {
  display: block;
  width: 3px;
  border-radius: 2px;
  background: var(--vp-c-brand-1);
  animation: eqPulse 0.9s ease-in-out infinite;
}

.eq-bars i:nth-child(1) {
  height: 6px;
  animation-delay: 0s;
}

.eq-bars i:nth-child(2) {
  height: 13px;
  animation-delay: 0.2s;
}

.eq-bars i:nth-child(3) {
  height: 9px;
  animation-delay: 0.4s;
}

@keyframes eqPulse {
  0%, 100% {
    transform: scaleY(0.45);
  }
  50% {
    transform: scaleY(1);
  }
}

.music-panel {
  width: 248px;
  padding: 0.85rem 1rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-hover-shadow);
}

.music-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.track-info {
  display: flex;
  flex-direction: column;
}

.track-title {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.track-sub {
  font-size: 0.73rem;
  color: var(--vp-c-text-3);
  margin-top: 0.12rem;
}

.m-close {
  border: none;
  background: transparent;
  color: var(--vp-c-text-3);
  cursor: pointer;
}

.music-controls {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.ctrl-btn {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 0.78rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.play-btn {
  background: var(--vp-c-brand-1);
  color: #fff;
  border-color: transparent;
}

.vol-slider {
  flex: 1;
  min-width: 0;
  accent-color: var(--vp-c-brand-1);
}

.pop-enter-active,
.pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(6px) scale(0.97);
}

@media (max-width: 640px) {
  .music-dock {
    right: 14px;
    bottom: 64px;
  }
}
</style>
