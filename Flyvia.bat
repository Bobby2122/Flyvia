@echo off
setlocal
pushd "%~dp0" || exit /b 1
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" bootstrap.py %*
    goto finish
)
py -3 -c "import sys; sys.exit(sys.version_info < (3,9))" >nul 2>&1
if not errorlevel 1 (
    py -3 bootstrap.py %*
    goto finish
)
python -c "import sys; sys.exit(sys.version_info < (3,9))" >nul 2>&1
if not errorlevel 1 (
    python bootstrap.py %*
    goto finish
)
echo Install Python 3.12 from https://www.python.org/downloads/ and enable Add Python to PATH.
pause
exit /b 1
:finish
set "code=%errorlevel%"
popd
if not "%code%"=="0" pause
exit /b %code%
