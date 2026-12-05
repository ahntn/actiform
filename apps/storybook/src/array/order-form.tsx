import { useForm } from 'actiform/react';

import { wait } from '../shared/fake-server';
import { FormShell } from '../shared/form-shell';
import { TextField } from '../shared/text-field';
import { useFocusRegistry } from '../shared/use-focus-registry';
import { orderDefinition } from './definition';
import { OrderLines } from './order-lines';

const DELAY_MS = 200;

export const OrderForm = () => {
  const form = useForm(orderDefinition);
  const registry = useFocusRegistry();
  return (
    <FormShell
      form={form}
      registry={registry}
      label="Order"
      submitLabel="Place order"
      successMessage="Order placed."
      onSubmit={(_values, context) => wait(DELAY_MS, context.signal)}
    >
      <TextField
        node={form.child('reference')}
        form={form}
        registry={registry}
        label="Order reference"
      />
      <OrderLines lines={form.child('lines')} form={form} registry={registry} />
    </FormShell>
  );
};
