@echo off
cd /d %~dp0
if not exist .venv (
  py -3 -m venv .venv
)
.venv\Scripts\python.exe -m pip install --disable-pip-version-check -r ..\requirements-build.txt
call npm install
call npm run dev
