import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { compressBufferToThumb, getThumbStats, syncMomentThumbs } from '../scripts/compress-thumbs.mjs'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const POSTS_DIR = path.join(ROOT, 'docs', 'posts')
const DATA_DIR = path.join(ROOT, 'docs', 'data')
const SECRETS_PATH = path.join(__dirname, 'secrets.local.json')
const INDEX_HTML = path.join(__dirname, 'index.html')

const HOST = '127.0.0.1'
const PORT = Number(process.env.STUDIO_PORT || 4321)

const DEFAULT_SECRETS = {
  imageBedEndpoint: 'https://7bu.top/api/v1/upload',
  imageBedToken: '',
  gitProxy: ''
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  res.end(JSON.stringify(data))
}

async function readBody(req, maxBytes = 25 * 1024 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) {
      throw new Error('请求体过大（上限 25MB）')
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? JSON.parse(raw) : {}
}

async function loadSecrets() {
  try {
    const text = await fs.readFile(SECRETS_PATH, 'utf8')
    return { ...DEFAULT_SECRETS, ...JSON.parse(text) }
  } catch {
    return { ...DEFAULT_SECRETS }
  }
}

async function saveSecrets(next) {
  const merged = { ...DEFAULT_SECRETS, ...next }
  await fs.writeFile(SECRETS_PATH, JSON.stringify(merged, null, 2) + '\n', 'utf8')
  return merged
}

function sanitizeSlug(slug) {
  const cleaned = String(slug || '')
    .trim()
    .replace(/\.md$/i, '')
    .replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  if (!cleaned || cleaned.toLowerCase() === 'index') {
    throw new Error('文件名无效（不能为 index 或空）')
  }
  return cleaned
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) {
    return { title: '', date: '', description: '', tags: [], body: raw }
  }
  const fm = match[1]
  const body = match[2].replace(/^\r?\n/, '')
  const lines = fm.split(/\r?\n/)
  let title = ''
  let date = ''
  let description = ''
  const tags = []
  let inTags = false

  for (const line of lines) {
    if (inTags) {
      const m = line.match(/^\s*-\s+(.+)$/)
      if (m) {
        tags.push(m[1].trim().replace(/^['"]|['"]$/g, ''))
        continue
      }
      if (/^\S/.test(line)) inTags = false
    }
    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/)
    if (!kv) continue
    const [, key, valRaw] = kv
    const val = valRaw.trim().replace(/^['"]|['"]$/g, '')
    if (key === 'title') title = val
    else if (key === 'date') date = val
    else if (key === 'description') description = val
    else if (key === 'tags') {
      if (val.startsWith('[') && val.endsWith(']')) {
        val
          .slice(1, -1)
          .split(',')
          .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
          .filter(Boolean)
          .forEach((t) => tags.push(t))
      } else {
        inTags = true
      }
    }
  }
  return { title, date, description, tags, body }
}

function stringifyPost({ title, date, description, tags, body }) {
  const esc = (s) => String(s || '').replace(/\r?\n/g, ' ').trim()
  const lines = ['---']
  lines.push(`title: ${esc(title) || '未命名文章'}`)
  if (date) lines.push(`date: ${esc(date)}`)
  if (description) lines.push(`description: ${esc(description)}`)
  const cleanTags = (Array.isArray(tags) ? tags : [])
    .map((t) => String(t).trim())
    .filter(Boolean)
  if (cleanTags.length > 0) {
    lines.push('tags:')
    for (const t of cleanTags) lines.push(`  - ${t}`)
  }
  lines.push('---', '', String(body || '').trimEnd(), '')
  return lines.join('\n')
}

async function listPosts() {
  const files = await fs.readdir(POSTS_DIR)
  const posts = []
  for (const file of files) {
    if (!file.endsWith('.md') || file.toLowerCase() === 'index.md') continue
    const full = path.join(POSTS_DIR, file)
    const raw = await fs.readFile(full, 'utf8')
    const parsed = parseFrontmatter(raw)
    posts.push({
      slug: file.replace(/\.md$/i, ''),
      ...parsed
    })
  }
  posts.sort((a, b) => String(b.date).localeCompare(String(a.date)))
  return posts
}

async function readDataJson(name) {
  const filePath = path.join(DATA_DIR, `${name}.json`)
  const raw = await fs.readFile(filePath, 'utf8')
  return JSON.parse(raw)
}

async function writeDataJson(name, payload) {
  if (!Array.isArray(payload)) {
    throw new Error('数据格式必须为数组')
  }
  const filePath = path.join(DATA_DIR, `${name}.json`)
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2) + '\n', 'utf8')
  return payload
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

async function runGit(args, proxy = '') {
  const extra = proxy
    ? [
        '-c', `http.proxy=${proxy}`,
        '-c', `https.proxy=${proxy}`,
        '-c', 'http.sslBackend=openssl',
        '-c', 'http.version=HTTP/1.1'
      ]
    : ['-c', 'http.sslBackend=openssl', '-c', 'http.version=HTTP/1.1']
  const finalArgs = [...extra, ...args]
  const { stdout, stderr } = await execFileAsync('git', finalArgs, {
    cwd: ROOT,
    timeout: 60000
  })
  return { stdout: stdout.trim(), stderr: stderr.trim() }
}

async function runGitWithRetry(args, proxy = '', retries = 2) {
  let lastErr
  for (let i = 0; i <= retries; i++) {
    try {
      return await runGit(args, proxy)
    } catch (err) {
      lastErr = err
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 1200))
      }
    }
  }
  throw lastErr
}

