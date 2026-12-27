import { create } from 'zustand'
export const useUi = create<{ hl: Record<string, string>; setHl: (h: Record<string, string>) => void }>(set => ({ hl: {}, setHl: hl => set({ hl }) }))
