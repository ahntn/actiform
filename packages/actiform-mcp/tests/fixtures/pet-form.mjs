import { createForm, field, object } from 'actiform';

export default {
  form: createForm(object({ petName: field({ default: '' }) })),
  title: 'Pet form',
  fields: { petName: { type: 'string', label: 'Pet name' } },
  onSubmit: () => undefined,
};
