import { useEffect, useRef, useState } from 'react';

import { createForm, type FormNode, type ObjectDef, type Shape } from '../core/index';

/**
 * A form owned by one component, created once: later definitions are ignored.
 *
 * Destruction waits a microtask, so StrictMode's unmount and remount keeps the form.
 * React also runs effect cleanups when <Activity> hides a tree, which destroys the form.
 * A form that must survive that belongs to the app: use createForm.
 */
export const useForm = <TShape extends Shape>(definition: ObjectDef<TShape>): FormNode<TShape> => {
  const [form] = useState(() => createForm(definition));
  const mounts = useRef(0);
  useEffect(() => {
    mounts.current += 1;
    return () => {
      mounts.current -= 1;
      queueMicrotask(() => {
        if (mounts.current === 0) {
          form.destroy();
        }
      });
    };
  }, [form]);
  return form;
};
