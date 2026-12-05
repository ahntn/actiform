// Vite's `?raw` import: a file's text, without needing Node types.
declare module '*?raw' {
  const text: string;
  export default text;
}
