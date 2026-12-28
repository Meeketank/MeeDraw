import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Doc } from '../src/engine/types'
import { mkNode, emptyDoc } from '../src/engine/types'

let remote: Doc, rev = 1, uploads = 0
vi.mock('../src/cloud/drive', () => ({
  DriveError: class extends Error { kind = 'other' },
  savePreview: async () => undefined,
  getMeta: async () => ({ id: 'f', name: 'x', headRevisionId: 'r' + rev, canEdit: true, lastModifyingUser: { displayName: 'Sam', me: false } }),
  download: async () => structuredClone(remote),
  updateFile: async (_: string, d: Doc) => { remote = structuredClone(d); rev++; uploads++; return { id: 'f', name: 'x', headRevisionId: 'r' + rev, canEdit: true } },
  createFile: async (d: Doc) => { remote = structuredClone(d); return { id: 'f', name: 'x', headRevisionId: 'r1', canEdit: true } },
}))
vi.mock('../src/cloud/account', () => ({ useAccount: { getState: () => ({ status: 'in' }) } }))
const mem: Record<string, string> = {}
Object.assign(globalThis, { localStorage: { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v }, removeItem: (k: string) => { delete mem[k] }, key: (i: number) => Object.keys(mem)[i] ?? null, get length() { return Object.keys(mem).length } } })

describe('drive sync', () => {
  beforeEach(() => { rev = 1; uploads = 0 })
  it('uploads local edits, then merges a remote edit without losing local work', async () => {
    const { useStore } = await import('../src/store'), { useSync, saveToDrive, syncNow } = await import('../src/cloud/sync')
    const a = mkNode('process', 0, 0, 'A'); useStore.setState({ doc: { ...emptyDoc(), nodes: [a] } })
    await saveToDrive(); expect(useSync.getState().state).toBe('synced')
    const mine = mkNode('process', 0, 100, 'Mine'); useStore.setState({ doc: { ...useStore.getState().doc, nodes: [a, mine] } })
    await syncNow(); expect(uploads).toBe(1); expect(remote.nodes).toHaveLength(2)
    const theirs = mkNode('process', 200, 0, 'Theirs'); remote = { ...remote, nodes: [...remote.nodes, theirs] }; rev++
    const mine2 = mkNode('process', 0, 200, 'Mine2'); useStore.setState({ doc: { ...useStore.getState().doc, nodes: [...useStore.getState().doc.nodes, mine2] } })
    await syncNow()
    const names = useStore.getState().doc.nodes.map(n => n.text).sort(); expect(names).toEqual(['A', 'Mine', 'Mine2', 'Theirs'])
    expect(remote.nodes).toHaveLength(4); expect(useSync.getState().note).toMatch(/Merged 1 change from Sam/)
  })
})
