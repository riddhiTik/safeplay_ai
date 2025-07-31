# Copy SafePlayAI installer to Downloads folder
Write-Host "Copying SafePlayAI installer to Downloads..." -ForegroundColor Green

$source = "dist\SafePlayAI_OCR.exe"
$destination = "$env:USERPROFILE\Downloads\SafePlayAI_OCR.exe"

if (Test-Path $source) {
    Write-Host "Source file found: $source" -ForegroundColor Green
    Copy-Item $source $destination -Force
    Write-Host "Installer copied to: $destination" -ForegroundColor Green
    Write-Host "File size: $((Get-Item $destination).Length / 1MB) MB" -ForegroundColor Yellow
} else {
    Write-Host "Source file not found: $source" -ForegroundColor Red
}

Write-Host "Done!" -ForegroundColor Green 