import { describe, it, expect } from 'vitest'
import { mergeDocs, sameContent } from '../src/engine/merge'
import { emptyDoc, mkNode, type Doc } from '../src/engine/types'
import { isBannedProfile } from '../src/cloud/account'
const mk = (): Doc => { const d = emptyDoc('P'); const a = mkNode('process', 0, 0, 'A'), b = mkNode('process', 100, 0, 'B'); a.id = 'a'; b.id = 'b'; d.nodes = [a, b]; d.edges = [{ id: 'e', from: 'a', to: 'b' }]; return d }
const clone = (d: Doc): Doc => structuredClone(d)
describe('mergeDocs', () => {
  it('takes remote-only changes', () => { const base = mk(), local = clone(base), remote = clone(base); remote.nodes[0].text = 'A2'; const r = mergeDocs(base, local, remote); expect(r.doc.nodes[0].text).toBe('A2'); expect(r.conflicts).toBe(0); expect(r.incoming).toBe(1) })
  it('keeps local-only changes', () => { const base = mk(), local = clone(base), remote = clone(base); local.nodes[1].text = 'B2'; expect(mergeDocs(base, local, remote).doc.nodes[1].text).toBe('B2') })
  it('combines different edits to different objects', () => { const base = mk(), local = clone(base), remote = clone(base); local.nodes[0].text = 'L'; remote.nodes[1].text = 'R'; const r = mergeDocs(base, local, remote).doc; expect(r.nodes.map(n => n.text).sort()).toEqual(['L', 'R']) })
  it('adds from both sides', () => { const base = mk(), local = clone(base), remote = clone(base); const x = mkNode('process', 0, 0, 'X'), y = mkNode('process', 0, 0, 'Y'); local.nodes.push(x); remote.nodes.push(y); expect(mergeDocs(base, local, remote).doc.nodes).toHaveLength(4) })
  it('remote delete of untouched object removes it and its edges', () => { const base = mk(), local = clone(base), remote = clone(base); remote.nodes = remote.nodes.filter(n => n.id !== 'b'); remote.edges = []; const r = mergeDocs(base, local, remote).doc; expect(r.nodes.map(n => n.id)).toEqual(['a']); expect(r.edges).toHaveLength(0) })
  it('local edit beats remote delete', () => { const base = mk(), local = clone(base), remote = clone(base); local.nodes[1].text = 'kept'; remote.nodes = remote.nodes.filter(n => n.id !== 'b'); const r = mergeDocs(base, local, remote); expect(r.doc.nodes.some(n => n.id === 'b')).toBe(true); expect(r.conflicts).toBe(1) })
  it('both edit same object: local wins, counted', () => { const base = mk(), local = clone(base), remote = clone(base); local.nodes[0].text = 'L'; remote.nodes[0].text = 'R'; const r = mergeDocs(base, local, remote); expect(r.doc.nodes[0].text).toBe('L'); expect(r.conflicts).toBe(1) })
  it('merging identical copies changes nothing; no base treats all as additions', () => { const d = mk(); expect(sameContent(mergeDocs(d, clone(d), clone(d)).doc, d)).toBe(true); expect(mergeDocs(null, clone(d), clone(d)).doc.nodes).toHaveLength(2) })
})
it('ban test matches the other apps', () => { expect(isBannedProfile({ banned: true })).toBe(true); expect(isBannedProfile({ displayName: ' Banned ' })).toBe(true); expect(isBannedProfile({ phone: '+91 00000' })).toBe(true); expect(isBannedProfile({ phone: '+91 98765 43210', displayName: 'Ada' })).toBe(false); expect(isBannedProfile(null)).toBe(false) })
