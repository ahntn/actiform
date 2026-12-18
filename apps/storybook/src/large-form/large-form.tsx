import { useForm, useRows } from 'actiform/react';
import { useState } from 'react';

import { CountedField } from './counted-field';
import { createInventoryDefinition, FIELDS_PER_ROW } from './definition';
import { RenderReport } from './render-report';
import type { RenderTally } from './render-tally';

type LargeFormProps = {
  /** Read once. A story that needs another size is a separate mount. */
  rowCount: number;
};

export const LargeForm = (props: LargeFormProps) => {
  const { rowCount } = props;
  const [definition] = useState(() => createInventoryDefinition(rowCount));
  const form = useForm(definition);
  const rows = useRows(form.child('items'));
  const [tally] = useState<RenderTally>(() => new Set());
  const total = rows.length * FIELDS_PER_ROW;
  return (
    <div className="af-panel">
      <p>
        {`${String(total)} fields. Each count is measured live in this tab. They are not benchmark
        results.`}
      </p>
      <RenderReport tally={tally} total={total} />
      {rows.map((row, index) => (
        <fieldset key={row.uid} className="af-section">
          <legend>{`Item ${String(index + 1)}`}</legend>
          <CountedField node={row.node.child('name')} label="Name" tally={tally} />
          <CountedField node={row.node.child('note')} label="Note" tally={tally} />
        </fieldset>
      ))}
    </div>
  );
};
