<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { PaperPlaneGame } from '../utils/paperPlaneGame'

interface CharacterSpec {
  id: string
  name: string
  url: string
  scaleFactor: number
  anchorY: number
  greeting: string
  lines: string[]
  motions: string[]
}

const CHARACTERS: CharacterSpec[] = [
  {
    id: 'mao',
    name: '魔法少女 Mao',
    url: '/live2d/models/Mao/Mao.model3.json',
    scaleFactor: 0.92,
    anchorY: 0.96,
    greeting: '锵锵！魔法少女 Mao 登场！点 ✈ 试试纸飞机魔法吧～',
    lines: [
      '让我用魔法帮你把 Bug 全部变没！',
      '点 ✈ 就能把整个网页变成纸飞机靶场哦！',
      '点旁边的 👗 可以召唤大肥鱼鲸鱼娘出来玩～',
      '这本暖暖的手账本，魔力值很高呢！'
    ],
    motions: ['Tap', 'Idle']
  },
  {
    id: 'whale',
    name: 'DeepSeek 鲸鱼娘',
    url: '/live2d/model/c_0120.model3.json',
    scaleFactor: 0.9,
    anchorY: 1,
    greeting: '咕噜咕噜～DeepSeek 鲸鱼娘报到！点 ✈ 起飞开火！',
    lines: [
      '欢迎来到 happiars 的手账本呀～',
      '戳我干嘛呀，再戳我就吹泡泡给你看！',
      '点旁边的 ✈ 按钮，变身纸飞机随时随地开火！',
      '点 👗 可以换回魔法少女 Mao 哦～'
    ],
    motions: ['bubble', 'splash', 'selfie', 'selfieQuick', 'ketchup', 'openLid', 'aidale']
  }
]

const STORAGE_KEY = 'happiars-blog-live2d-char'

const canvasRef = ref<HTMLCanvasElement | null>(null)
const isHidden = ref(false)
const isPlayingGame = ref(false)
const isSwitching = ref(false)
const loadError = ref(false)
const bubbleText = ref('')
const currentIdx = ref(0)

const currentChar = computed(() => CHARACTERS[currentIdx.value])

let bubbleTimer: ReturnType<typeof setTimeout> | null = null
let pixiApp: any = null
let live2dModel: any = null
let activeGame: PaperPlaneGame | null = null

const STAGE_WIDTH = 240
const STAGE_HEIGHT = 290

function say(text: string, duration = 3800) {
  bubbleText.value = text
  if (bubbleTimer) clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => {
    bubbleText.value = ''
  }, duration)
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve()
        return
      }
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error(`Failed: ${src}`)), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = src
    script.async = false
    script.onload = () => {
      script.dataset.loaded = 'true'
      resolve()
    }
    script.onerror = () => reject(new Error(`Failed: ${src}`))
    document.head.appendChild(script)
  })
}

function playRandomAction() {
  const char = currentChar.value
  const line = char.lines[Math.floor(Math.random() * char.lines.length)]
  say(line)
  if (live2dModel && char.motions.length > 0) {
    const motion = char.motions[Math.floor(Math.random() * char.motions.length)]
    try {
      live2dModel.motion(motion)
    } catch {
      // 忽略部分模型未定义该动作组的情况
    }
  }
}

async function loadCharacterModel(idx: number, announce = true) {
  if (!pixiApp || isSwitching.value) return
  isSwitching.value = true
  loadError.value = false

  const char = CHARACTERS[idx]
  try {
    const PIXI = (window as any).PIXI
    if (live2dModel) {
      pixiApp.stage.removeChild(live2dModel)
      live2dModel.destroy()
      live2dModel = null
    }

    const modelUrl = withBase(char.url)
    const model = await PIXI.live2d.Live2DModel.from(modelUrl, {
      autoInteract: true
    })

    const scale =
      Math.min(STAGE_WIDTH / model.width, STAGE_HEIGHT / model.height) * char.scaleFactor
    model.scale.set(scale)
    model.anchor.set(0.5, char.anchorY)
    model.position.set(STAGE_WIDTH * 0.5, STAGE_HEIGHT)

    model.on('hit', (hitAreas: string[]) => {
      if (hitAreas.includes('Head')) {
        say(`摸摸 ${char.name} 的头～`, 2800)
      } else {
        playRandomAction()
      }
    })

    pixiApp.stage.addChild(model)
    live2dModel = model
    currentIdx.value = idx
    try {
      localStorage.setItem(STORAGE_KEY, char.id)
    } catch {
      // 忽略隐私模式限制
    }

    if (announce && !isHidden.value && !isPlayingGame.value) {
      say(char.greeting, 4200)
    }
  } catch (err) {
    console.warn('[WhaleCompanion] Failed to load model:', char.name, err)
    loadError.value = true
  } finally {
    isSwitching.value = false
  }
}

