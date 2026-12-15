import { describe, expect, it } from 'vitest'
import { pastLineupsFor } from './lineup'

const ten = Array.from({ length: 10 }, (_, i) => `p${i + 1}`)
const snap = (keys: string[]) => keys.map((key) => ({ key, name: key }))
const archived = (id: string, playedAt: string, turquoise: string[], noire: string[], matchId = `m-${id}`) => ({
  id, match_id: matchId, played_at: playedAt, turquoise: snap(turquoise), noire: snap(noire),
  score_turquoise: 4, score_noire: 2,
})

describe('pastLineupsFor : compos archivées avec les mêmes 10', () => {
  it('retrouve la compo quel que soit l’ordre des 10', () => {
    const h = archived('h1', '2026-12-02T18:30:00Z', ten.slice(0, 5), ten.slice(5))
    const result = pastLineupsFor([h], [...ten].reverse(), [], 'm-now')
    expect(result).toEqual([{
      historyId: 'h1', playedAt: '2026-12-02T18:30:00Z',
      teams: { turquoise: ten.slice(0, 5), noire: ten.slice(5) }, score: { turquoise: 4, noire: 2 },
    }])
  })

  it('ignore une compo dont un seul joueur diffère', () => {
    const h = archived('h1', '2026-12-02T18:30:00Z', ten.slice(0, 5), [...ten.slice(5, 9), 'guest:Paul'])
    expect(pastLineupsFor([h], ten, [], 'm-now')).toEqual([])
  })

  it('reconnaît un invité au même nom', () => {
    const ten2 = [...ten.slice(0, 9), 'guest:Paul']
    const h = archived('h1', '2026-12-02T18:30:00Z', ten2.slice(0, 5), ten2.slice(5))
    expect(pastLineupsFor([h], ten2, [], 'm-now')).toHaveLength(1)
  })

  it('ne garde que la plus récente d’une même répartition, et rien si elle est déjà proposée', () => {
    const old = archived('old', '2026-11-04T18:30:00Z', ten.slice(0, 5), ten.slice(5))
    const recent = archived('recent', '2026-12-02T18:30:00Z', [...ten.slice(0, 5)].reverse(), ten.slice(5))
    const other = archived('other', '2026-11-25T18:30:00Z', ten.filter((_, i) => i % 2 === 0), ten.filter((_, i) => i % 2))
    expect(pastLineupsFor([old, other, recent], ten, [], 'm-now').map((p) => p.historyId)).toEqual(['recent', 'other'])
    const proposed = [{ turquoise: ten.slice(5).reverse(), noire: ten.slice(0, 5) }]
    expect(pastLineupsFor([old, recent], ten, [{ turquoise: ten.slice(0, 5), noire: ten.slice(5) }], 'm-now')).toEqual([])
    // Maillots inversés : même répartition
    expect(pastLineupsFor([recent], ten, proposed, 'm-now')).toEqual([])
    const flipped = archived('flipped', '2026-12-09T18:30:00Z', ten.slice(5), ten.slice(0, 5))
    expect(pastLineupsFor([old, flipped, other], ten, [], 'm-now').map((p) => p.historyId)).toEqual(['flipped', 'other'])
  })

  it('ignore l’archive du match en cours et les 10 incomplets', () => {
    const h = archived('h1', '2026-12-02T18:30:00Z', ten.slice(0, 5), ten.slice(5), 'm-now')
    expect(pastLineupsFor([h], ten, [], 'm-now')).toEqual([])
    expect(pastLineupsFor([archived('h2', '2026-12-02T18:30:00Z', ten.slice(0, 5), ten.slice(5))], ten.slice(0, 9), [], 'm-now')).toEqual([])
  })
})
