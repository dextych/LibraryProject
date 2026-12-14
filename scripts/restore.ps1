param(
    [Parameter(Mandatory = $true)][string]$BackupFile,
    [Parameter(Mandatory = $true)][string]$TargetDatabase
)
$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$EnvFile = Join-Path $ProjectRoot '.env'
if (-not (Test-Path -LiteralPath $EnvFile)) { throw 'Create .env first and set DB_HOST, DB_PORT and DB_USER.' }
$Settings = @{}
foreach ($Line in Get-Content -LiteralPath $EnvFile) {
    if ($Line -match '^\s*(DB_HOST|DB_PORT|DB_USER|DB_PASSWORD)\s*=\s*(.*)\s*$') { $Settings[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'") }
}
foreach ($Key in @('DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD')) { if (-not $Settings[$Key]) { throw "Missing $Key in .env." } }
$ResolvedBackup = (Resolve-Path -LiteralPath $BackupFile).Path
if (-not (Test-Path -LiteralPath $ResolvedBackup -PathType Leaf)) { throw 'Backup file does not exist.' }
Write-Output "The selected restore target is PostgreSQL database '$TargetDatabase' on $($Settings['DB_HOST']):$($Settings['DB_PORT']). Existing objects in this database may be replaced."
$Confirmation = Read-Host "Type RESTORE $TargetDatabase to continue"
if ($Confirmation -cne "RESTORE $TargetDatabase") { Write-Output 'Restore cancelled.'; exit 1 }
$env:PGPASSWORD = $Settings['DB_PASSWORD']
try {
    & pg_restore --host $Settings['DB_HOST'] --port $Settings['DB_PORT'] --username $Settings['DB_USER'] --dbname $TargetDatabase --clean --if-exists --no-owner --no-acl $ResolvedBackup
    if ($LASTEXITCODE -ne 0) { throw 'pg_restore failed. Review PostgreSQL output before retrying.' }
    Write-Output "Database '$TargetDatabase' restored. Restore the matching uploads folder from the backup beside the application UPLOAD_DIR, then restart the API."
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
