import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const MOMENTS_PATH = path.join(ROOT, 'docs', 'data', 'moments.json')
const MANIFEST_PATH = path.join(ROOT, 'docs', 'data', 'imageThumbs.json')
const THUMBS_DIR = path.join(ROOT, 'docs', 'public', 'thumbs')

export const DEFAULT_MAX_EDGE = 720
export const DEFAULT_QUALITY = 78

export function hashUrl(url) {
  return crypto.createHash('sha1').update(String(url)).digest('hex').slice(0, 12)
}

export function formatBytes(bytes) {
  const n = Number(bytes || 0)
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

async function detectWindowsProxy() {
  if (process.platform !== 'win32') return ''
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "$p = Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'; if ($p.ProxyEnable -eq 1 -and $p.ProxyServer) { Write-Output $p.ProxyServer }"
      ],
      { timeout: 4000 }
    )
    const val = stdout.trim()
    if (!val) return ''
    return val.startsWith('http') ? val : `http://${val}`
  } catch {
    return ''
  }
}

export async function readManifest() {
  try {
    const raw = await fs.readFile(MANIFEST_PATH, 'utf8')
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export async function writeManifest(manifest) {
  const sorted = {}
  for (const key of Object.keys(manifest).sort()) {
    sorted[key] = manifest[key]
  }
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(sorted, null, 2) + '\n', 'utf8')
  return sorted
}

async function fileExists(p) {
  try {
    const st = await fs.stat(p)
    return st.isFile() && st.size > 0
  } catch {
    return false
  }
}

async function downloadImageBuffer(url, proxy = '') {
  if (!/^https?:\/\//i.test(url)) {
    throw new Error(`不支持的图片地址协议：${url}`)
  }

  // 优先尝试原生 fetch（无代理直连最快）
  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BlogThumbCompressor/1.0',
        Accept: 'image/avif,image/webp,image/*,*/*;q=0.8'
      },
      signal: AbortSignal.timeout(20000)
    })
    if (resp.ok) {
      const ab = await resp.arrayBuffer()
      if (ab.byteLength > 0) return Buffer.from(ab)
    }
  } catch {
    // 回退到带代理 curl.exe
  }

  // 回退使用系统 curl（兼容 Windows 本地代理）
  const activeProxy = proxy || (await detectWindowsProxy())
  const tmpFile = path.join(THUMBS_DIR, `.tmp-${hashUrl(url)}-${Date.now()}`)
  await fs.mkdir(THUMBS_DIR, { recursive: true })
  try {
    const args = ['-fsSL', '--max-time', '25', '-A', 'Mozilla/5.0', '-o', tmpFile]
    if (activeProxy) args.push('-x', activeProxy)
    args.push(url)
    await execFileAsync('curl.exe', args, { timeout: 30000 })
    const buf = await fs.readFile(tmpFile)
    if (!buf.length) throw new Error('下载结果为空')
    return buf
  } finally {
    await fs.unlink(tmpFile).catch(() => {})
  }
}

/**
 * 将单张图片 Buffer 压缩为轻量 WebP 预览图并写入 docs/public/thumbs/<hash>.webp
 */
export async function compressBufferToThumb(url, buffer, opts = {}) {
  const maxEdge = Number(opts.maxEdge || DEFAULT_MAX_EDGE)
  const quality = Number(opts.quality || DEFAULT_QUALITY)
  await fs.mkdir(THUMBS_DIR, { recursive: true })

  const hash = hashUrl(url)
  const filename = `${hash}.webp`
  const outPath = path.join(THUMBS_DIR, filename)

  const { data, info } = await sharp(buffer, { animated: false })
    .rotate()
    .resize({
      width: maxEdge,
      height: maxEdge,
      fit: 'inside',
      withoutEnlargement: true
    })
    .webp({ quality, effort: 5 })
    .toBuffer({ resolveWithObject: true })

  await fs.writeFile(outPath, data)

  const entry = {
    thumb: `thumbs/${filename}`,
    width: info.width,
    height: info.height,
    origBytes: buffer.length,
    thumbBytes: data.length
  }

  if (opts.updateManifest !== false) {
    const manifest = await readManifest()
    manifest[url] = entry
    await writeManifest(manifest)
  }

  return entry
}

async function readAllMomentImageUrls() {
  const raw = await fs.readFile(MOMENTS_PATH, 'utf8')
  const moments = JSON.parse(raw)
  const urls = []
  const seen = new Set()
  if (Array.isArray(moments)) {
    for (const m of moments) {
      if (!Array.isArray(m?.images)) continue
      for (const u of m.images) {
        const clean = String(u || '').trim()
        if (clean && /^https?:\/\//i.test(clean) && !seen.has(clean)) {
          seen.add(clean)
          urls.push(clean)
        }
      }
    }
  }
  return urls
}

