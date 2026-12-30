import { withBase } from 'vitepress'
import { imageThumbs, type ImageThumbEntry } from '../../../data/imageThumbs'

/**
 * 获取轻量 WebP 预览图地址（自动兼容 VitePress base 路径）；
 * 若该图尚未压缩，自动优雅回退到原始链接，确保永不裂图。
 */
export function getPreviewUrl(originalUrl: string): string {
  const entry = imageThumbs[originalUrl]
  if (!entry?.thumb) return originalUrl
  const normalized = entry.thumb.startsWith('/') ? entry.thumb : `/${entry.thumb}`
  return withBase(normalized)
}

export function getPreviewEntry(originalUrl: string): ImageThumbEntry | null {
  return imageThumbs[originalUrl] || null
}

export function hasPreviewThumb(originalUrl: string): boolean {
  return Boolean(imageThumbs[originalUrl]?.thumb)
}

export function formatFileSize(bytes?: number): string {
  const n = Number(bytes || 0)
  if (n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}
