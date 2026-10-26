// Which animal the loupe is about (ЭСБМ components/Loupe.tsx: AnimalCard reports hover, AnimalLoupe renders).
import { create } from 'zustand';
import type { Cid } from '@evo/engine';

export interface LoupeTarget {
  id: Cid;
  el: HTMLElement;
  immediate: boolean;
}

export const useLoupe = create<{ target: LoupeTarget | null }>(() => ({ target: null }));

export const loupe = {
  enter(id: Cid, el: HTMLElement, immediate = false) {
    useLoupe.setState({ target: { id, el, immediate } });
  },
  leave(el?: HTMLElement) {
    const t = useLoupe.getState().target;
    if (!t || (el && t.el !== el)) return;
    useLoupe.setState({ target: null });
  },
  close() {
    useLoupe.setState({ target: null });
  },
};
