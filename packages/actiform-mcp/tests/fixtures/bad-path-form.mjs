import { createForm, field, object } from 'actiform';

export default {
  form: createForm(object({ petName: field({ default: '' }) })),
  title: 'Broken form',
  fields: { nothing: { type: 'string', label: 'Not in the form' } },
  onSubmit: () => undefined,
};
