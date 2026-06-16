$token = "8868440156:AAEohpOisHRj7pJ791XktAIN7fmasgHN7qI"
$logOut = Join-Path $PSScriptRoot "tunnel_out.log"
$logErr = Join-Path $PSScriptRoot "tunnel_err.log"

# Clear old log files
if (Test-Path $logOut) { Remove-Item $logOut }
if (Test-Path $logErr) { Remove-Item $logErr }

$global:currentUrl = ""

function Process-Line ($line) {
    if ($line -match "your url is:\s*(https?://[^\s]+)") {
        $newUrl = $Matches[1].Trim()
        if ($newUrl -ne $global:currentUrl) {
            $global:currentUrl = $newUrl
            $webhookUrl = "$newUrl/api/webhooks/telegram"
            Write-Host "New localtunnel URL detected: $newUrl" -ForegroundColor Green
            Write-Host "Updating Telegram webhook to: $webhookUrl" -ForegroundColor Yellow
            
            # Make HTTP call to Telegram
            try {
                $response = Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/setWebhook?url=$webhookUrl" -Method Get
                Write-Host "Telegram response: $($response | ConvertTo-Json -Compress)" -ForegroundColor Green
            } catch {
                Write-Error "Failed to update Telegram Webhook: $_"
            }
        }
    }
}

function Start-Tunnel {
    Write-Host "Starting Localtunnel..." -ForegroundColor Cyan
    
    # Start the job with arguments
    $binPath = Join-Path $PSScriptRoot "node_modules\localtunnel\bin\lt.js"
    $job = Start-Job -ScriptBlock {
        param($bin, $out, $err)
        node $bin --port 80 > $out 2> $err
    } -ArgumentList $binPath, $logOut, $logErr
    
    $lastLineCountOut = 0
    $lastLineCountErr = 0
    
    # Monitor the logs while the job is running
    while ($job.State -eq "Running") {
        Start-Sleep -Seconds 2
        
        # Read stdout
        if (Test-Path $logOut) {
            $lines = Get-Content $logOut -ErrorAction SilentlyContinue
            if ($lines) {
                if ($lines -is [string]) { $lines = @($lines) }
                for ($i = $lastLineCountOut; $i -lt $lines.Length; $i++) {
                    $line = $lines[$i]
                    Write-Host "OUT: $line"
                    Process-Line $line
                }
                $lastLineCountOut = $lines.Length
            }
        }
        
        # Read stderr
        if (Test-Path $logErr) {
            $lines = Get-Content $logErr -ErrorAction SilentlyContinue
            if ($lines) {
                if ($lines -is [string]) { $lines = @($lines) }
                for ($i = $lastLineCountErr; $i -lt $lines.Length; $i++) {
                    $line = $lines[$i]
                    Write-Host "ERR: $line"
                }
                $lastLineCountErr = $lines.Length
            }
        }
    }
    
    # Clean up job
    Remove-Job $job -Force
    Write-Host "Localtunnel job exited." -ForegroundColor Red
}

while ($true) {
    try {
        Start-Tunnel
    } catch {
        Write-Error "Error in tunnel loop: $_"
    }
    Write-Host "Re-starting tunnel in 5 seconds..." -ForegroundColor Cyan
    Start-Sleep -Seconds 5
}
