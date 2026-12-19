import { activeEditor } from '@/editor/annotations'
import { foldAllSections, foldLevel, unfoldAllSections } from '@/editor/folding'
import { isRenderTab } from './layout'
import { focusedPane, useWorkspace } from './workspace'

// Folding sections (owner, round 8) acts on what the focused pane shows:
// its rendered view, if that's its tab, else the editor. Editor and
// rendered view fold separately (owner).
export interface FoldTarget {
  foldAll(): void
  unfoldAll(): void
  foldLevel(level: number): void
}

const renderedByPane = new Map<string, FoldTarget>()

// A rendered view offers its folds while it's on screen in its pane.
export function offerRenderedFolds(paneId: string, target: FoldTarget): () => void {
  renderedByPane.set(paneId, target)
  return () => {
    if (renderedByPane.get(paneId) === target) renderedByPane.delete(paneId)
  }
}

export function foldTarget(): FoldTarget | null {
  const pane = focusedPane(useWorkspace.getState())
  if (pane && isRenderTab(pane.active)) return renderedByPane.get(pane.id) ?? null
  const ed = activeEditor()
  if (!ed) return null
  const { view } = ed
  return {
    foldAll: () => foldAllSections(view),
    unfoldAll: () => unfoldAllSections(view),
    foldLevel: (n) => foldLevel(view, n),
  }
}
