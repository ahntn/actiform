import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// The stdio tests run the built server, so build it first rather than trust an old dist.
export default function setup(): void {
  execFileSync('pnpm', ['exec', 'tsdown', '--log-level', 'warn'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: 'inherit',
  });
}
