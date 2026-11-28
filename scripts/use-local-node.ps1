# Run with dot-sourcing: . .\scripts\use-local-node.ps1
$homeMenuNode = Join-Path $PSScriptRoot '..\.local\tooling\node_modules\node\bin'
if (-not (Test-Path -LiteralPath (Join-Path $homeMenuNode 'node.exe'))) {
  throw 'Local Node is missing. Install Node 24 LTS, or run: npm install --prefix .local/tooling node@24'
}
$env:PATH = (Resolve-Path -LiteralPath $homeMenuNode).Path + ';' + $env:PATH
node --version
