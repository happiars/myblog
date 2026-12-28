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

interface TodoItem {
  id: string
  text: string
  done: boolean
}

const CHARACTERS: CharacterSpec[] = [
  {
    id: 'mao',
    name: '魔法少女 Mao',
    url: '/live2d/models/Mao/Mao.model3.json',
    scaleFactor: 0.92,
    anchorY: 0.96,
    greeting: '锵锵！魔法少女 Mao 登场！按住我可以自由拖动，点 ✈ 变身纸飞机开火～',
    lines: [
      '让我用魔法帮你把 Bug 全部变没！',
      '点 ✈ 就能把整个网页变成纸飞机靶场哦！',
      '点旁边的 👗 可以召唤大肥鱼鲸鱼娘出来玩～',
      '点 ☑ 可以打开你的随身待办小清单哦！',
      '毛玻璃配壁纸，今天的心情也通透起来啦✨'
    ],
    motions: ['Tap', 'Idle']
  },
  {
    id: 'whale',
    name: 'DeepSeek 鲸鱼娘',
    url: '/live2d/model/c_0120.model3.json',
    scaleFactor: 0.9,
    anchorY: 1,
    greeting: '咕噜咕噜～DeepSeek 鲸鱼娘报到！按住我拖去哪都行，点 ✈ 起飞开火！',
    lines: [
      '欢迎来到 happiars 的毛玻璃空间呀～',
      '戳我干嘛呀，再戳我就吹泡泡给你看！',
      '点旁边的 ✈ 按钮，变身纸飞机随时随地开火！',
      '点 👗 可以换回魔法少女 Mao 哦～',
      '今天有没有按时喝水？记得勾掉待办事项呀 ☑'
    ],
    motions: ['bubble', 'splash', 'selfie', 'selfieQuick', 'ketchup', 'openLid', 'aidale']
  }
]

const STORAGE_CHAR_KEY = 'happiars-blog-live2d-char'
const STORAGE_POS_KEY = 'happiars-blog-live2d-pos'
const STORAGE_TODO_KEY = 'happiars-blog-pet-todos'
const STORAGE_CHATTER_KEY = 'happiars-blog-pet-chatter'

const dockRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const isHidden = ref(false)
const isCompactScreen = ref(false)
const isPlayingGame = ref(false)
const isSwitching = ref(false)
const loadError = ref(false)
const bubbleText = ref('')
const currentIdx = ref(0)

// 自由拖拽位置状态（x: 距左侧 px, y: 距底部 px）
const posX = ref(12)
const posY = ref(0)
const isDragging = ref(false)
let dragStartX = 0
let dragStartY = 0
let dragOrigX = 12
let dragOrigY = 0
let dragMoved = false

// 定时碎碎念
const chatterEnabled = ref(true)
let chatterTimer: ReturnType<typeof setInterval> | null = null

// 随身待办清单
const showTodo = ref(false)
const todoInput = ref('')
const todos = ref<TodoItem[]>([
  { id: 't-1', text: '试试点击 ✈ 玩一局纸飞机开火', done: false },
  { id: 't-2', text: '点右下角 🖼 切换壁纸欣赏', done: false }
])

const currentChar = computed(() => CHARACTERS[currentIdx.value])
const pendingTodoCount = computed(() => todos.value.filter((t) => !t.done).length)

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

function saveTodos() {
  try {
    localStorage.setItem(STORAGE_TODO_KEY, JSON.stringify(todos.value))
  } catch {
    // 忽略
  }
}

function addTodo() {
  const txt = todoInput.value.trim()
  if (!txt) return
  todos.value.unshift({
    id: `t-${Date.now()}`,
    text: txt,
    done: false
  })
  todoInput.value = ''
  saveTodos()
}

function toggleTodo(id: string) {
  const item = todos.value.find((t) => t.id === id)
  if (!item) return
  item.done = !item.done
  saveTodos()
  if (item.done) {
    say('太棒啦！又完成一件小事 ✨', 2400)
  }
}

function removeTodo(id: string) {
  todos.value = todos.value.filter((t) => t.id !== id)
  saveTodos()
}

