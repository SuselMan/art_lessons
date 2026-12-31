import { useEffect, useState } from 'react'
import { readBoardThumbnail, thumbnailChanges } from './boardThumbnail'

export function useBoardThumbnail(author: string | null, boardId: string, pending: boolean) {
  const [image, setImage] = useState<{ author: string; boardId: string; url: string }>()
  useEffect(() => {
    if (!author) return
    let generation = 0
    let url: string | undefined
    async function refresh(owner: string) {
      const current = ++generation
      const blob = await readBoardThumbnail(owner, boardId, pending)
      if (!blob || generation !== current) return
      if (url) URL.revokeObjectURL(url)
      url = URL.createObjectURL(blob)
      setImage({ author: owner, boardId, url })
    }
    const saved = (event: Event) => {
      if ((event as CustomEvent).detail === boardId) void refresh(author)
    }
    void refresh(author)
    thumbnailChanges.addEventListener('saved', saved)
    return () => {
      generation++
      thumbnailChanges.removeEventListener('saved', saved)
      if (url) URL.revokeObjectURL(url)
    }
  }, [author, boardId, pending])
  return image && image.author === author && image.boardId === boardId ? image.url : undefined
}
