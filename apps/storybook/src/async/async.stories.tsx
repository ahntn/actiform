import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';

import { onRequest } from '../shared/on-request';
import { SignUpForm } from './sign-up-form';

const meta = {
  title: 'Forms/Async validation',
  component: SignUpForm,
  args: { submitMs: 200 },
} satisfies Meta<typeof SignUpForm>;

export default meta;

type Story = StoryObj<typeof meta>;

const SLOW = { timeout: 3000 };

export const Username: Story = {
  play: onRequest(async (context) => {
    const { canvas } = context;
    const username = canvas.getByLabelText('Username');
    const availability = canvas.getByRole('status', { name: 'Availability' });

    await userEvent.type(username, 'marlin');
    await waitFor(() => expect(availability).toHaveTextContent('Checking availability…'), SLOW);
    // Typing again aborts that lookup, so "taken" must never be shown for the new value.
    await userEvent.type(username, 'a');
    await waitFor(() => expect(availability).toHaveTextContent('available.'), SLOW);
    await expect(username).toHaveAttribute('aria-invalid', 'false');

    await userEvent.type(username, '{Backspace}');
    await waitFor(() => expect(username).toHaveAccessibleDescription(/That name is taken\./), SLOW);
    await expect(username).toHaveAttribute('aria-invalid', 'true');
  }),
};

export const SlowSubmit: Story = {
  args: { submitMs: 60_000 },
  play: onRequest(async (context) => {
    const { canvas } = context;
    const username = canvas.getByLabelText('Username');
    const submit = canvas.getByRole('button', { name: 'Create account' });

    await userEvent.type(username, 'harbour');
    await userEvent.click(submit);
    await waitFor(() => expect(username).toBeDisabled());
    await expect(submit).toHaveAttribute('aria-disabled', 'true');

    canvas.getByRole('button', { name: 'Cancel' }).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(username).toBeEnabled());
    await waitFor(() => expect(canvas.getByText('Cancelled.')).toBeVisible());
    await waitFor(() => expect(submit).toHaveFocus());
  }),
};