function toggleChatter() {
  chatterEnabled.value = !chatterEnabled.value
  try {
    localStorage.setItem(STORAGE_CHATTER_KEY, chatterEnabled.value ? '1' : '0')
  } catch {
    // 忽略
  }
  restartChatterTimer()
  say(chatterEnabled.value ? '定时碎碎念已开启～我会偶尔陪你聊两句' : '已切换为安静陪伴模式 🤫', 2800)
}

function restartChatterTimer() {
  if (chatterTimer) {
    clearInterval(chatterTimer)
    chatterTimer = null
  }
  if (!chatterEnabled.value) return
  chatterTimer = setInterval(() => {
    if (!isHidden.value && !isPlayingGame.value && !bubbleText.value) {
      const lines = currentChar.value.lines
      say(lines[Math.floor(Math.random() * lines.length)], 3600)
    }
  }, 28000)
}

// 拖拽处理（展开态看板娘 & 收起态胶囊均支持全屏自由拖拽，区分轻点与拖动）
function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return
  isDragging.value = true
  dragMoved = false
  dragStartX = e.clientX
  dragStartY = e.clientY
  dragOrigX = posX.value
  dragOrigY = posY.value
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!isDragging.value) return
  const dx = e.clientX - dragStartX
  const dy = e.clientY - dragStartY
  if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
    dragMoved = true
  }
  if (!dragMoved) return

  const boxW = isHidden.value ? 128 : STAGE_WIDTH + 40
  const boxH = isHidden.value ? 46 : STAGE_HEIGHT + 40
  const maxX = Math.max(8, window.innerWidth - boxW - 8)
  const maxY = Math.max(8, window.innerHeight - boxH - 8)
  posX.value = Math.min(maxX, Math.max(8, dragOrigX + dx))
  posY.value = Math.min(maxY, Math.max(0, dragOrigY - dy))
}

function onPointerUp(e: PointerEvent) {
  if (!isDragging.value) return
  isDragging.value = false
  try {
    ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
  } catch {
    // 忽略
  }
  if (dragMoved) {
    try {
      localStorage.setItem(STORAGE_POS_KEY, JSON.stringify({ x: posX.value, y: posY.value }))
    } catch {
      // 忽略
    }
  } else if (isHidden.value) {
    toggleHide()
  } else {
    playRandomAction()
  }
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
      // 忽略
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

    pixiApp.stage.addChild(model)
    live2dModel = model
    currentIdx.value = idx
    try {
      localStorage.setItem(STORAGE_CHAR_KEY, char.id)
    } catch {
      // 忽略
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
  showTodo.value = false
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

function notifyCompanionState() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent('blog-companion-state', {
      detail: { visible: !isHidden.value }
    })
  )
}

function clampForExpanded(x: number, y: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y }
  // 留出右侧 48px 给工具栏按钮、顶部 76px 给对话气泡与导航栏
  const maxX = Math.max(12, window.innerWidth - STAGE_WIDTH - 48)
  const maxY = Math.max(0, window.innerHeight - STAGE_HEIGHT - 76)
  return {
    x: Math.min(maxX, Math.max(12, x)),
    y: Math.min(maxY, Math.max(0, y))
  }
}

function toggleHide() {
  isHidden.value = !isHidden.value
  if (isHidden.value) {
    showTodo.value = false
    pixiApp?.ticker?.stop()
  } else {
    // 展开时自动把位置丝滑调整到最合适的安全区域，避免看板娘/工具栏/气泡超出屏幕
    const safe = clampForExpanded(posX.value, posY.value)
    posX.value = safe.x
    posY.value = safe.y
    try {
      localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(safe))
    } catch {
      // 忽略
    }
    pixiApp?.ticker?.start()
    pixiApp?.renderer?.render(pixiApp.stage)
    say('我回来啦～继续陪你逛博客！', 3000)
  }
  notifyCompanionState()
}

function onViewportResize() {
  isCompactScreen.value = window.innerWidth < 960
}

