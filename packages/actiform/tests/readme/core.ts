import { array, createForm, field, getField, object, SubmitError } from 'actiform';

const required = (value: string) => (value === '' ? 'Required' : undefined);
const toNumber = (incoming: unknown) => Number(incoming);

export const form = createForm(
  object({
    customer: field({ default: '', validate: required }),
    lines: array({
      item: object({
        qty: field({ default: 1, updater: toNumber }),
        price: field({ default: 0, updater: toNumber }),
        total: field({
          default: 0,
          dependsOn: ({ path }) => [path<number>('qty'), path<number>('price')],
          react: ([qty, price]) => qty * price,
        }),
      }),
      default: [{}],
    }),
  }),
);

// What the input shows, then validation.
form.child('customer').send({ type: 'change', value: 'Ada' });
form.child('customer').send({ type: 'blur' });

// A value set by code is validated at once.
getField(form, 'lines.0.price')?.send({ type: 'set', value: '4' });

export const result = await form.submit((values) => {
  if (values.customer === 'nobody') {
    throw new SubmitError({ fields: { customer: 'Unknown customer' } });
  }
});
