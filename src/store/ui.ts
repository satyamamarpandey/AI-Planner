import { create } from 'zustand';
import type { NewTask } from './data';

interface UIState {
  /** task editor: an existing id, a draft for a new task, or null when closed */
  editor: { id?: string; draft?: Partial<NewTask> } | null;
  openEditor: (e: { id?: string; draft?: Partial<NewTask> }) => void;
  closeEditor: () => void;
  toast: { text: string; key: number } | null;
  showToast: (text: string) => void;
}

export const useUI = create<UIState>((set) => ({
  editor: null,
  openEditor: (e) => set({ editor: e }),
  closeEditor: () => set({ editor: null }),
  toast: null,
  showToast: (text) => set({ toast: { text, key: Date.now() } }),
}));

export const toast = (text: string) => useUI.getState().showToast(text);
