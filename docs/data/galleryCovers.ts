import rawCovers from './galleryCovers.json'

/**
 * 每日相册卡包封面映射：{ "YYYY-MM-DD": "https://..." }
 * 可在本地 Blog Studio 的「📷 相册封面」中可视化一键指定
 */
export const galleryCovers: Record<string, string> = rawCovers as Record<string, string>
