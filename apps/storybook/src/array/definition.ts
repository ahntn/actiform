import { array, field, object, type NodeOf } from 'actiform';
import { zodValidator } from 'actiform/zod';
import { z } from 'zod';

const isAmount = (value: string) => value.trim() !== '' && Number(value) >= 0;

const lineDefinition = object({
  product: field({
    default: '',
    validate: zodValidator(z.string().min(1, 'Enter a product.')),
  }),
  quantity: field({
    default: '1',
    validate: (value) => (isAmount(value) ? undefined : 'Enter a quantity.'),
  }),
  price: field({
    default: '0',
    validate: (value) => (isAmount(value) ? undefined : 'Enter a price.'),
  }),
  total: field({
    default: '0.00',
    // Paths start beside the field, so each row reads its own quantity and price.
    dependsOn: ({ path }) => [path<string>('quantity'), path<string>('price')],
    react: (dependencies) => {
      const [quantity, price] = dependencies;
      return (Number(quantity) * Number(price)).toFixed(2);
    },
  }),
});

export const orderDefinition = object({
  reference: field({
    default: '',
    validate: zodValidator(z.string().min(1, 'Enter an order reference.')),
  }),
  lines: array({
    item: lineDefinition,
    default: [{ product: '' }],
    validate: (lines) => (lines.length > 0 ? undefined : 'Add at least one line.'),
  }),
});

export type LineNode = NodeOf<typeof lineDefinition>;
export type LinesNode = NodeOf<(typeof orderDefinition)['shape']['lines']>;
