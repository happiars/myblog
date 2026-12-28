/**
 * 纸飞机网页射击小游戏（Paper Plane Blaster）
 * 灵感源自经典网页 Asteroids / Kick Ass 彩蛋，零外部依赖、全原生 Canvas 渲染
 * 退出时 100% 恢复所有被击碎的 DOM 元素
 */

interface Bullet {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  violent: boolean
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  alpha: number
  rot: number
  vrot: number
}

interface FloatingText {
  x: number
  y: number
  text: string
  alpha: number
  vy: number
}

interface DestroyedRecord {
  el: HTMLElement
  prevVisibility: string
  prevPointerEvents: string
}

export interface PaperPlaneGameOptions {
  startX?: number
  startY?: number
  onExit?: (stats: { score: number; destroyed: number }) => void
}

const TARGET_TAGS = new Set([
  'P', 'H1', 'H2', 'H3', 'H4', 'LI', 'A', 'SPAN', 'CODE',
  'IMG', 'BUTTON', 'BLOCKQUOTE', 'PRE', 'TIME', 'STRONG', 'EM'
])

// 暴力模式下可一发整块轰碎的卡片/导航/浮窗容器
const VIOLENT_BLOCK_SELECTOR = [
  '.VPNavBar',
  '.VPFooter',
  '.VPDocAsideOutline',
  '.VPDoc.has-aside .content-container',
  '.journal-cover',
  '.journal-card',
  '.heatmap-card',
  '.article-note-header',
  '.moments-banner',
  '.composer-card',
  '.moment-card',
  '.friends-banner',
  '.friend-card',
  '.exchange-card',
  '.comments-wrap',
  '.wallpaper-ctrl',
  '.music-dock',
  '.corner-status',
  '.timeline-rail',
  '.section-heading'
].join(',')

const PARTICLE_COLORS = ['#d98245', '#e8b47c', '#88b38d', '#e09a92', '#fffdf8', '#b86832']

export class PaperPlaneGame {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private hud: HTMLDivElement
  private scoreEl: HTMLSpanElement
  private countEl: HTMLSpanElement
  private violentBtn: HTMLButtonElement
  private violentMode = false

  private rafId = 0
  private running = false
  private score = 0
  private destroyedCount = 0
  private destroyedList: DestroyedRecord[] = []

  // 纸飞机状态
  private plane = {
    x: 160,
    y: 300,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 4
  }

  private keys = new Set<string>()
  private mousePos: { x: number; y: number } | null = null
  private mouseDown = false
  private lastShotTime = 0

  private bullets: Bullet[] = []
  private particles: Particle[] = []
  private floats: FloatingText[] = []
  private audioCtx: AudioContext | null = null
  private onExitCallback?: (stats: { score: number; destroyed: number }) => void

  constructor(options: PaperPlaneGameOptions = {}) {
    this.onExitCallback = options.onExit
    this.plane.x = options.startX ?? Math.min(180, window.innerWidth * 0.25)
    this.plane.y = options.startY ?? window.innerHeight - 160

    // 创建全屏透明游戏画布
    this.canvas = document.createElement('canvas')
    this.canvas.setAttribute('data-paper-plane-game', 'true')
    Object.assign(this.canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      zIndex: '99990',
      pointerEvents: 'none'
    })
    this.ctx = this.canvas.getContext('2d')!

    // 创建顶部极简手账风游戏 HUD
    this.hud = document.createElement('div')
    this.hud.setAttribute('data-paper-plane-game', 'true')
    Object.assign(this.hud.style, {
      position: 'fixed',
      top: '16px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '99995',
      display: 'flex',
      alignItems: 'center',
      gap: '14px',
      padding: '8px 16px',
      borderRadius: '999px',
      background: 'rgba(255, 253, 248, 0.94)',
      color: '#2b241d',
      border: '1px solid #e3d9ca',
      boxShadow: '0 8px 24px rgba(58, 42, 24, 0.14)',
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'PingFang SC', sans-serif",
      fontSize: '13px',
      backdropFilter: 'blur(8px)',
      userSelect: 'none'
    })

    this.hud.innerHTML = `
      <span style="font-weight:700;color:#b86832;">✈ 纸飞机出击</span>
      <span>得分 <strong data-score>0</strong></span>
      <span>击碎 <strong data-count>0</strong></span>
      <span style="opacity:0.7;font-size:12px;">WASD/方向键飞行 · 空格/左键开火 · ESC 复原</span>
      <button type="button" data-violent style="
        border:1px solid #d97706;
        background:transparent;
        color:#b45309;
        padding:4px 10px;
        border-radius:999px;
        font-size:12px;
        font-weight:600;
        cursor:pointer;
        transition:all 0.15s ease;
      ">💥 暴力模式：关</button>
      <button type="button" data-exit style="
        border:none;
        background:#b86832;
        color:#fffdf8;
        padding:4px 11px;
        border-radius:999px;
        font-size:12px;
        font-weight:600;
        cursor:pointer;
      ">复原并退出</button>
    `

