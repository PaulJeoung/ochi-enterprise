# 오치상사 API 월간 백업 — DB 덤프 + 업로드 폴더 압축
#   수동 실행:  server 폴더에서  npm run backup
#   예약 실행:  작업 스케줄러에서 매월 1일 03:00 (docs/server-setup.md 참고)
# 설정은 server\.env 의 DATABASE_URL, UPLOAD_DIR, BACKUP_DIR, BACKUP_KEEP, PG_BIN 을 사용합니다.

$ErrorActionPreference = 'Stop'
$ServerRoot = Split-Path -Parent $PSScriptRoot

# --- .env 읽기 (KEY=VALUE, # 주석 무시) ---
$envVars = @{}
$envFile = Join-Path $ServerRoot '.env'
if (Test-Path $envFile) {
  foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
      $envVars[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
  }
}
function Get-Setting([string]$name, [string]$default) {
  if ($envVars.ContainsKey($name) -and $envVars[$name] -ne '') { return $envVars[$name] }
  return $default
}

$BackupDir = Get-Setting 'BACKUP_DIR' 'C:\FREE\bak'
$Keep = [int](Get-Setting 'BACKUP_KEEP' '12')
$DatabaseUrl = Get-Setting 'DATABASE_URL' ''
$UploadDir = Get-Setting 'UPLOAD_DIR' './storage/uploads'
if (-not [System.IO.Path]::IsPathRooted($UploadDir)) { $UploadDir = Join-Path $ServerRoot $UploadDir }

$DbDir = Join-Path $BackupDir 'db'
$UploadBakDir = Join-Path $BackupDir 'uploads'
$LogFile = Join-Path $BackupDir 'backup.log'
foreach ($dir in @($BackupDir, $DbDir, $UploadBakDir)) {
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
}

function Write-Log([string]$message) {
  $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message
  Write-Output $line
  Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
}

# --- pg_dump 찾기 ---
$PgBin = Get-Setting 'PG_BIN' ''
if ($PgBin -ne '') {
  $PgDump = Join-Path $PgBin 'pg_dump.exe'
} else {
  $PgDump = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\pg_dump.exe' -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
}

try {
  if (-not $DatabaseUrl) { throw 'server\.env 에 DATABASE_URL 이 없습니다.' }
  if (-not $PgDump -or -not (Test-Path $PgDump)) { throw 'pg_dump.exe 를 찾지 못했습니다. server\.env 의 PG_BIN 을 설정하세요.' }

  $stamp = Get-Date -Format 'yyyyMMdd_HHmm'

  # 1) DB 덤프 (custom 형식, pg_restore 로 복원)
  $dumpFile = Join-Path $DbDir "ochi_$stamp.dump"
  & $PgDump --format=custom --no-owner --file="$dumpFile" --dbname="$DatabaseUrl"
  if ($LASTEXITCODE -ne 0) { throw "pg_dump 실패 (exit $LASTEXITCODE)" }
  Write-Log ("DB 덤프 완료: {0} ({1:N0} KB)" -f $dumpFile, ((Get-Item $dumpFile).Length / 1KB))

  # 2) 업로드 폴더 압축
  if (Test-Path $UploadDir) {
    $zipFile = Join-Path $UploadBakDir "uploads_$stamp.zip"
    if (Get-ChildItem -LiteralPath $UploadDir -Recurse -File | Select-Object -First 1) {
      Compress-Archive -Path (Join-Path $UploadDir '*') -DestinationPath $zipFile -CompressionLevel Optimal
      Write-Log ("업로드 압축 완료: {0} ({1:N0} KB)" -f $zipFile, ((Get-Item $zipFile).Length / 1KB))
    } else {
      Write-Log '업로드 폴더가 비어 있어 압축을 건너뜁니다.'
    }
  } else {
    Write-Log "업로드 폴더 없음, 건너뜀: $UploadDir"
  }

  # 3) 오래된 백업 정리 (최근 $Keep 개만 보관)
  foreach ($pair in @(@($DbDir, 'ochi_*.dump'), @($UploadBakDir, 'uploads_*.zip'))) {
    Get-ChildItem -Path $pair[0] -Filter $pair[1] | Sort-Object Name -Descending | Select-Object -Skip $Keep |
      ForEach-Object {
        Remove-Item -LiteralPath $_.FullName -Force
        Write-Log "오래된 백업 삭제: $($_.Name)"
      }
  }
  Write-Log "백업 완료 (보관 개수: $Keep)"
} catch {
  Write-Log "백업 실패: $($_.Exception.Message)"
  exit 1
}
