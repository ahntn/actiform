import type { FormNode } from 'actiform';
import { useNodeState, useRows } from 'actiform/react';
import { useId, useLayoutEffect, useRef, useState } from 'react';

import type { FocusRegistry } from '../shared/focus-registry';
import type { LinesNode } from './definition';
import { OrderLine } from './order-line';

type OrderLinesProps = {
  lines: LinesNode;
  form: FormNode;
  registry: FocusRegistry;
};

/** The rows, and where focus goes after each row operation. */
export const OrderLines = (props: OrderLinesProps) => {
  const { lines, form, registry } = props;
  const rows = useRows(lines);
  const error = useNodeState(lines, (state) => state.error);
  const [announcement, setAnnouncement] = useState('');
  const nextFocus = useRef<() => void>(null);
  const errorId = useId();

  // Run after the new rows are on screen.
  useLayoutEffect(() => {
    nextFocus.current?.();
    nextFocus.current = null;
  }, [rows]);

  const add = () => {
    const row = lines.append();
    if (row) {
      nextFocus.current = () => registry.focus(row.node.child('product'));
      setAnnouncement(`Line ${String(rows.length + 1)} added.`);
    }
  };

  const move = (index: number, offset: -1 | 1, button: HTMLButtonElement) => {
    const target = index + offset;
    if (target < 0 || target >= rows.length) {
      return;
    }
    // Moving the row's DOM can drop focus.
    nextFocus.current = () => {
      button.focus();
    };
    lines.move(index, target);
    setAnnouncement(`Line ${String(index + 1)} moved to ${String(target + 1)}.`);
  };

  const remove = (index: number, uid: string) => {
    // The row that takes its place, else the one before, else the add button.
    const neighbour = rows[index + 1] ?? rows[index - 1];
    nextFocus.current = () => registry.focus(neighbour ? neighbour.node.child('product') : lines);
    lines.remove(uid);
    setAnnouncement(`Line ${String(index + 1)} removed.`);
  };

  return (
    <>
      {rows.map((row, index) => (
        <OrderLine
          key={row.uid}
          line={row.node}
          form={form}
          registry={registry}
          position={index + 1}
          isFirst={index === 0}
          isLast={index === rows.length - 1}
          onMove={(offset, button) => {
            move(index, offset, button);
          }}
          onRemove={() => {
            remove(index, row.uid);
          }}
        />
      ))}
      {error !== undefined && (
        <p id={errorId} className="af-error">
          {error}
        </p>
      )}
      <div className="af-actions">
        <button
          type="button"
          ref={registry.register(lines)}
          aria-describedby={error === undefined ? undefined : errorId}
          onClick={add}
        >
          Add line
        </button>
      </div>
      <p role="status" className="af-status">
        {announcement}
      </p>
    </>
  );
};
