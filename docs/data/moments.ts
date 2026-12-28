import rawMoments from './moments.json'

export interface MomentItem {
  id: string
  date: string
  mood?: string
  location?: string
  content: string
  images?: string[]
  tags?: string[]
  likes?: number
}

export const momentsData: MomentItem[] = rawMoments as MomentItem[]
