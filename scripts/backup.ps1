param([string]$Destination = 'backups')
$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$EnvFile = Join-Path $ProjectRoot '.env'
if (-not (Test-Path -LiteralPath $EnvFile)) { throw 'Create .env from .env.example first.' }
$Settings = @{}
foreach ($Line in Get-Content -LiteralPath $EnvFile) {
    if ($Line -match '^\s*(DB_HOST|DB_PORT|DB_NAME|DB_USER|DB_PASSWORD|UPLOAD_DIR)\s*=\s*(.*)\s*$') {
        $Settings[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
}
foreach ($Key in @('DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD')) {
    if (-not $Settings[$Key]) { throw "Missing $Key in .env. This script uses the DB_* settings." }
}
$BackupRoot = Join-Path $ProjectRoot $Destination
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackupFolder = Join-Path $BackupRoot "logicore-$Stamp"
New-Item -ItemType Directory -Path $BackupFolder | Out-Null
$env:PGPASSWORD = $Settings['DB_PASSWORD']
try {
    & pg_dump --host $Settings['DB_HOST'] --port $Settings['DB_PORT'] --username $Settings['DB_USER'] --dbname $Settings['DB_NAME'] --format custom --no-owner --no-acl --file (Join-Path $BackupFolder 'database.dump')
    if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed.' }
    $UploadPath = $Settings['UPLOAD_DIR']
    if (-not $UploadPath) { $UploadPath = 'var/uploads' }
    if (-not [IO.Path]::IsPathRooted($UploadPath)) { $UploadPath = Join-Path $ProjectRoot $UploadPath }
    if (Test-Path -LiteralPath $UploadPath) { Copy-Item -LiteralPath $UploadPath -Destination (Join-Path $BackupFolder 'uploads') -Recurse }
    Set-Content -LiteralPath (Join-Path $BackupFolder 'created.txt') -Value "Created UTC: $([DateTime]::UtcNow.ToString('o'))`nDatabase: $($Settings['DB_NAME'])`nUploads included if the upload directory existed." -Encoding utf8
    Write-Output "Backup created at $BackupFolder"
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
