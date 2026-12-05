import type { Preview } from '@storybook/react-vite';

import '../src/shared/forms.css';

const preview: Preview = {
  parameters: {
    layout: 'padded',
    // An axe violation fails the story test, not just the panel.
    a11y: { test: 'error' },
  },
};

export default preview;
