@echo off
title BESStimate - MySQL + Dev Server
color 0A

echo ============================================
echo   Lith-On BESStimate - Local Startup
echo ============================================
echo.

:: Start MySQL Server in background
echo [1/3] Starting MySQL Server...
start "" /B "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe" --datadir="C:\Users\91721\mysql_data" --port=3306 --console

:: Wait for MySQL to be ready
echo [2/3] Waiting for MySQL to accept connections...
:wait_mysql
timeout /t 2 /nobreak >nul
"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p"Lithon@123" -e "SELECT 1" >nul 2>&1
if errorlevel 1 goto wait_mysql
echo       MySQL is ready!
echo.

:: Start Next.js dev server
echo [3/3] Starting BESStimate app...
echo.
echo ============================================
echo   MySQL:  localhost:3306
echo   App:    http://localhost:3000
echo ============================================
echo.
echo   Admin login:    admin / Admin@lithon123
echo   Engineer login: ravi  / Ravi@123
echo.
echo   Press Ctrl+C to stop the app server.
echo   Close this window to stop everything.
echo ============================================
echo.

cd /d "D:\Projects\npo-jibb\besstimate"
npm run dev