async function initLive2D() {
  if (typeof window === 'undefined' || !canvasRef.value) return

  isCompactScreen.value = window.innerWidth < 960
  if (window.innerWidth < 960) {
    isHidden.value = true
  }
  notifyCompanionState()

  try {
    const savedId = localStorage.getItem(STORAGE_CHAR_KEY)
    const foundIdx = CHARACTERS.findIndex((c) => c.id === savedId)
    if (foundIdx >= 0) currentIdx.value = foundIdx

    const savedPos = localStorage.getItem(STORAGE_POS_KEY)
    if (savedPos) {
      const parsed = JSON.parse(savedPos)
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        posX.value = Math.min(Math.max(0, parsed.x), Math.max(12, window.innerWidth - STAGE_WIDTH - 24))
        posY.value = Math.min(Math.max(0, parsed.y), Math.max(0, window.innerHeight - STAGE_HEIGHT - 20))
      }
    }

    const savedTodos = localStorage.getItem(STORAGE_TODO_KEY)
    if (savedTodos) {
      const parsedTodos = JSON.parse(savedTodos)
      if (Array.isArray(parsedTodos)) todos.value = parsedTodos
    }

    const savedChatter = localStorage.getItem(STORAGE_CHATTER_KEY)
    if (savedChatter === '0') chatterEnabled.value = false
  } catch {
    // 忽略
  }

  restartChatterTimer()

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

function onOutsideClick(e: PointerEvent) {
  if (!showTodo.value) return
  if (dockRef.value && !dockRef.value.contains(e.target as Node)) {
    showTodo.value = false
  }
}

onMounted(() => {
  initLive2D()
  window.addEventListener('resize', onViewportResize)
  window.addEventListener('blog-toggle-companion', toggleHide)
  document.addEventListener('pointerdown', onOutsideClick)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onViewportResize)
  window.removeEventListener('blog-toggle-companion', toggleHide)
  document.removeEventListener('pointerdown', onOutsideClick)
  if (bubbleTimer) clearTimeout(bubbleTimer)
  if (chatterTimer) clearInterval(chatterTimer)
  if (activeGame) activeGame.stop()
  if (pixiApp) {
    pixiApp.destroy(false, { children: true })
    pixiApp = null
  }
})
</script>

<template>
  <!-- 随身待办弹窗展开时的透明拦截层：点框外只收起，不误触页面链接 -->
  <div
    v-if="showTodo"
    class="todo-click-shield"
    aria-hidden="true"
    @pointerdown.stop.prevent="showTodo = false"
    @click.stop.prevent="showTodo = false"
  ></div>

  <div
    ref="dockRef"
    class="whale-dock"
    :class="{ 'is-dragging': isDragging }"
    data-whale-companion="true"
    :style="{ left: `${posX}px`, bottom: `${posY}px` }"
  >
    <!-- 折叠态迷你召唤按钮（按住可自由拖动到屏幕任意位置，轻点召唤看板娘） -->
    <button
      v-if="isHidden && !isPlayingGame && !isCompactScreen"
      type="button"
      class="summon-pill"
      :class="{ 'is-dragging': isDragging }"
      title="按住可自由拖动，轻点召唤看板娘"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
    >
      <span>✨</span>
      <span>召唤看板娘</span>
    </button>

    <!-- 展开态动态看板娘 -->
    <div
      class="companion-stage"
      :class="{ 'is-dormant': isHidden || isPlayingGame, 'is-dragging': isDragging }"
    >
      <!-- 随身本地待办小清单 -->
      <Transition name="bubble-fade">
        <div v-if="showTodo" class="todo-popover glass-panel">
          <div class="todo-head">
            <span>☑ 随身待办 ({{ pendingTodoCount }})</span>
            <button type="button" class="todo-close" @click="showTodo = false">✕</button>
          </div>
          <div class="todo-add-row">
            <input
              v-model="todoInput"
              type="text"
              class="todo-input"
              placeholder="记一件小事，回车添加..."
              @keyup.enter="addTodo"
            />
            <button type="button" class="todo-add-btn" @click="addTodo">+</button>
          </div>
          <ul class="todo-list">
            <li v-if="todos.length === 0" class="todo-empty">暂无待办，轻松一下吧 ☕</li>
            <li v-for="t in todos" :key="t.id" class="todo-item" :class="{ done: t.done }">
              <label class="todo-label">
                <input type="checkbox" :checked="t.done" @change="toggleTodo(t.id)" />
                <span>{{ t.text }}</span>
              </label>
              <button type="button" class="todo-del" @click="removeTodo(t.id)">×</button>
            </li>
          </ul>
        </div>
      </Transition>

      <!-- 对话气泡 -->
      <Transition name="bubble-fade">
        <div v-if="bubbleText && !showTodo" class="speech-bubble">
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
          :class="{ active: showTodo }"
          title="随身本地待办清单"
          @click="showTodo = !showTodo"
        >
          ☑
        </button>
        <button
          type="button"
          class="tool-btn"
          :title="chatterEnabled ? '关闭定时碎碎念' : '开启定时碎碎念'"
          @click="toggleChatter"
        >
          {{ chatterEnabled ? '🔔' : '🔕' }}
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

      <!-- 支持自由拖拽的 Live2D 画布 -->
      <canvas
        ref="canvasRef"
        class="live2d-canvas"
        title="按住可自由拖动，轻点互动"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
      ></canvas>

      <div v-if="loadError" class="fallback-badge" @click="launchPaperPlane">
        ✨ 看板娘（点 ✈ 变纸飞机）
      </div>
    </div>
  </div>
