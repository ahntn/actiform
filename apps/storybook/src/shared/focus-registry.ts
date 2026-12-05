/**
 * Maps a node to the element that stands for it. Keyed by node, not by path or id,
 * because a path moves to another row on reorder and a node never does.
 */
export type FocusRegistry = {
  register(node: object): (element: HTMLElement | null) => (() => void) | undefined;
  /** False when nothing is on screen for the node. */
  focus(node: object): boolean;
};

export const createFocusRegistry = (): FocusRegistry => {
  const elements = new WeakMap<object, HTMLElement>();
  return {
    register: (node) => (element) => {
      if (!element) {
        return undefined;
      }
      elements.set(node, element);
      return () => {
        if (elements.get(node) === element) {
          elements.delete(node);
        }
      };
    },
    focus: (node) => {
      const element = elements.get(node);
      element?.focus();
      return element !== undefined;
    },
  };
};
