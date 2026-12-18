import { useState } from 'react';

import type { RenderTally } from './render-tally';

type RenderReportProps = {
  tally: RenderTally;
  total: number;
};

/**
 * Holds the reading itself. In the form's parent, asking for the count would render every
 * field again and move the counters it reports on.
 */
export const RenderReport = (props: RenderReportProps) => {
  const { tally, total } = props;
  const [reading, setReading] = useState<number>();
  return (
    <>
      <div className="af-actions">
        <button
          type="button"
          onClick={() => {
            setReading(tally.size);
          }}
        >
          Count fields that re-rendered
        </button>
      </div>
      <p role="status" className="af-status">
        {reading === undefined
          ? ''
          : `${String(reading)} of ${String(total)} fields have rendered again since mounting.`}
      </p>
    </>
  );
};
