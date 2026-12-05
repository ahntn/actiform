import { useForm } from 'actiform/react';

import { wait } from '../shared/fake-server';
import { FormSection } from '../shared/form-section';
import { FormShell } from '../shared/form-shell';
import { TextField } from '../shared/text-field';
import { useFocusRegistry } from '../shared/use-focus-registry';
import { profileDefinition } from './definition';

const DELAY_MS = 200;

export const ProfileForm = () => {
  const form = useForm(profileDefinition);
  const registry = useFocusRegistry();
  const address = form.child('contact').child('address');
  const security = form.child('security');
  return (
    <FormShell
      form={form}
      registry={registry}
      label="Profile"
      submitLabel="Save profile"
      successMessage="Profile saved."
      onSubmit={(_values, context) => wait(DELAY_MS, context.signal)}
    >
      <TextField
        node={form.child('displayName')}
        form={form}
        registry={registry}
        label="Display name"
      />
      <FormSection node={address} form={form} title="Address">
        <TextField node={address.child('street')} form={form} registry={registry} label="Street" />
        <TextField node={address.child('town')} form={form} registry={registry} label="Town" />
      </FormSection>
      <FormSection node={security} form={form} title="Security">
        <TextField
          node={security.child('password')}
          form={form}
          registry={registry}
          label="Password"
          type="password"
        />
        <TextField
          node={security.child('confirm')}
          form={form}
          registry={registry}
          label="Confirm password"
          type="password"
        />
      </FormSection>
    </FormShell>
  );
};
