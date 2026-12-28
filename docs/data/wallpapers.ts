import rawWallpapers from './wallpapers.json'

export interface WallpaperItem {
  id: string
  name: string
  imageUrl?: string
  lightGradient: string
  darkGradient: string
}

export const wallpapers: WallpaperItem[] = rawWallpapers as WallpaperItem[]
