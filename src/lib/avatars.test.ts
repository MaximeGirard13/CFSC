import { describe, expect, it } from 'vitest'
import { orphanAvatars } from './avatars'

describe('orphanAvatars', () => {
  it('ne garde que les photos du groupe rattachées à aucune fiche', () => {
    const files = ['a-1.jpg', 'b-2.jpg', 'c-3.jpg', '.emptyFolderPlaceholder']
    expect(orphanAvatars('g', files, ['g/a-1.jpg', null, 'g/c-3.jpg'])).toEqual(['g/b-2.jpg'])
  })
  it('aucune photo orpheline', () => {
    expect(orphanAvatars('g', ['a-1.jpg'], ['g/a-1.jpg'])).toEqual([])
  })
})