export async function getThumbStats() {
  const urls = await readAllMomentImageUrls()
  const manifest = await readManifest()
  let covered = 0
  let origBytes = 0
  let thumbBytes = 0

  for (const url of urls) {
    const item = manifest[url]
    if (item?.thumb) {
      const full = path.join(ROOT, 'docs', 'public', item.thumb)
      if (await fileExists(full)) {
        covered++
        origBytes += Number(item.origBytes || 0)
        thumbBytes += Number(item.thumbBytes || 0)
      }
    }
  }

  const savedPercent = origBytes > 0 ? Number((((origBytes - thumbBytes) / origBytes) * 100).toFixed(1)) : 0
  return {
    totalImages: urls.length,
    coveredImages: covered,
    origBytes,
    thumbBytes,
    savedPercent,
    origText: formatBytes(origBytes),
    thumbText: formatBytes(thumbBytes)
  }
}

/**
 * 批量扫描 docs/data/moments.json 中全部图片并生成 WebP 预览图，同时清理已不再使用的过期预览图
 */
export async function syncMomentThumbs({ force = false, proxy = '', maxEdge = DEFAULT_MAX_EDGE, quality = DEFAULT_QUALITY } = {}) {
  await fs.mkdir(THUMBS_DIR, { recursive: true })
  const urls = await readAllMomentImageUrls()
  const prevManifest = await readManifest()
  const nextManifest = {}

  let generated = 0
  let skipped = 0
  const failed = []
  const details = []

  for (const url of urls) {
    const existing = prevManifest[url]
    const existingPath = existing?.thumb ? path.join(ROOT, 'docs', 'public', existing.thumb) : ''

    if (!force && existing && (await fileExists(existingPath))) {
      nextManifest[url] = existing
      skipped++
      details.push({ url, status: 'cached', ...existing })
      continue
    }

    try {
      const buf = await downloadImageBuffer(url, proxy)
      const entry = await compressBufferToThumb(url, buf, {
        maxEdge,
        quality,
        updateManifest: false
      })
      nextManifest[url] = entry
      generated++
      details.push({ url, status: 'compressed', ...entry })
    } catch (err) {
      if (existing && (await fileExists(existingPath))) {
        nextManifest[url] = existing
      }
      failed.push({ url, error: err?.message || String(err) })
    }
  }

  await writeManifest(nextManifest)

  // 自动清理已从说说中删除的孤立预览图文件
  const activeFiles = new Set(Object.values(nextManifest).map((v) => path.basename(v.thumb)))
  let pruned = 0
  const diskFiles = await fs.readdir(THUMBS_DIR).catch(() => [])
  for (const f of diskFiles) {
    if (f.endsWith('.webp') && !activeFiles.has(f)) {
      await fs.unlink(path.join(THUMBS_DIR, f)).catch(() => {})
      pruned++
    }
  }

  const stats = await getThumbStats()
  return {
    ...stats,
    generated,
    skipped,
    pruned,
    failed,
    details
  }
}

// 作为独立 CLI 运行：node scripts/compress-thumbs.mjs [--force]
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const force = process.argv.includes('--force')
  console.log(`\n🗜️  正在压缩说说与相册预览图${force ? '（强制重建全部）' : ''}…\n`)
  const res = await syncMomentThumbs({ force })
  for (const d of res.details) {
    const pct = d.origBytes > 0 ? (((d.origBytes - d.thumbBytes) / d.origBytes) * 100).toFixed(1) : '0.0'
    console.log(
      `  ${d.status === 'compressed' ? '✓ 压缩' : '• 缓存'} ${d.thumb} (${d.width}×${d.height})  ${formatBytes(d.origBytes)} → ${formatBytes(d.thumbBytes)}  (-${pct}%)`
    )
  }
  if (res.failed.length > 0) {
    console.error('\n⚠ 以下图片压缩失败：')
    for (const f of res.failed) console.error(`  ✗ ${f.url}: ${f.error}`)
  }
  console.log(
    `\n✨ 完成：覆盖 ${res.coveredImages}/${res.totalImages} 张（新压缩 ${res.generated}，复用缓存 ${res.skipped}，清理旧图 ${res.pruned}）`
  )
  console.log(`📦 总体积：${res.origText} → ${res.thumbText}（节省 ${res.savedPercent}%）\n`)
  if (res.failed.length > 0) process.exitCode = 1
}
