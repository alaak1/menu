import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
// Buffer output: failed CLI authentication must not truncate the checked-in types.
const result = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['supabase', 'gen', 'types', 'typescript', '--linked'],
  { encoding: 'utf8', shell: process.platform === 'win32', windowsHide: true },
);
if (result.status !== 0 || !result.stdout.includes('export type Database')) {
  console.error(
    'Supabase type generation failed. Authenticate and link the project, then retry. Existing types were preserved.',
  );
  process.exitCode = 1;
} else {
  await writeFile('src/types/database.ts', result.stdout);
  console.log('Generated linked project types. Review the diff and run npm run check.');
}
