import { create } from 'storybook/theming';

const FONT = 'system-ui, sans-serif';
const FONT_CODE = 'ui-monospace, SFMono-Regular, Menlo, monospace';

const shared = {
  brandTitle: 'actiform',
  fontBase: FONT,
  fontCode: FONT_CODE,
  appBorderRadius: 6,
  inputBorderRadius: 6,
};

// The same values as the form tokens in forms.css.
const light = create({
  ...shared,
  base: 'light',
  colorPrimary: '#1f5fbf',
  colorSecondary: '#1f5fbf',
  appBg: '#f4f5f7',
  appContentBg: '#ffffff',
  appPreviewBg: '#ffffff',
  barBg: '#ffffff',
  textColor: '#1b1d21',
  textMutedColor: '#545b66',
});

const dark = create({
  ...shared,
  base: 'dark',
  colorPrimary: '#8ab4f8',
  colorSecondary: '#8ab4f8',
  appBg: '#101216',
  appContentBg: '#16181c',
  appPreviewBg: '#16181c',
  barBg: '#16181c',
  textColor: '#e7e9ed',
  textMutedColor: '#a9b0bb',
});

/** Follows the system setting, as the forms do. Read once, on load. */
export const theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? dark : light;
