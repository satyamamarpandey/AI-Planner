import { create } from 'zustand';
import type { NewTask } from './data';

interface UIState {
  /** task editor: an existing id, a draft for a new task, or null when closed */
  editor: { id?: string; draft?: Partial<NewTask> } | null;
  openEditor: (e: { id?: string; draft?: Partial<NewTask> }) => void;
  closeEditor: () => void;
  toast: { text: string; key: number } | null;
  showToast: (text: string) => void;
  /** Voice assistant overlay. `intent` lets other code open it with a job to do. */
  jarvis: { open: boolean; intent?: { kind: 'listen' } | { kind: 'say'; text: string } | { kind: 'run'; text: string } | { kind: 'briefing' }; key: number };
  openJarvis: (intent?: UIState['jarvis']['intent']) => void;
  closeJarvis: () => void;
}

export const useUI = create<UIState>((set) => ({
  editor: null,
  openEditor: (e) => set({ editor: e }),
  closeEditor: () => set({ editor: null }),
  toast: null,
  showToast: (text) => set({ toast: { text, key: Date.now() } }),
  jarvis: { open: false, key: 0 },
  openJarvis: (intent) => set({ jarvis: { open: true, intent, key: Date.now() } }),
  closeJarvis: () => set((s) => ({ jarvis: { ...s.jarvis, open: false, intent: undefined } })),
}));

export const openJarvis = (intent?: UIState['jarvis']['intent']) => useUI.getState().openJarvis(intent);

export const toast = (text: string) => useUI.getState().showToast(text);
