import type { FieldNode } from 'actiform';
import { useField } from 'actiform/react';

type AvailabilityProps = {
  node: FieldNode<string>;
};

/** Announces the lookup, which a sighted user sees and a screen reader user would not. */
export const Availability = (props: AvailabilityProps) => {
  const { node } = props;
  const message = useField(node, (state) => {
    if (state.isChecking) {
      return 'Checking availability…';
    }
    if (state.isPending || state.isMissing || state.current === '') {
      return '';
    }
    return state.error ?? 'That name is available.';
  });
  return (
    <p role="status" aria-label="Availability" className="af-status">
      {message}
    </p>
  );
};
