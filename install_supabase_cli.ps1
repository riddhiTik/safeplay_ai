# Install Supabase CLI on Windows using Scoop
# This is the official recommended method for Windows

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Installing Supabase CLI via Scoop" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Check if Scoop is installed
Write-Host "Step 1: Checking for Scoop..." -ForegroundColor Yellow
$scoopInstalled = $false
$null = scoop --version 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Success: Scoop is already installed" -ForegroundColor Green
    $scoopInstalled = $true
} else {
    $scoopInstalled = $false
}

# Step 2: Install Scoop if needed
if (-not $scoopInstalled) {
    Write-Host ""
    Write-Host "Step 2: Installing Scoop..." -ForegroundColor Yellow
    Write-Host "  This requires PowerShell execution policy to be set" -ForegroundColor White
    Write-Host ""
    
    # Check execution policy
    $executionPolicy = Get-ExecutionPolicy -Scope CurrentUser
    if ($executionPolicy -eq "Restricted") {
        Write-Host "  Setting execution policy..." -ForegroundColor Yellow
        Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser -Force
        Write-Host "  Success: Execution policy set" -ForegroundColor Green
    }
    
    Write-Host "  Installing Scoop..." -ForegroundColor Yellow
    Invoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  Success: Scoop installed" -ForegroundColor Green
        $scoopInstalled = $true
    } else {
        Write-Host "  Error: Failed to install Scoop" -ForegroundColor Red
        Write-Host "  Try running PowerShell as Administrator" -ForegroundColor Yellow
        exit 1
    }
}

# Step 3: Add Supabase bucket
Write-Host ""
Write-Host "Step 3: Adding Supabase bucket to Scoop..." -ForegroundColor Yellow
$null = scoop bucket add supabase https://github.com/supabase/scoop-bucket.git 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Success: Supabase bucket added" -ForegroundColor Green
} else {
    Write-Host "  Info: Bucket may already exist (this is okay)" -ForegroundColor Yellow
}

# Step 4: Install Supabase CLI
Write-Host ""
Write-Host "Step 4: Installing Supabase CLI..." -ForegroundColor Yellow
scoop install supabase
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Success: Supabase CLI installed" -ForegroundColor Green
} else {
    Write-Host "  Error: Installation failed" -ForegroundColor Red
    exit 1
}

# Step 5: Verify installation
Write-Host ""
Write-Host "Step 5: Verifying installation..." -ForegroundColor Yellow
$version = supabase --version 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Success: Supabase CLI version: $version" -ForegroundColor Green
} else {
    Write-Host "  Warning: Verification failed - you may need to restart terminal" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Installation Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "  1. Run: .\auto_setup.ps1" -ForegroundColor White
Write-Host "  2. Or follow: COMPLETE_SETUP_GUIDE.md" -ForegroundColor White
Write-Host ""
