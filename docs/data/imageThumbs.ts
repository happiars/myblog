import rawThumbs from './imageThumbs.json'

export interface ImageThumbEntry {
  thumb: string
  width: number
  height: number
  origBytes: number
  thumbBytes: number
}

/**
 * 说说与相册图片预览图映射：{ "原始图床 URL": { thumb: "thumbs/xxxx.webp", ... } }
 * 由 scripts/compress-thumbs.mjs 或本地 Blog Studio 自动生成维护
 */
export const imageThumbs: Record<string, ImageThumbEntry> = rawThumbs as Record<string, ImageThumbEntry>
