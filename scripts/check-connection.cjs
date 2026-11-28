const fs = require('node:fs');
const env = Object.fromEntries(
  fs
    .readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith('#'))
    .map((line) => {
      const n = line.indexOf('=');
      return [
        line.slice(0, n).trim(),
        line
          .slice(n + 1)
          .trim()
          .replace(/^["']|["']$/g, ''),
      ];
    }),
);
async function main() {
  const url = new URL(env.EXPO_PUBLIC_SUPABASE_URL);
  const response = await fetch(`${url.origin}/rest/v1/rpc/create_household`, {
    method: 'POST',
    headers: { apikey: env.EXPO_PUBLIC_SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_name: 'Connection probe' }),
  });
  const body = await response.json();
  console.log(
    JSON.stringify({
      apiReachable: true,
      status: response.status,
      schemaAvailable: body.code !== 'PGRST202',
      code: body.code,
    }),
  );
}
main().catch((error) => {
  console.error('Connection diagnostic failed:', error.code || error.name);
  process.exitCode = 1;
});