const server = http.createServer(async (req, res) => {
  try {
    // 安全校验：仅允许来自本机同源的请求，防范恶意网页 CSRF 与 DNS Rebinding
    const hostHeader = String(req.headers.host || '')
    const allowedHosts = new Set([`${HOST}:${PORT}`, `localhost:${PORT}`])
    if (!allowedHosts.has(hostHeader)) {
      return sendJson(res, 403, { ok: false, error: 'Forbidden Host' })
    }
    const originHeader = req.headers.origin
    if (originHeader && originHeader !== `http://${HOST}:${PORT}` && originHeader !== `http://localhost:${PORT}`) {
      return sendJson(res, 403, { ok: false, error: 'Forbidden Origin' })
    }

    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`)
    const pathname = url.pathname

    // 主界面
    if (req.method === 'GET' && pathname === '/') {
      const html = await fs.readFile(INDEX_HTML, 'utf8')
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(html)
      return
    }

    // 文章管理
    if (pathname === '/api/posts' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, posts: await listPosts() })
    }

    if (pathname === '/api/posts' && req.method === 'POST') {
      const body = await readBody(req)
      const slug = sanitizeSlug(body.slug || body.title)
      const oldSlug = body.originalSlug ? sanitizeSlug(body.originalSlug) : ''
      const content = stringifyPost(body)
      const targetPath = path.join(POSTS_DIR, `${slug}.md`)
      await fs.writeFile(targetPath, content, 'utf8')
      if (oldSlug && oldSlug !== slug) {
        const oldPath = path.join(POSTS_DIR, `${oldSlug}.md`)
        await fs.unlink(oldPath).catch(() => {})
      }
      return sendJson(res, 200, { ok: true, slug, posts: await listPosts() })
    }

    if (pathname.startsWith('/api/posts/') && req.method === 'DELETE') {
      const slug = sanitizeSlug(decodeURIComponent(pathname.slice('/api/posts/'.length)))
      await fs.unlink(path.join(POSTS_DIR, `${slug}.md`))
      return sendJson(res, 200, { ok: true, posts: await listPosts() })
    }

    // 说说 / 壁纸 / 友链 JSON 管理
    const jsonMap = {
      '/api/moments': 'moments',
      '/api/wallpapers': 'wallpapers',
      '/api/friends': 'friends'
    }
    if (jsonMap[pathname]) {
      const key = jsonMap[pathname]
      if (req.method === 'GET') {
        return sendJson(res, 200, { ok: true, data: await readDataJson(key) })
      }
      if (req.method === 'PUT') {
        const body = await readBody(req)
        const saved = await writeDataJson(key, body.data)
        let thumbStats = null
        if (key === 'moments') {
          try {
            const secrets = await loadSecrets()
            const proxy = secrets.gitProxy?.trim() || (await detectWindowsProxy())
            thumbStats = await syncMomentThumbs({ force: false, proxy })
          } catch {
            // 预览图压缩失败不阻断说说保存
          }
        }
        return sendJson(res, 200, { ok: true, data: saved, thumbStats })
      }
    }

    // 说说与相册预览图压缩状态与一键同步接口
    if (pathname === '/api/thumbs/status' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, stats: await getThumbStats() })
    }

    if (pathname === '/api/thumbs/sync' && req.method === 'POST') {
      const body = await readBody(req)
      const secrets = await loadSecrets()
      const proxy = secrets.gitProxy?.trim() || (await detectWindowsProxy())
      const stats = await syncMomentThumbs({
        force: Boolean(body.force),
        proxy
      })
      return sendJson(res, 200, { ok: true, stats })
    }

    // 相册每日封面映射管理（Object 格式：{ "YYYY-MM-DD": "url" }）
    if (pathname === '/api/gallery-covers') {
      const coverPath = path.join(DATA_DIR, 'galleryCovers.json')
      if (req.method === 'GET') {
        try {
          const raw = await fs.readFile(coverPath, 'utf8')
          return sendJson(res, 200, { ok: true, data: JSON.parse(raw) })
        } catch {
          return sendJson(res, 200, { ok: true, data: {} })
        }
      }
      if (req.method === 'PUT') {
        const body = await readBody(req)
        const obj = body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : {}
        await fs.writeFile(coverPath, JSON.stringify(obj, null, 2) + '\n', 'utf8')
        return sendJson(res, 200, { ok: true, data: obj })
      }
    }

    // 本地私有设置（图床 Token 与代理）
    if (pathname === '/api/settings') {
      if (req.method === 'GET') {
        const secrets = await loadSecrets()
        const autoProxy = await detectWindowsProxy()
        return sendJson(res, 200, { ok: true, settings: secrets, autoProxy })
      }
      if (req.method === 'PUT') {
        const body = await readBody(req)
        const saved = await saveSecrets(body.settings || {})
        return sendJson(res, 200, { ok: true, settings: saved })
      }
    }

    // 7bu.top 图床直传代理（避免浏览器 CORS）
    if (pathname === '/api/upload-image' && req.method === 'POST') {
      const body = await readBody(req)
      const secrets = await loadSecrets()
      if (!secrets.imageBedToken) {
        return sendJson(res, 400, {
          ok: false,
          error: '请先在「⚙ 设置」中填写 7bu.top 的 API Token，或直接粘贴图床图片直链。'
        })
      }
      const base64Data = String(body.base64 || '').replace(/^data:[^;]+;base64,/, '')
      const buffer = Buffer.from(base64Data, 'base64')
      const filename = String(body.filename || 'image.png')
      const mimeType = String(body.mimeType || 'image/png')

      const form = new FormData()
      form.append('file', new Blob([buffer], { type: mimeType }), filename)

      const resp = await fetch(secrets.imageBedEndpoint || DEFAULT_SECRETS.imageBedEndpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: secrets.imageBedToken.startsWith('Bearer ')
            ? secrets.imageBedToken
            : `Bearer ${secrets.imageBedToken}`
        },
        body: form
      })

      const result = await resp.json().catch(() => ({}))
      const imgUrl =
        result?.data?.links?.url ||
        result?.data?.url ||
        result?.url ||
        ''

      if (!resp.ok || !imgUrl) {
        return sendJson(res, 502, {
          ok: false,
          error: result?.message || `上传失败（HTTP ${resp.status}），请检查 Token 是否有效。`
        })
      }
      // 上传后顺手在内存中压缩一份本地 WebP 预览图，说说与相册秒开零等待
      let thumbEntry = null
      try {
        thumbEntry = await compressBufferToThumb(imgUrl, buffer)
      } catch {
        // 压缩失败不影响图床直链返回
      }
      return sendJson(res, 200, { ok: true, url: imgUrl, thumb: thumbEntry })
    }

    // Git 状态检查
    if (pathname === '/api/git/status' && req.method === 'GET') {
      const { stdout: statusOut } = await runGit(['status', '--porcelain'])
      const { stdout: branchOut } = await runGit(['branch', '--show-current'])
      const files = statusOut
        ? statusOut.split(/\r?\n/).filter(Boolean)
        : []
      return sendJson(res, 200, {
        ok: true,
        branch: branchOut || 'main',
        changedCount: files.length,
        files
      })
    }

    // 一键同步云端 GitHub Pages
    if (pathname === '/api/git/publish' && req.method === 'POST') {
      const body = await readBody(req)
      const msg = String(body.message || '').trim() || `update: 博客内容更新 (${new Date().toLocaleString('zh-CN')})`
      const secrets = await loadSecrets()
      const proxy = secrets.gitProxy?.trim() || (await detectWindowsProxy())
      const logs = []

      await runGit(['add', '.'])
      logs.push('✓ git add .')

      const { stdout: diffCheck } = await runGit(['status', '--porcelain'])
      if (diffCheck) {
        const c = await runGit(['commit', '-m', msg])
        logs.push(`✓ git commit -m "${msg}"`)
        if (c.stdout) logs.push(c.stdout)
      } else {
        logs.push('• 工作区没有新改动，直接同步远端')
      }

      if (proxy) {
        logs.push(`• 检测到代理：${proxy}（已启用 OpenSSL + HTTP/1.1 稳定模式）`)
      }
      const p = await runGitWithRetry(['push', 'origin', 'main'], proxy, 2)
      logs.push('✓ git push origin main 成功！')
      if (p.stdout) logs.push(p.stdout)
      if (p.stderr) logs.push(p.stderr)

      return sendJson(res, 200, { ok: true, logs })
    }

    sendJson(res, 404, { ok: false, error: 'Not Found' })
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err?.message || String(err) })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`\n  ✨ Blog Studio 本地专属控制台已启动！`)
  console.log(`  ➜ 访问地址: http://${HOST}:${PORT}/`)
  console.log(`  ➜ 仅监听本机回环地址，不会暴露到公网。\n`)
})
