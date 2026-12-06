import { StateEffect, type Transaction } from '@codemirror/state'
import type { Annotation } from '@/lib/db'

// A change to a document's highlights, underlines and notes as a step in the
// editor's history (editor/annotations.ts): the list before and after. Its
// own module so the session (editor/sessions.ts) can tell such transactions
// apart without importing the annotations extension.
export const marksChanged = StateEffect.define<{ before: Annotation[]; after: Annotation[] }>()

// An undo or redo that puts a list back: the list is set whole, so it must
// not also be mapped through the same transaction's text changes.
export const carriesMarks = (tr: Transaction) => tr.effects.some((e) => e.is(marksChanged))
