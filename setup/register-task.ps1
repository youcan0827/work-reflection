# 朝のリフレクションメールを平日9:00(JST)に自動実行するタスクを登録する
# 実行方法: PowerShell で  .\setup\register-task.ps1
# 前提: .env の設定と `node scripts/morning-reflection.mjs --login` が完了していること

$taskName = 'work-reflection-morning-email'
$repoRoot = Split-Path -Parent $PSScriptRoot
$wrapper = Join-Path $repoRoot 'setup\run-morning-reflection.cmd'

if (-not (Test-Path $wrapper)) {
    Write-Error "ラッパーが見つかりません: $wrapper"
    exit 1
}

$action = New-ScheduledTaskAction -Execute $wrapper -WorkingDirectory $repoRoot

# 平日 9:00（PC のタイムゾーンが日本時間である前提。時刻を変えたい場合は -At を変更）
$trigger = New-ScheduledTaskTrigger -Weekly `
    -DaysOfWeek Monday, Tuesday, Wednesday, Thursday, Friday -At 09:00

# StartWhenAvailable: 9:00 に PC がオフ/スリープだった場合、起動後すみやかに実行する
# AllowStartIfOnBatteries: バッテリー駆動のノートPCでも実行する（Windows既定では開始されない）
$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -DontStopOnIdleEnd `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Description 'work-reflection: 平日9時の朝リフレクションメール送信' `
    -Force | Out-Null

Write-Host "タスク '$taskName' を登録しました（平日 9:00、PCオフ時は起動後に実行）。"
Write-Host "確認: Get-ScheduledTask -TaskName $taskName"
Write-Host "手動テスト: Start-ScheduledTask -TaskName $taskName"