    this.scoreEl = this.hud.querySelector('[data-score]')!
    this.countEl = this.hud.querySelector('[data-count]')!
    this.violentBtn = this.hud.querySelector('[data-violent]')!
    this.violentBtn.addEventListener('click', () => this.toggleViolentMode())
    this.hud.querySelector('[data-exit]')!.addEventListener('click', () => this.stop())
  }

  private toggleViolentMode(): void {
    this.violentMode = !this.violentMode
    if (this.violentMode) {
      this.violentBtn.textContent = '🔥 暴力模式：开'
      this.violentBtn.style.background = '#dc2626'
      this.violentBtn.style.borderColor = '#dc2626'
      this.violentBtn.style.color = '#fff'
      this.floats.push({ x: this.plane.x, y: this.plane.y - 24, text: '🔥 暴力导弹已装填!', alpha: 1, vy: -1 })
      this.playTone(440, 0.14, 'sawtooth', 0.05)
    } else {
      this.violentBtn.textContent = '💥 暴力模式：关'
      this.violentBtn.style.background = 'transparent'
      this.violentBtn.style.borderColor = '#d97706'
      this.violentBtn.style.color = '#b45309'
    }
  }

  public start(): void {
    if (this.running) return
    this.running = true

    document.body.appendChild(this.canvas)
    document.body.appendChild(this.hud)
    this.resize()

    // 起飞特效
    this.spawnBurst(this.plane.x, this.plane.y, 18)

    window.addEventListener('resize', this.resize)
    window.addEventListener('keydown', this.onKeyDown, { passive: false })
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('mousemove', this.onMouseMove)
    window.addEventListener('mousedown', this.onMouseDown)
    window.addEventListener('mouseup', this.onMouseUp)

    this.loop()
  }

  public stop(): void {
    if (!this.running) return
    this.running = false
    cancelAnimationFrame(this.rafId)

    window.removeEventListener('resize', this.resize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('mousemove', this.onMouseMove)
    window.removeEventListener('mousedown', this.onMouseDown)
    window.removeEventListener('mouseup', this.onMouseUp)

    // 100% 恢复所有被击碎的页面元素
    for (const rec of this.destroyedList) {
      rec.el.style.visibility = rec.prevVisibility
      rec.el.style.pointerEvents = rec.prevPointerEvents
    }
    this.destroyedList = []

    this.canvas.remove()
    this.hud.remove()
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {})
      this.audioCtx = null
    }

    this.onExitCallback?.({ score: this.score, destroyed: this.destroyedCount })
  }

  private resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = window.innerWidth * dpr
    this.canvas.height = window.innerHeight * dpr
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      this.stop()
      return
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Spacebar'].includes(e.key)) {
      e.preventDefault()
    }
    this.keys.add(e.key.toLowerCase())
    if (e.code === 'Space') {
      this.keys.add('space')
    }
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase())
    if (e.code === 'Space') {
      this.keys.delete('space')
    }
  }

  private onMouseMove = (e: MouseEvent): void => {
    this.mousePos = { x: e.clientX, y: e.clientY }
  }

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('[data-paper-plane-game="true"]')) return
    this.mouseDown = true
    this.mousePos = { x: e.clientX, y: e.clientY }
  }

  private onMouseUp = (): void => {
    this.mouseDown = false
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'triangle', gainVal = 0.05): void {
    try {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        this.audioCtx = new AudioCtx()
      }
      const now = this.audioCtx.currentTime
      const osc = this.audioCtx.createOscillator()
      const gain = this.audioCtx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, now)
      osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.45), now + duration)
      gain.gain.setValueAtTime(gainVal, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
      osc.connect(gain)
      gain.connect(this.audioCtx.destination)
      osc.start(now)
      osc.stop(now + duration)
    } catch {
      // 忽略自动播放限制
    }
  }

  private fireBullet(): void {
    const now = performance.now()
    const cooldown = this.violentMode ? 170 : 130
    if (now - this.lastShotTime < cooldown) return
    this.lastShotTime = now

    const speed = this.violentMode ? 13.5 : 12
    const noseX = this.plane.x + Math.cos(this.plane.angle) * 20
    const noseY = this.plane.y + Math.sin(this.plane.angle) * 20
    this.bullets.push({
      x: noseX,
      y: noseY,
      vx: Math.cos(this.plane.angle) * speed + this.plane.vx * 0.25,
      vy: Math.sin(this.plane.angle) * speed + this.plane.vy * 0.25,
      life: 105,
      violent: this.violentMode
    })
    this.playTone(this.violentMode ? 320 : 680, this.violentMode ? 0.13 : 0.08, this.violentMode ? 'sawtooth' : 'triangle', 0.045)
  }

  private spawnBurst(x: number, y: number, count = 14): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 1.5 + Math.random() * 4.8
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 3 + Math.random() * 4.5,
        color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
        alpha: 1,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25
      })
    }
  }

  private tryHitDom(bx: number, by: number, violent: boolean): boolean {
    const el = document.elementFromPoint(bx, by) as HTMLElement | null
    if (!el) return false
    if (
      el === document.body ||
      el === document.documentElement ||
      el.closest('[data-paper-plane-game="true"]') ||
      el.closest('[data-whale-companion="true"]') ||
      el.closest('[data-wallpaper-preserve="true"]')
    ) {
      return false
    }

    let candidate: HTMLElement | null = null

    if (violent) {
      // 暴力模式：一发直接锁定整块毛玻璃卡片/导航栏/浮窗/页脚轰碎！
      candidate = el.closest(VIOLENT_BLOCK_SELECTOR) as HTMLElement | null
      if (!candidate) {
        let cur: HTMLElement | null = el
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const r = cur.getBoundingClientRect()
          if (r.width > 12 && r.height > 10 && r.width * r.height < window.innerWidth * window.innerHeight * 0.5) {
            candidate = cur
            break
          }
          cur = cur.parentElement
        }
      }
    } else {
      // 普通模式：精准击碎文字、标题、标签、按钮等小元素
      let cur: HTMLElement | null = el
      while (cur && cur !== document.body) {
        const rect = cur.getBoundingClientRect()
        const area = rect.width * rect.height
        const isReasonableSize = rect.width > 12 && rect.height > 10 && area < window.innerWidth * window.innerHeight * 0.28
        if (isReasonableSize && (TARGET_TAGS.has(cur.tagName) || cur.children.length === 0)) {
          candidate = cur
          break
        }
        cur = cur.parentElement
      }
    }

    if (!candidate || candidate === document.body || candidate.style.visibility === 'hidden') {
      return false
    }

    // 记录并隐藏元素（退出时完整复原）
    this.destroyedList.push({
      el: candidate,
      prevVisibility: candidate.style.visibility,
      prevPointerEvents: candidate.style.pointerEvents
    })
    candidate.style.visibility = 'hidden'
    candidate.style.pointerEvents = 'none'

    const pts = violent ? 50 : candidate.tagName.startsWith('H') || candidate.tagName === 'IMG' ? 20 : 10
    this.score += pts
    this.destroyedCount += 1
    this.scoreEl.textContent = String(this.score)
    this.countEl.textContent = String(this.destroyedCount)

    this.spawnBurst(bx, by, violent ? 32 : 16)
    this.floats.push({ x: bx, y: by - 8, text: violent ? `💥 +${pts}` : `+${pts}`, alpha: 1, vy: -1.1 })
    this.playTone(violent ? 150 : 260 + Math.random() * 120, violent ? 0.22 : 0.12, 'sawtooth', violent ? 0.055 : 0.035)
    return true
  }

  private update(): void {
    const turnSpeed = 0.085
    const accel = 0.34
    const maxSpeed = 7.2
    const friction = 0.965

    const left = this.keys.has('arrowleft') || this.keys.has('a')
    const right = this.keys.has('arrowright') || this.keys.has('d')
    const up = this.keys.has('arrowup') || this.keys.has('w')
    const down = this.keys.has('arrowdown') || this.keys.has('s')

    if (left) this.plane.angle -= turnSpeed
    if (right) this.plane.angle += turnSpeed

    // 如果用鼠标左键开火且没按方向键，平滑朝向鼠标
    if (this.mouseDown && this.mousePos && !left && !right) {
      const targetAngle = Math.atan2(this.mousePos.y - this.plane.y, this.mousePos.x - this.plane.x)
      let diff = targetAngle - this.plane.angle
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      this.plane.angle += diff * 0.18
    }

    if (up) {
      this.plane.vx += Math.cos(this.plane.angle) * accel
      this.plane.vy += Math.sin(this.plane.angle) * accel
      // 尾部推进微光粒子
      if (Math.random() < 0.65) {
        const tailX = this.plane.x - Math.cos(this.plane.angle) * 14
        const tailY = this.plane.y - Math.sin(this.plane.angle) * 14
        this.particles.push({
          x: tailX,
          y: tailY,
          vx: -Math.cos(this.plane.angle) * (1.2 + Math.random()) + (Math.random() - 0.5) * 0.8,
          vy: -Math.sin(this.plane.angle) * (1.2 + Math.random()) + (Math.random() - 0.5) * 0.8,
          size: 2.5 + Math.random() * 2,
          color: '#e8b47c',
          alpha: 0.85,
          rot: 0,
          vrot: 0.1
        })
      }
    } else if (down) {
      this.plane.vx *= 0.9
      this.plane.vy *= 0.9
    }

    this.plane.vx *= friction
    this.plane.vy *= friction

    const speed = Math.hypot(this.plane.vx, this.plane.vy)
    if (speed > maxSpeed) {
      this.plane.vx = (this.plane.vx / speed) * maxSpeed
      this.plane.vy = (this.plane.vy / speed) * maxSpeed
    }

    this.plane.x += this.plane.vx
    this.plane.y += this.plane.vy

    // 屏幕边缘无缝穿越
    const w = window.innerWidth
    const h = window.innerHeight
    if (this.plane.x < -20) this.plane.x = w + 20
    if (this.plane.x > w + 20) this.plane.x = -20
    if (this.plane.y < -20) this.plane.y = h + 20
    if (this.plane.y > h + 20) this.plane.y = -20

    // 开火
    if (this.keys.has('space') || this.mouseDown) {
      this.fireBullet()
    }

    // 更新子弹与碰撞
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]
      b.x += b.vx
      b.y += b.vy
      b.life -= 1
      if (
        b.life <= 0 ||
        b.x < 0 || b.x > w || b.y < 0 || b.y > h ||
        this.tryHitDom(b.x, b.y, b.violent)
      ) {
        this.bullets.splice(i, 1)
      }
    }

    // 更新纸屑粒子
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.x += p.vx
      p.y += p.vy
      p.vx *= 0.95
      p.vy *= 0.95
      p.rot += p.vrot
      p.alpha -= 0.025
      if (p.alpha <= 0) {
        this.particles.splice(i, 1)
      }
    }

    // 更新飘浮得分
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]
      f.y += f.vy
      f.alpha -= 0.022
      if (f.alpha <= 0) {
        this.floats.splice(i, 1)
      }
    }
  }

  private draw(): void {
    const ctx = this.ctx
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

    // 绘制纸屑粒子
    for (const p of this.particles) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, p.alpha)
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72)
      ctx.restore()
    }

    // 绘制星光炮弹 / 暴力模式加大号导弹
    for (const b of this.bullets) {
      ctx.save()
      if (b.violent) {
        const angle = Math.atan2(b.vy, b.vx)
        ctx.translate(b.x, b.y)
        ctx.rotate(angle)
        ctx.shadowColor = '#ef4444'
        ctx.shadowBlur = 16
        // 炽热尾焰
        ctx.fillStyle = '#f97316'
        ctx.beginPath()
        ctx.ellipse(-10, 0, 10, 4.5, 0, 0, Math.PI * 2)
        ctx.fill()
        // 加大号导弹弹体
        ctx.fillStyle = '#dc2626'
        ctx.beginPath()
        ctx.moveTo(14, 0)
        ctx.lineTo(-6, -6)
        ctx.lineTo(-3, 0)
        ctx.lineTo(-6, 6)
        ctx.closePath()
        ctx.fill()
        // 高亮弹芯
        ctx.fillStyle = '#fef08a'
        ctx.beginPath()
        ctx.arc(3, 0, 2.8, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillStyle = '#b86832'
        ctx.shadowColor = '#e8a86b'
        ctx.shadowBlur = 8
        ctx.beginPath()
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#fffdf8'
        ctx.beginPath()
        ctx.arc(b.x, b.y, 1.8, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }

    // 绘制手账折纸飞机
    ctx.save()
    ctx.translate(this.plane.x, this.plane.y)
    ctx.rotate(this.plane.angle)
    ctx.shadowColor = 'rgba(58, 42, 24, 0.25)'
    ctx.shadowBlur = 10
    ctx.shadowOffsetY = 4

    // 外机翼（暖米白纸感）
    ctx.fillStyle = '#fffdf8'
    ctx.strokeStyle = '#b86832'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(22, 0)
    ctx.lineTo(-16, -14)
    ctx.lineTo(-10, 0)
    ctx.lineTo(-16, 14)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    // 纸飞机中央折痕阴影
    ctx.fillStyle = '#f2e2ce'
    ctx.beginPath()
    ctx.moveTo(22, 0)
    ctx.lineTo(-10, 0)
    ctx.lineTo(-16, 14)
    ctx.closePath()
    ctx.fill()

    ctx.strokeStyle = '#b86832'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(22, 0)
    ctx.lineTo(-10, 0)
    ctx.stroke()
    ctx.restore()

    // 绘制飘浮得分
    for (const f of this.floats) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, f.alpha)
      ctx.font = '700 14px ui-monospace, Menlo, monospace'
      ctx.fillStyle = '#b86832'
      ctx.fillText(f.text, f.x, f.y)
      ctx.restore()
    }
  }

  private loop = (): void => {
    if (!this.running) return
    this.update()
    this.draw()
    this.rafId = requestAnimationFrame(this.loop)
  }
}
