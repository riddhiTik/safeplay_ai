# Start SafePlayAI Servers
Write-Host "Starting SafePlayAI servers..." -ForegroundColor Green

# Start backend server
Write-Host "Starting backend server on port 5000..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-Command", "cd 'C:\Users\riddh\OneDrive\Desktop\SafePlayAI'; python backend_server.py" -WindowStyle Normal

# Wait a moment
Start-Sleep 3

# Start frontend server
Write-Host "Starting frontend server on port 5173..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-Command", "cd 'C:\Users\riddh\OneDrive\Desktop\SafePlayAI\parent-app'; npm run dev" -WindowStyle Normal

Write-Host "Servers started! Check the PowerShell windows that opened." -ForegroundColor Green
Write-Host "Backend: http://localhost:5000" -ForegroundColor Cyan
Write-Host "Frontend: http://localhost:5173" -ForegroundColor Cyan
Write-Host "Press any key to exit..." -ForegroundColor Gray
Read-Host 