function switchCharacter() {
  if (isSwitching.value) return
  const next = (currentIdx.value + 1) % CHARACTERS.length
  say(`正在切换为「${CHARACTERS[next].name}」…`, 2000)
  loadCharacterModel(next, true)
}

function launchPaperPlane() {
  if (isPlayingGame.value) return
  say('变身纸飞机，起飞开火！✈', 1400)
  isPlayingGame.value = true
  if (pixiApp?.ticker) {
    pixiApp.ticker.stop()
  }

  const rect = canvasRef.value?.getBoundingClientRect()
  const startX = rect ? rect.left + rect.width * 0.55 : 140
  const startY = rect ? rect.top + rect.height * 0.45 : window.innerHeight - 160

  activeGame = new PaperPlaneGame({
    startX,
    startY,
    onExit: ({ score, destroyed }) => {
      isPlayingGame.value = false
      activeGame = null
      if (pixiApp?.ticker) {
        pixiApp.ticker.start()
        pixiApp.renderer?.render(pixiApp.stage)
      }
      if (destroyed > 0) {
        say(`返航啦！刚才击碎了 ${destroyed} 个目标，拿到 ${score} 分，页面已经乖乖复原～`, 4800)
      } else {
        say('安全返航！想玩随时再点 ✈ 哦～', 3200)
      }
    }
  })
  activeGame.start()
}

function toggleHide() {
  isHidden.value = !isHidden.value
  if (isHidden.value) {
    pixiApp?.ticker?.stop()
  } else {
    pixiApp?.ticker?.start()
    pixiApp?.renderer?.render(pixiApp.stage)
    say('我回来啦～继续陪你逛手账！', 3000)
  }
}

async function initLive2D() {
  if (typeof window === 'undefined' || !canvasRef.value) return

  if (window.innerWidth < 768) {
    isHidden.value = true
  }

  try {
    const savedId = localStorage.getItem(STORAGE_KEY)
    const foundIdx = CHARACTERS.findIndex((c) => c.id === savedId)
    if (foundIdx >= 0) {
      currentIdx.value = foundIdx
    }
  } catch {
    // 忽略
  }

  try {
    await loadScript(withBase('/live2d/vendor/live2dcubismcore.min.js'))
    await loadScript(withBase('/live2d/vendor/pixi.min.js'))
    await loadScript(withBase('/live2d/vendor/cubism4.min.js'))

    const PIXI = (window as any).PIXI
    if (!PIXI || !PIXI.live2d) {
      throw new Error('PIXI Live2D runtime unavailable')
    }

    pixiApp = new PIXI.Application({
      view: canvasRef.value,
      width: STAGE_WIDTH,
      height: STAGE_HEIGHT,
      transparent: true,
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true
    })

    await loadCharacterModel(currentIdx.value, true)
  } catch (err) {
    console.warn('[WhaleCompanion] Live2D init failed:', err)
    loadError.value = true
  }
}

onMounted(() => {
  initLive2D()
})

onBeforeUnmount(() => {
  if (bubbleTimer) clearTimeout(bubbleTimer)
  if (activeGame) activeGame.stop()
  if (pixiApp) {
    pixiApp.destroy(false, { children: true })
    pixiApp = null
  }
})
</script>

