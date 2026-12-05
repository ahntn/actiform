import type { FormNode } from 'actiform';
import type { MouseEvent } from 'react';

import type { FocusRegistry } from '../shared/focus-registry';
import { TextField } from '../shared/text-field';
import type { LineNode } from './definition';

type OrderLineProps = {
  line: LineNode;
  form: FormNode;
  registry: FocusRegistry;
  position: number;
  isFirst: boolean;
  isLast: boolean;
  onMove: (offset: -1 | 1, button: HTMLButtonElement) => void;
  onRemove: () => void;
};

export const OrderLine = (props: OrderLineProps) => {
  const { line, form, registry, position, isFirst, isLast, onMove, onRemove } = props;
  const name = `line ${String(position)}`;
  const move = (offset: -1 | 1) => (event: MouseEvent<HTMLButtonElement>) => {
    onMove(offset, event.currentTarget);
  };
  return (
    <fieldset className="af-section">
      <legend>{`Line ${String(position)}`}</legend>
      <TextField node={line.child('product')} form={form} registry={registry} label="Product" />
      <TextField
        node={line.child('quantity')}
        form={form}
        registry={registry}
        label="Quantity"
        inputMode="numeric"
      />
      <TextField
        node={line.child('price')}
        form={form}
        registry={registry}
        label="Unit price"
        inputMode="decimal"
      />
      <TextField
        node={line.child('total')}
        form={form}
        registry={registry}
        label="Line total"
        isReadOnly
      />
      <div className="af-actions">
        {/* aria-disabled, so a button keeps focus when its row reaches an end. */}
        <button type="button" aria-disabled={isFirst} onClick={move(-1)}>
          {`Move ${name} up`}
        </button>
        <button type="button" aria-disabled={isLast} onClick={move(1)}>
          {`Move ${name} down`}
        </button>
        <button type="button" onClick={onRemove}>
          {`Remove ${name}`}
        </button>
      </div>
    </fieldset>
  );
};
