# Automated starter script for Assessment IDE
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Starting Assessment IDE Services...   " -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Stop any stale background python/uvicorn instances
Write-Host "[1/4] Cleaning up stale processes..." -ForegroundColor Yellow
Stop-Process -Name "python*", "uvicorn*" -Force -ErrorAction SilentlyContinue

# 2. Start Execution Service (Port 8000)
Write-Host "[2/4] Launching Execution Service (Port 8000)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Write-Host '--- EXECUTION SERVICE (Port 8000) ---' -ForegroundColor Green; cd d:\projects\IDE\execution-service; `$env:PYTHONPATH='D:\projects\IDE\execution-service\.venv\Lib\site-packages'; & 'C:\Users\USER\AppData\Local\Programs\Python\Python313\python.exe' -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

# 3. Start Backend API Server (Port 4000)
Write-Host "[3/4] Launching Backend API Server (Port 4000)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Write-Host '--- BACKEND API SERVER (Port 4000) ---' -ForegroundColor Cyan; cd d:\projects\IDE\server; npm run dev"

# 4. Start Frontend Vite Dev Server (Port 5173)
Write-Host "[4/4] Launching Frontend (Port 5173)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Write-Host '--- FRONTEND IDE & ADMIN (Port 5173) ---' -ForegroundColor Magenta; cd d:\projects\IDE; npm run dev"

Write-Host "`nAll 3 services have been launched in separate windows!" -ForegroundColor Green
Write-Host "Student IDE:  http://localhost:5173/student" -ForegroundColor Cyan
Write-Host "Admin Portal: http://localhost:5173/admin" -ForegroundColor Cyan
Write-Host "Company:      http://localhost:5173/company" -ForegroundColor Cyan
