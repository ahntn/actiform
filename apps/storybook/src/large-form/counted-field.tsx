import type { FieldNode } from 'actiform';
import { useField } from 'actiform/react';
import { useId } from 'react';

import type { RenderTally } from './render-tally';
import { useRenderCount } from './use-render-count';

type CountedFieldProps = {
  node: FieldNode<string>;
  label: string;
  tally: RenderTally;
};

export const CountedField = (props: CountedFieldProps) => {
  const { node, label, tally } = props;
  const field = useField(node);
  const id = useId();
  const output = useRenderCount(id, tally);
  return (
    <div className="af-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={field.value ?? ''}
        aria-describedby={`${id}-count`}
        onChange={(event) => {
          field.onChange(event.target.value);
        }}
        onBlur={field.onBlur}
      />
      <p id={`${id}-count`} className="af-hint">
        Renders: <span ref={output} data-testid="render-count" />
      </p>
    </div>
  );
};
