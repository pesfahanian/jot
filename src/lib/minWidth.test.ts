import { describe, expect, it } from 'vitest'
import { minWidthFor } from './minWidth'

describe('minWidthFor', () => {
  it('needs 1000px for the full shell, 760 without the sidebar, 640 in comfy mode', () => {
    expect(minWidthFor({ comfy: null, sidebarOpen: true })).toBe(1000)
    expect(minWidthFor({ comfy: null, sidebarOpen: false })).toBe(760)
    expect(minWidthFor({ comfy: { paneId: 'p' }, sidebarOpen: true })).toBe(640)
    expect(minWidthFor({ comfy: { paneId: 'p' }, sidebarOpen: false })).toBe(640)
  })
})
