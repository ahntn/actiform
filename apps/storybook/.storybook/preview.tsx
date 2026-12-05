import type { Preview } from '@storybook/react-vite';

import '../src/shared/forms.css';
import './docs.css';
import { theme } from './theme';

const preview: Preview = {
  parameters: {
    layout: 'padded',
    // An axe violation fails the story test, not just the panel.
    a11y: { test: 'error' },
    docs: { theme },
    options: { storySort: { order: ['Introduction', 'Accessibility', 'Forms'] } },
  },
};

export default preview;
