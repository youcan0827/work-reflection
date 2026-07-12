@echo off
rem タスクスケジューラから呼ばれるラッパー。リポジトリ直下で実行し、ログを logs\ に残す
cd /d "%~dp0.."
if not exist logs mkdir logs
echo ---------------------------------------- >> logs\scheduler.log
echo [%date% %time%] morning-reflection start >> logs\scheduler.log
node scripts\morning-reflection.mjs --send >> logs\scheduler.log 2>&1
echo [%date% %time%] exit code %errorlevel% >> logs\scheduler.log
