@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "PYTHONHOME="
set "PYTHONPATH="
set "VIRTUAL_ENV="
rem Never run the repair process from the directory it may need to rename.
set "probe=import sys, ssl, venv, encodings; from pathlib import Path; sys.exit(sys.version_info < (3,9) or Path(sys.prefix).resolve() == Path('.venv').resolve())"
py -3 -I -B -c "%probe%" >nul 2>&1
if not errorlevel 1 goto launcher
python -I -B -c "%probe%" >nul 2>&1
if not errorlevel 1 goto system
rem A private uv runtime can also be used if the original host is gone.
for /d %%D in (".bootstrap\python\cpython-3.12*") do (
    if exist "%%D\python.exe" (
        "%%D\python.exe" -I -B -c "%probe%" >nul 2>&1
        if not errorlevel 1 (
            set "runtime=%%D\python.exe"
            goto managed
        )
    )
)
echo Install Python 3.12 from https://www.python.org/downloads/ and enable Add Python to PATH.
set "code=1"
goto done
:launcher
py -3 -I bootstrap.py %*
goto finish
:system
python -I bootstrap.py %*
goto finish
:managed
"%runtime%" -I bootstrap.py %*
:finish
set "code=%errorlevel%"
:done
popd
if not "%code%"=="0" if "%~1"=="" pause
exit /b %code%
