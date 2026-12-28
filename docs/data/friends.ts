import rawFriends from './friends.json'

export interface FriendItem {
  name: string
  url: string
  avatar?: string
  bio: string
  tag?: string
}

export const friendsList: FriendItem[] = rawFriends as FriendItem[]
