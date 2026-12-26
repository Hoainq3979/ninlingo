@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Dang khoi dong BaoLingo Studio (http://127.0.0.1:8765/)...
python run_app.py --open
pause
