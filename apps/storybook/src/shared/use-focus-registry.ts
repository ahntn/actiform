import { useState } from 'react';

import { createFocusRegistry, type FocusRegistry } from './focus-registry';

export const useFocusRegistry = (): FocusRegistry => {
  const [registry] = useState(createFocusRegistry);
  return registry;
};
