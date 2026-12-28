/**
 * 纸飞机网页射击小游戏（Paper Plane Blaster）
 * 支持桌面键鼠（WASD/方向键 + 空格/左键）、手机端虚拟轮盘 + 独立开火键、以及「🔥 暴力模式」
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
  '.gallery-banner',
  '.gallery-day-card',
  '.exchange-card',
  '.comments-wrap',
  '.floating-dock',
  '.timeline-rail',
  '.section-heading'
].join(',')

const PARTICLE_COLORS = ['#d98245', '#e8b47c', '#88b38d', '#e09a92', '#fffdf8', '#4f6ef7']

export class PaperPlaneGame {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private hudWrap: HTMLDivElement
  private hud: HTMLDivElement
  private menuPanel: HTMLDivElement
  private scoreEl: HTMLSpanElement
  private countEl: HTMLSpanElement
  private violentBtnDesktop: HTMLButtonElement
  private violentBtnMenu: HTMLButtonElement
  private tipsDesktopEl: HTMLSpanElement
  private menuToggleBtn: HTMLButtonElement

  // 手机/小屏独立操控台（左下角轮盘 + 右下角开火键）
  private mobileControls: HTMLDivElement
  private joystickBase: HTMLDivElement
  private joystickKnob: HTMLDivElement
  private fireBtn: HTMLButtonElement

  private rafId = 0
  private running = false
  private score = 0
  private destroyedCount = 0
  private destroyedList: DestroyedRecord[] = []
  private violentMode = false
  private menuOpen = false

  // 纸飞机状态
  private plane = {
    x: 160,
    y: 300,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 4
  }

  // 虚拟轮盘向量（-1 ~ 1）
  private joy = {
    active: false,
    pointerId: -1,
    dx: 0,
    dy: 0,
    strength: 0
  }
  private touchFiring = false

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
    this.plane.x = options.startX ?? Math.min(180, window.innerWidth * 0.3)
    this.plane.y = options.startY ?? Math.min(window.innerHeight - 180, window.innerHeight * 0.6)

    // 1. 全屏透明游戏画布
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

    // 2. 顶部响应式 HUD 容器
    this.hudWrap = document.createElement('div')
    this.hudWrap.setAttribute('data-paper-plane-game', 'true')
    Object.assign(this.hudWrap.style, {
      position: 'fixed',
      top: '14px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '99995',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '8px',
      maxWidth: 'calc(100vw - 20px)',
      userSelect: 'none'
    })

    this.hud = document.createElement('div')
    this.hud.className = 'glass-panel'
    Object.assign(this.hud.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      padding: '7px 14px',
      borderRadius: '999px',
      background: 'var(--journal-paper-bg)',
      color: 'var(--vp-c-text-1)',
      border: '1px solid var(--journal-paper-border)',
      boxShadow: 'var(--journal-hover-shadow)',
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'PingFang SC', sans-serif",
      fontSize: '13px',
      backdropFilter: 'var(--glass-blur)',
      webkitBackdropFilter: 'var(--glass-blur)',
      whiteSpace: 'nowrap'
    })

    this.hud.innerHTML = `
      <span style="font-weight:700;color:var(--vp-c-brand-1);white-space:nowrap;">✈</span>
      <span style="white-space:nowrap;">得分 <strong data-score>0</strong></span>
      <span style="white-space:nowrap;">击碎 <strong data-count>0</strong></span>
      <span data-tips-desktop style="color:var(--vp-c-text-2);font-size:12px;white-space:nowrap;">WASD/方向键飞行 · 空格/左键开火 · ESC 复原</span>
      <button type="button" data-violent-desktop style="
        border:1px solid var(--journal-paper-border);
        background:var(--vp-c-bg-soft);
        color:var(--vp-c-text-1);
        padding:3px 10px;
        border-radius:999px;
        font-size:12px;
        font-weight:600;
        cursor:pointer;
        white-space:nowrap;
      ">💥 暴力模式：关</button>
      <button type="button" data-menu-toggle style="
        display:none;
        border:1px solid var(--journal-paper-border);
        background:var(--vp-c-bg-soft);
        color:var(--vp-c-text-1);
        padding:3px 9px;
        border-radius:999px;
        font-size:12px;
        font-weight:600;
        cursor:pointer;
        white-space:nowrap;
      ">⚙ 选项</button>
      <button type="button" data-exit style="
        border:none;
        background:var(--vp-c-brand-1);
        color:#fff;
        padding:4px 11px;
        border-radius:999px;
        font-size:12px;
        font-weight:600;
        cursor:pointer;
        white-space:nowrap;
      ">退出</button>
    `

    // 小屏折叠下拉面板（收纳暴力模式 + 操控提示，自动跟随全站毛玻璃/液态玻璃主题）
    this.menuPanel = document.createElement('div')
    this.menuPanel.className = 'glass-panel'
    Object.assign(this.menuPanel.style, {
      display: 'none',
      width: '248px',
      padding: '12px 14px',
      borderRadius: '18px',
      background: 'var(--journal-paper-bg)',
      color: 'var(--vp-c-text-1)',
      border: '1px solid var(--journal-paper-border)',
      boxShadow: 'var(--journal-hover-shadow)',
      backdropFilter: 'var(--glass-blur)',
      webkitBackdropFilter: 'var(--glass-blur)',
      fontSize: '12.5px',
      lineHeight: '1.6'
    })
    this.menuPanel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <strong>游戏模式</strong>
        <button type="button" data-violent-menu style="
          border:1px solid var(--journal-paper-border);
          background:var(--vp-c-bg-soft);
          color:var(--vp-c-text-1);
          padding:3px 10px;
          border-radius:999px;
          font-size:12px;
          font-weight:600;
          cursor:pointer;
        ">💥 暴力模式：关</button>
      </div>
      <div style="font-size:11.5px;color:var(--vp-c-text-2);border-top:1px dashed var(--vp-c-divider);padding-top:8px;">
        <div>• 手机：左下角轮盘控制方向，右下角开火</div>
        <div>• 电脑：WASD / 方向键飞行，空格开火，ESC 复原</div>
      </div>
    `

    this.hudWrap.appendChild(this.hud)
    this.hudWrap.appendChild(this.menuPanel)

    this.scoreEl = this.hud.querySelector('[data-score]')!
    this.countEl = this.hud.querySelector('[data-count]')!
    this.tipsDesktopEl = this.hud.querySelector('[data-tips-desktop]')!
    this.violentBtnDesktop = this.hud.querySelector('[data-violent-desktop]')!
    this.menuToggleBtn = this.hud.querySelector('[data-menu-toggle]')!
    this.violentBtnMenu = this.menuPanel.querySelector('[data-violent-menu]')!

    this.violentBtnDesktop.addEventListener('click', () => this.toggleViolentMode())
    this.violentBtnMenu.addEventListener('click', () => this.toggleViolentMode())
    this.menuToggleBtn.addEventListener('click', () => this.toggleMenu())
    this.hud.querySelector('[data-exit]')!.addEventListener('click', () => this.stop())

    // 3. 手机/小屏独立操控台（左下角轮盘 + 右下角开火键）
    this.mobileControls = document.createElement('div')
    this.mobileControls.setAttribute('data-paper-plane-game', 'true')
    Object.assign(this.mobileControls.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '99994',
      pointerEvents: 'none',
      display: 'none',
      userSelect: 'none'
    })

    // 左下角虚拟轮盘（跟随主题毛玻璃材质）
    this.joystickBase = document.createElement('div')
    this.joystickBase.className = 'glass-panel'
    Object.assign(this.joystickBase.style, {
      position: 'fixed',
      left: '24px',
      bottom: '28px',
      width: '112px',
      height: '112px',
      borderRadius: '999px',
      background: 'var(--journal-paper-bg)',
      border: '1px solid var(--journal-paper-border)',
      boxShadow: 'var(--journal-hover-shadow)',
      backdropFilter: 'var(--glass-blur)',
      webkitBackdropFilter: 'var(--glass-blur)',
      pointerEvents: 'auto',
      touchAction: 'none',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    })

    this.joystickKnob = document.createElement('div')
    Object.assign(this.joystickKnob.style, {
      width: '46px',
      height: '46px',
      borderRadius: '999px',
      background: 'rgba(79, 110, 247, 0.85)',
      border: '2px solid rgba(255, 255, 255, 0.88)',
      boxShadow: '0 4px 12px rgba(79, 110, 247, 0.45)',
      transform: 'translate(0px, 0px)',
      pointerEvents: 'none'
    })
    this.joystickBase.appendChild(this.joystickKnob)

    // 右下角独立开火键
    this.fireBtn = document.createElement('button')
    this.fireBtn.type = 'button'
    this.fireBtn.textContent = '开火'
    Object.assign(this.fireBtn.style, {
      position: 'fixed',
      right: '26px',
      bottom: '42px',
      width: '76px',
      height: '76px',
      borderRadius: '999px',
      border: '2px solid rgba(255, 255, 255, 0.82)',
      background: 'linear-gradient(135deg, #4f6ef7, #7c3aed)',
      color: '#fff',
      fontSize: '15px',
      fontWeight: '700',
      boxShadow: '0 10px 26px rgba(79, 110, 247, 0.42)',
      backdropFilter: 'blur(10px)',
      pointerEvents: 'auto',
      touchAction: 'none',
      cursor: 'pointer'
    })

    this.mobileControls.appendChild(this.joystickBase)
    this.mobileControls.appendChild(this.fireBtn)

    this.bindTouchControls()
  }

  private bindTouchControls(): void {
    const maxRadius = 36

    const updateStick = (clientX: number, clientY: number) => {
      const rect = this.joystickBase.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      let dx = clientX - cx
      let dy = clientY - cy
      const dist = Math.hypot(dx, dy)
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius
        dy = (dy / dist) * maxRadius
      }
      this.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`
      this.joy.dx = dx / maxRadius
      this.joy.dy = dy / maxRadius
      this.joy.strength = Math.min(1, dist / maxRadius)
    }

    this.joystickBase.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      this.joy.active = true
      this.joy.pointerId = e.pointerId
      this.joystickBase.setPointerCapture(e.pointerId)
      updateStick(e.clientX, e.clientY)
    })

    this.joystickBase.addEventListener('pointermove', (e) => {
      if (!this.joy.active || e.pointerId !== this.joy.pointerId) return
      e.preventDefault()
      updateStick(e.clientX, e.clientY)
    })

    const resetStick = (e: PointerEvent) => {
      if (!this.joy.active || e.pointerId !== this.joy.pointerId) return
      this.joy.active = false
      this.joy.pointerId = -1
      this.joy.dx = 0
      this.joy.dy = 0
      this.joy.strength = 0
      this.joystickKnob.style.transform = 'translate(0px, 0px)'
    }

    this.joystickBase.addEventListener('pointerup', resetStick)
    this.joystickBase.addEventListener('pointercancel', resetStick)

    // 独立开火键（支持按住连发）
    this.fireBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      this.touchFiring = true
      this.fireBtn.style.transform = 'scale(0.92)'
      this.fireBtn.setPointerCapture(e.pointerId)
      this.fireBullet()
    })

    const stopFire = () => {
      this.touchFiring = false
      this.fireBtn.style.transform = 'scale(1)'
    }
    this.fireBtn.addEventListener('pointerup', stopFire)
    this.fireBtn.addEventListener('pointercancel', stopFire)
  }

  private updateResponsiveLayout = (): void => {
    const isNarrow = window.innerWidth <= 820
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0

    // 窄屏时把操控提示和暴力模式折叠进 ⚙ 选项按钮
    this.tipsDesktopEl.style.display = isNarrow ? 'none' : 'inline'
    this.violentBtnDesktop.style.display = isNarrow ? 'none' : 'inline-block'
    this.menuToggleBtn.style.display = isNarrow ? 'inline-block' : 'none'
    if (!isNarrow) {
      this.menuOpen = false
      this.menuPanel.style.display = 'none'
    }

    // 手机 / 窄屏自动显示虚拟轮盘 + 独立开火键
    this.mobileControls.style.display = isNarrow || isTouch ? 'block' : 'none'
  }

  private toggleMenu(): void {
    this.menuOpen = !this.menuOpen
    this.menuPanel.style.display = this.menuOpen ? 'block' : 'none'
  }

  private toggleViolentMode(): void {
    this.violentMode = !this.violentMode
    const applyStyle = (btn: HTMLButtonElement) => {
      if (this.violentMode) {
        btn.textContent = '🔥 暴力模式：开'
        btn.style.background = '#dc2626'
        btn.style.borderColor = '#dc2626'
        btn.style.color = '#fff'
      } else {
        btn.textContent = '💥 暴力模式：关'
        btn.style.background = 'var(--vp-c-bg-soft)'
        btn.style.borderColor = 'var(--journal-paper-border)'
        btn.style.color = 'var(--vp-c-text-1)'
      }
    }
    applyStyle(this.violentBtnDesktop)
    applyStyle(this.violentBtnMenu)

    if (this.violentMode) {
      this.fireBtn.style.background = 'linear-gradient(135deg, #ef4444, #f97316)'
      this.fireBtn.textContent = '🔥 导弹'
      this.floats.push({ x: this.plane.x, y: this.plane.y - 24, text: '🔥 暴力导弹已装填!', alpha: 1, vy: -1 })
      this.playTone(440, 0.14, 'sawtooth', 0.05)
    } else {
      this.fireBtn.style.background = 'linear-gradient(135deg, #4f6ef7, #7c3aed)'
      this.fireBtn.textContent = '开火'
    }
  }

  public start(): void {
    if (this.running) return
    this.running = true

    document.body.appendChild(this.canvas)
    document.body.appendChild(this.hudWrap)
    document.body.appendChild(this.mobileControls)
    this.resize()
    this.updateResponsiveLayout()

    this.spawnBurst(this.plane.x, this.plane.y, 18)

    window.addEventListener('resize', this.resize)
    window.addEventListener('resize', this.updateResponsiveLayout)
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
    window.removeEventListener('resize', this.updateResponsiveLayout)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('mousemove', this.onMouseMove)
    window.removeEventListener('mousedown', this.onMouseDown)
    window.removeEventListener('mouseup', this.onMouseUp)

    for (const rec of this.destroyedList) {
      rec.el.style.visibility = rec.prevVisibility
      rec.el.style.pointerEvents = rec.prevPointerEvents
    }
    this.destroyedList = []

    this.canvas.remove()
    this.hudWrap.remove()
    this.mobileControls.remove()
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
    // 小屏显示虚拟轮盘时，避免点空白处误触鼠标开火
    if (this.mobileControls.style.display === 'block') return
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

    let thrusting = false

    // 虚拟轮盘 360° 柔和操控（低灵敏度 + 非线性推力，方便手机端精细瞄准）
    if (this.joy.active && this.joy.strength > 0.18) {
      const targetAngle = Math.atan2(this.joy.dy, this.joy.dx)
      let diff = targetAngle - this.plane.angle
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      this.plane.angle += diff * 0.09

      const smoothStrength = this.joy.strength * this.joy.strength
      const force = accel * (0.12 + smoothStrength * 0.42)
      this.plane.vx += Math.cos(this.plane.angle) * force
      this.plane.vy += Math.sin(this.plane.angle) * force
      thrusting = true
    } else {
      if (left) this.plane.angle -= turnSpeed
      if (right) this.plane.angle += turnSpeed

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
        thrusting = true
      } else if (down) {
        this.plane.vx *= 0.9
        this.plane.vy *= 0.9
      }
    }

    if (thrusting && Math.random() < 0.65) {
      const tailX = this.plane.x - Math.cos(this.plane.angle) * 14
      const tailY = this.plane.y - Math.sin(this.plane.angle) * 14
      this.particles.push({
        x: tailX,
        y: tailY,
        vx: -Math.cos(this.plane.angle) * (1.2 + Math.random()) + (Math.random() - 0.5) * 0.8,
        vy: -Math.sin(this.plane.angle) * (1.2 + Math.random()) + (Math.random() - 0.5) * 0.8,
        size: 2.5 + Math.random() * 2,
        color: '#93c5fd',
        alpha: 0.85,
        rot: 0,
        vrot: 0.1
      })
    }

    const activeFriction = this.mobileControls.style.display === 'block' ? 0.94 : friction
    const activeMaxSpeed = this.mobileControls.style.display === 'block' ? 4.2 : maxSpeed
    this.plane.vx *= activeFriction
    this.plane.vy *= activeFriction

    const speed = Math.hypot(this.plane.vx, this.plane.vy)
    if (speed > activeMaxSpeed) {
      this.plane.vx = (this.plane.vx / speed) * activeMaxSpeed
      this.plane.vy = (this.plane.vy / speed) * activeMaxSpeed
    }

    this.plane.x += this.plane.vx
    this.plane.y += this.plane.vy

    const w = window.innerWidth
    const h = window.innerHeight
    if (this.plane.x < -20) this.plane.x = w + 20
    if (this.plane.x > w + 20) this.plane.x = -20
    if (this.plane.y < -20) this.plane.y = h + 20
    if (this.plane.y > h + 20) this.plane.y = -20

    if (this.keys.has('space') || this.mouseDown || this.touchFiring) {
      this.fireBullet()
    }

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

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.x += p.vx
      p.y += p.vy
      p.vx *= 0.95
      p.vy *= 0.95
      p.rot += p.vrot
      p.alpha -= 0.025
      if (p.alpha <= 0) this.particles.splice(i, 1)
    }

    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]
      f.y += f.vy
      f.alpha -= 0.022
      if (f.alpha <= 0) this.floats.splice(i, 1)
    }
  }

  private draw(): void {
    const ctx = this.ctx
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

    for (const p of this.particles) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, p.alpha)
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72)
      ctx.restore()
    }

    for (const b of this.bullets) {
      ctx.save()
      if (b.violent) {
        const angle = Math.atan2(b.vy, b.vx)
        ctx.translate(b.x, b.y)
        ctx.rotate(angle)
        ctx.shadowColor = '#ef4444'
        ctx.shadowBlur = 16
        ctx.fillStyle = '#f97316'
        ctx.beginPath()
        ctx.ellipse(-10, 0, 10, 4.5, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#dc2626'
        ctx.beginPath()
        ctx.moveTo(14, 0)
        ctx.lineTo(-6, -6)
        ctx.lineTo(-3, 0)
        ctx.lineTo(-6, 6)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = '#fef08a'
        ctx.beginPath()
        ctx.arc(3, 0, 2.8, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillStyle = '#4f6ef7'
        ctx.shadowColor = '#93c5fd'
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

    ctx.save()
    ctx.translate(this.plane.x, this.plane.y)
    ctx.rotate(this.plane.angle)
    ctx.shadowColor = 'rgba(15, 23, 42, 0.28)'
    ctx.shadowBlur = 10
    ctx.shadowOffsetY = 4

    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#4f6ef7'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(22, 0)
    ctx.lineTo(-16, -14)
    ctx.lineTo(-10, 0)
    ctx.lineTo(-16, 14)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#dbeafe'
    ctx.beginPath()
    ctx.moveTo(22, 0)
    ctx.lineTo(-10, 0)
    ctx.lineTo(-16, 14)
    ctx.closePath()
    ctx.fill()

    ctx.strokeStyle = '#4f6ef7'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(22, 0)
    ctx.lineTo(-10, 0)
    ctx.stroke()
    ctx.restore()

    for (const f of this.floats) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, f.alpha)
      ctx.font = '700 14px ui-monospace, Menlo, monospace'
      ctx.fillStyle = '#4f6ef7'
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
