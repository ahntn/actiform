import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

import { onRequest } from '../shared/on-request';
import { ProfileForm } from './profile-form';

const meta = {
  title: 'Forms/Nested',
  component: ProfileForm,
} satisfies Meta<typeof ProfileForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Profile: Story = {
  play: onRequest(async (context) => {
    const { canvas } = context;
    const street = canvas.getByLabelText('Street');
    const password = canvas.getByLabelText('Password');
    const confirm = canvas.getByLabelText('Confirm password');
    const submit = canvas.getByRole('button', { name: 'Save profile' });

    await userEvent.type(canvas.getByLabelText('Display name'), 'Quill');
    await userEvent.click(submit);
    // The first invalid path is two objects deep.
    await waitFor(() => expect(street).toHaveFocus());
    await expect(canvas.getByRole('group', { name: 'Address (needs attention)' })).toBeVisible();

    await userEvent.type(street, '4 Lantern Row');
    await userEvent.type(canvas.getByLabelText('Town'), 'Norwick');
    await userEvent.type(password, 'long enough');
    await userEvent.type(confirm, 'long enough');
    await userEvent.tab();
    await expect(confirm).toHaveAttribute('aria-invalid', 'false');

    // Changing the password revalidates the confirmation.
    await userEvent.type(password, '!');
    await userEvent.tab();
    await waitFor(() => expect(confirm).toHaveAccessibleDescription(/do not match/));

    await userEvent.type(confirm, '!');
    await userEvent.click(submit);
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Profile saved.'));
  }),
};
