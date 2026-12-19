import { useEffect, useMemo, useState } from 'react'
import { COMMANDS } from '@/state/commands'
import { editorKeymap } from '@/editor/keymap'
import { browserOwns, formatKey, isMac, keyOfEvent, normKey } from '@/lib/shortcuts'

// Dev-only key check (open /?specimen=keys, owner round 8): every default
// shortcut, app and editor, ticked as the browser actually delivers it to
// the page. Press through them in each browser (Firefox, Safari); keys that
// never tick are kept by the browser. Every key that arrives is
// default-prevented here, so the browser's own action doesn't run; keys the
// browser always keeps (⌘W, ⌘Q, …) are left out. "copy report" gives the
// results as text.

interface Row {
  key: string
  what: string
  from: 'app' | 'editor'
}

interface Seen {
  key: string
  code: string
  mods: string
}

function rows(): Row[] {
  const out: Row[] = []
  const have = new Set<string>()
  const add = (key: string, what: string, from: Row['from']) => {
    const k = normKey(key)
    if (have.has(k) || browserOwns(k)) return
    // Something held besides Shift: plain and Shift-only keys type text.
    const mods = k.split('-').slice(0, -1)
    if (!mods.some((m) => m !== 'Shift')) return
    have.add(k)
    out.push({ key: k, what, from })
  }
  for (const c of COMMANDS) for (const k of c.keys) add(k, c.title, 'app')
  for (const b of editorKeymap) {
    const k = (isMac ? b.mac : b.win ?? b.linux) ?? b.key
    if (!k || k.includes(' ')) continue
    const name = (b.run?.name || 'editor command').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
    add(k, name, 'editor')
    if (b.shift) add(`Shift-${k}`, `${name} (shift)`, 'editor')
  }
  return out
}

export function KeysSpecimen() {
  const all = useMemo(() => rows(), [])
  const [seen, setSeen] = useState<Record<string, Seen>>({})
  const [last, setLast] = useState<string>('')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keyOfEvent(e)
      if (!k) return
      const mods = [e.metaKey && 'meta', e.ctrlKey && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift'].filter(Boolean).join('+')
      setLast(`${k}  ·  key "${e.key}"  code ${e.code}  ${mods}`)
      if (!k.split('-').slice(0, -1).some((m) => m !== 'Shift')) return
      e.preventDefault()
      setSeen((s) => ({ ...s, [normKey(k)]: { key: e.key, code: e.code, mods } }))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  const done = all.filter((r) => seen[r.key]).length
  const report = () => {
    const ua = navigator.userAgent
    const lines = all.map((r) => {
      const s = seen[r.key]
      return `${s ? 'OK  ' : 'MISS'}  ${formatKey(r.key).padEnd(10)}  ${r.from.padEnd(6)}  ${r.what}${s ? `   [key "${s.key}" ${s.code} ${s.mods}]` : ''}`
    })
    void navigator.clipboard.writeText(`${ua}\n${done}/${all.length} arrived\n\n${lines.join('\n')}`)
  }
  return (
    <div className="min-h-screen bg-background p-6 font-sans text-foreground">
      <div className="mx-auto flex max-w-[760px] flex-col gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[17px] font-semibold">keys</h1>
          <span className="font-mono text-[12px] text-muted-foreground">
            {done} / {all.length} arrived
          </span>
          <button type="button" onClick={report} className="ml-auto rounded-md border border-border-strong px-2.5 py-1 font-mono text-[11.5px] hover:bg-hover-lift">
            copy report
          </button>
        </div>
        <p className="text-[12.5px] text-secondary-foreground">
          Press each shortcut below, in any order. A row ticks when the page receives it. Rows left unticked are kept by this browser.
        </p>
        <div className="font-mono text-[11.5px] text-muted-foreground">last: {last || '—'}</div>
        <div className="flex flex-col rounded-(--radius-panel) border border-border-strong bg-card">
          {all.map((r) => {
            const s = seen[r.key]
            return (
              <div key={r.key} className="flex items-center gap-3 border-b border-border px-3 py-1.5 text-[12.5px] last:border-b-0">
                <span className={s ? 'w-4 text-[#0B7643]' : 'w-4 text-ink-dim'}>{s ? '✓' : '·'}</span>
                <span className="w-[84px] flex-none font-mono">{formatKey(r.key)}</span>
                <span className="w-[52px] flex-none font-mono text-[11px] text-muted-foreground">{r.from}</span>
                <span className="flex-auto text-secondary-foreground">{r.what}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
