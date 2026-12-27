// Tiny safe expression evaluator for the simulator. No eval, no Function.
export type Vars = Record<string, number | string | boolean>
type Tok = { t: 'n' | 's' | 'id' | 'op' | 'p'; v: string }
function lex(src: string): Tok[] {
  const out: Tok[] = []; let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) { i++; continue }
    if (/[0-9.]/.test(c)) { let j = i; while (/[0-9.]/.test(src[j] ?? '')) j++; out.push({ t: 'n', v: src.slice(i, j) }); i = j; continue }
    if (c === '"' || c === "'") { const j = src.indexOf(c, i + 1); if (j < 0) throw new Error('Unclosed string'); out.push({ t: 's', v: src.slice(i + 1, j) }); i = j + 1; continue }
    if (/[A-Za-z_]/.test(c)) { let j = i; while (/[\w]/.test(src[j] ?? '')) j++; out.push({ t: 'id', v: src.slice(i, j) }); i = j; continue }
    const two = src.slice(i, i + 2)
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue }
    if ('+-*/%<>!'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue }
    if ('()'.includes(c)) { out.push({ t: 'p', v: c }); i++; continue }
    throw new Error(`Unexpected "${c}"`)
  }
  return out
}
type V = number | string | boolean
export function evaluate(src: string, vars: Vars): V {
  const toks = lex(src); let p = 0
  const peek = () => toks[p], next = () => toks[p++]
  const bin = (levels: string[][], i: number): (() => V) => {
    if (i === levels.length) return unary
    const sub = bin(levels, i + 1)
    return () => { let l = sub(); while (peek()?.t === 'op' && levels[i].includes(peek().v)) { const o = next().v, r = sub(); l = apply(o, l, r) } return l }
  }
  const apply = (o: string, a: V, b: V): V => {
    switch (o) {
      case '+': return typeof a === 'string' || typeof b === 'string' ? String(a) + String(b) : (a as number) + (b as number)
      case '-': return (a as number) - (b as number); case '*': return (a as number) * (b as number)
      case '/': if (b === 0) throw new Error('Division by zero'); return (a as number) / (b as number)
      case '%': return (a as number) % (b as number)
      case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b
      case '==': return a === b; case '!=': return a !== b; case '&&': return !!a && !!b; case '||': return !!a || !!b
    }
    throw new Error('Bad operator ' + o)
  }
  function unary(): V {
    const t = peek()
    if (t?.t === 'op' && (t.v === '-' || t.v === '!')) { next(); const v = unary(); return t.v === '-' ? -(v as number) : !v }
    return atom()
  }
  function atom(): V {
    const t = next(); if (!t) throw new Error('Unexpected end')
    if (t.t === 'n') return Number(t.v)
    if (t.t === 's') return t.v
    if (t.t === 'id') { if (t.v === 'true') return true; if (t.v === 'false') return false; if (!(t.v in vars)) throw new Error(`Unknown variable "${t.v}"`); return vars[t.v] }
    if (t.v === '(') { const v = top(); if (next()?.v !== ')') throw new Error('Missing )'); return v }
    throw new Error('Unexpected ' + t.v)
  }
  const top = bin([['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']], 0)
  const v = top(); if (p < toks.length) throw new Error('Unexpected ' + toks[p].v); return v
}
/** Run "x = x + 1; y = 2" assignments. */
export function runAssignments(src: string, vars: Vars): Vars {
  const out = { ...vars }
  for (const part of src.split(/[;\n]/).map(s => s.trim()).filter(Boolean)) {
    const m = part.match(/^([A-Za-z_]\w*)\s*(\+|-|\*|\/)?=\s*(.+)$/)
    if (!m) continue
    const v = evaluate(m[3], out); out[m[1]] = m[2] ? (evaluate(`${m[1]} ${m[2]} (${m[3]})`, out)) : v
  }
  return out
}
