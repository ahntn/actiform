// The framework's strictMode option (main.ts) does not reach story tests, and a nested
// <StrictMode> does not run effects twice. The renderer reads this global when it loads.
Object.assign(globalThis, { FRAMEWORK_OPTIONS: { strictMode: true } });
