param(
    [ValidateSet('dev', 'build', 'test', 'preview', 'format', 'format:check', 'api')]
    [string]$Task = 'dev'
)

$ErrorActionPreference = 'Stop'
if ($Task -eq 'api') {
    $cargo = Join-Path $HOME '.cargo/bin/cargo.exe'
    if (-not (Test-Path -LiteralPath $cargo)) { $cargo = 'cargo' }
    & $cargo run --locked --manifest-path (Join-Path $PSScriptRoot 'apps/server/Cargo.toml')
    if ($LASTEXITCODE -ne 0) { throw 'Could not run the Rust API.' }
    return
}

# This desktop has multiple Node installations. Choose a compatible one for this process.
$runtime = Get-Command node.exe -All | Where-Object {
    [version](& $_.Source -p 'process.versions.node') -ge [version]'22.12.0'
} | Select-Object -First 1
if (-not $runtime) { throw 'Use Node 24 or a compatible Node release from 22.12 onward.' }

$originalPath = $env:Path
Push-Location -LiteralPath (Join-Path $PSScriptRoot 'apps/web')
try {
    $env:Path = "$(Split-Path -Parent $runtime.Source);$HOME\.cargo\bin;$originalPath"
    $npm = Join-Path (Split-Path -Parent (Get-Command npm.cmd).Source) 'node_modules/npm/bin/npm-cli.js'
    & $runtime.Source $npm run $Task
    if ($LASTEXITCODE -ne 0) { throw "Web task $Task failed." }
} finally {
    $env:Path = $originalPath
    Pop-Location
}
