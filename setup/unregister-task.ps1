# 朝のリフレクションメールの自動実行を停止（タスク削除）する
# 実行方法: PowerShell で  .\setup\unregister-task.ps1
# 一時停止だけなら: Disable-ScheduledTask -TaskName work-reflection-morning-email

$taskName = 'work-reflection-morning-email'
try {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction Stop
    Write-Host "タスク '$taskName' を削除しました。自動送信は停止します。"
} catch {
    Write-Host "タスク '$taskName' は登録されていません。"
}