<template>
  <div class="whale-dock" data-whale-companion="true">
    <!-- 折叠态迷你召唤按钮 -->
    <button
      v-if="isHidden && !isPlayingGame"
      type="button"
      class="summon-pill"
      @click="toggleHide"
    >
      <span>✨</span>
      <span>召唤看板娘</span>
    </button>

    <!-- 展开态左下角动态小人（用 opacity 替代 display:none，避免 WebGL 上下文异常） -->
    <div
      class="companion-stage"
      :class="{ 'is-dormant': isHidden || isPlayingGame }"
    >
      <!-- 手账风对话气泡 -->
      <Transition name="bubble-fade">
        <div v-if="bubbleText" class="speech-bubble">
          {{ bubbleText }}
        </div>
      </Transition>

      <!-- 右侧悬浮小工具栏 -->
      <div class="companion-tools">
        <button
          type="button"
          class="tool-btn plane-btn"
          title="变身纸飞机随时随地开火！"
          @click="launchPaperPlane"
        >
          ✈
        </button>
        <button
          type="button"
          class="tool-btn"
          :title="`切换角色（当前：${currentChar.name}）`"
          @click="switchCharacter"
        >
          👗
        </button>
        <button
          type="button"
          class="tool-btn"
          title="戳一戳 / 互动动作"
          @click="playRandomAction"
        >
          💬
        </button>
        <button
          type="button"
          class="tool-btn"
          title="先去休息（收起）"
          @click="toggleHide"
        >
          ✕
        </button>
      </div>

      <!-- Live2D 画布 -->
      <canvas
        ref="canvasRef"
        class="live2d-canvas"
        @click="playRandomAction"
      ></canvas>

      <div v-if="loadError" class="fallback-badge" @click="launchPaperPlane">
        ✨ 看板娘（点 ✈ 变纸飞机）
      </div>
    </div>
  </div>
</template>

<style scoped>
.whale-dock {
  position: fixed;
  left: 12px;
  bottom: 0;
  z-index: 45;
  pointer-events: none;
}

.summon-pill {
  pointer-events: auto;
  margin-bottom: 18px;
  margin-left: 6px;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.5rem 0.9rem;
  border-radius: 999px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-hover-shadow);
  color: var(--vp-c-text-1);
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease;
}

.summon-pill:hover {
  transform: translateY(-2px);
  border-color: var(--journal-paper-hover-border);
}

.companion-stage {
  position: relative;
  width: 240px;
  height: 290px;
  pointer-events: none;
  opacity: 1;
  transform: translateY(0);
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.companion-stage.is-dormant {
  opacity: 0;
  transform: translateY(14px);
  visibility: hidden;
  pointer-events: none !important;
}

.companion-stage.is-dormant .live2d-canvas,
.companion-stage.is-dormant .companion-tools {
  pointer-events: none !important;
}

.live2d-canvas {
  display: block;
  width: 240px;
  height: 290px;
  pointer-events: auto;
  cursor: pointer;
}

.speech-bubble {
  position: absolute;
  left: 14px;
  bottom: 274px;
  max-width: 230px;
  padding: 0.55rem 0.85rem;
  border-radius: 14px 14px 14px 4px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-hover-shadow);
  color: var(--vp-c-text-1);
  font-size: 0.8rem;
  line-height: 1.55;
  pointer-events: none;
}

.companion-tools {
  position: absolute;
  right: -6px;
  bottom: 42px;
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
  pointer-events: auto;
  opacity: 0.9;
  transition: opacity 0.2s ease;
}

.companion-stage:hover .companion-tools {
  opacity: 1;
}

.tool-btn {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid var(--journal-paper-border);
  background: var(--journal-paper-bg);
  box-shadow: var(--journal-shadow);
  color: var(--vp-c-text-1);
  font-size: 0.92rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.18s ease, background-color 0.18s ease, border-color 0.18s ease;
}

.tool-btn:hover {
  transform: translateX(2px) scale(1.06);
  border-color: var(--journal-paper-hover-border);
}

.plane-btn {
  background: var(--vp-c-brand-1);
  color: #fffdf8;
  border-color: transparent;
}

.dark .plane-btn {
  color: #181410;
}

.plane-btn:hover {
  background: var(--vp-c-brand-2);
}

.fallback-badge {
  position: absolute;
  left: 10px;
  bottom: 18px;
  pointer-events: auto;
  padding: 0.5rem 0.85rem;
  border-radius: 12px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  font-size: 0.82rem;
  cursor: pointer;
}

.bubble-fade-enter-active,
.bubble-fade-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.bubble-fade-enter-from,
.bubble-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