</template>

<style scoped>
.todo-click-shield {
  position: fixed;
  inset: 0;
  z-index: 44;
  background: transparent;
  cursor: default;
}

.whale-dock {
  position: fixed;
  z-index: 45;
  pointer-events: none;
  transition: left 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    bottom 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.whale-dock.is-dragging {
  transition: none;
}

.summon-pill {
  position: absolute;
  left: 0;
  bottom: 0;
  pointer-events: auto;
  margin: 0;
  white-space: nowrap;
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
  cursor: grab;
  touch-action: none;
  user-select: none;
  transition: transform 0.2s ease, border-color 0.2s ease;
}

.summon-pill.is-dragging {
  cursor: grabbing;
  transition: none;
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

.companion-stage.is-dragging {
  transition: none;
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
  cursor: grab;
  touch-action: none;
}

.is-dragging .live2d-canvas {
  cursor: grabbing;
}

.speech-bubble {
  position: absolute;
  left: 14px;
  bottom: 276px;
  max-width: 235px;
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

.todo-popover {
  position: absolute;
  left: 10px;
  bottom: 274px;
  width: 256px;
  padding: 0.85rem 0.95rem;
  border-radius: 16px;
  background: var(--journal-paper-bg);
  border: 1px solid var(--journal-paper-border);
  box-shadow: var(--journal-hover-shadow);
  pointer-events: auto;
}

.todo-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--vp-c-text-1);
  margin-bottom: 0.6rem;
}

.todo-close {
  border: none;
  background: transparent;
  color: var(--vp-c-text-3);
  cursor: pointer;
}

.todo-add-row {
  display: flex;
  gap: 0.35rem;
  margin-bottom: 0.6rem;
}

.todo-input {
  flex: 1;
  min-width: 0;
  padding: 0.34rem 0.55rem;
  border-radius: 8px;
  border: 1px solid var(--journal-paper-border);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 0.78rem;
  outline: none;
}

.todo-add-btn {
  width: 28px;
  border-radius: 8px;
  border: none;
  background: var(--vp-c-brand-1);
  color: #fff;
  font-weight: 700;
  cursor: pointer;
}

.todo-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 160px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
}

.todo-empty {
  font-size: 0.78rem;
  color: var(--vp-c-text-3);
  text-align: center;
  padding: 0.5rem 0;
}

.todo-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  font-size: 0.8rem;
  color: var(--vp-c-text-1);
}

.todo-item.done span {
  text-decoration: line-through;
  color: var(--vp-c-text-3);
}

.todo-label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  cursor: pointer;
  flex: 1;
  min-width: 0;
}

.todo-del {
  border: none;
  background: transparent;
  color: var(--vp-c-text-3);
  cursor: pointer;
  font-size: 0.9rem;
}

.companion-tools {
  position: absolute;
  right: -8px;
  bottom: 24px;
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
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
  font-size: 0.9rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.18s ease, background-color 0.18s ease, border-color 0.18s ease;
}

.tool-btn:hover,
.tool-btn.active {
  transform: translateX(2px) scale(1.06);
  border-color: var(--journal-paper-hover-border);
}

.plane-btn {
  background: var(--vp-c-brand-1);
  color: #fff;
  border-color: transparent;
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
