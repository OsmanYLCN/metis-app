param([switch]$Disable)
$ErrorActionPreference = 'Stop'
$settings = @{}
$secret = $null
$secretPointer = [IntPtr]::Zero
$process = $null
$inputBytes = $null
try {
    if ($Disable) { $settings['Assistant:Provider'] = 'Disabled' }
    else {
        $model = (Read-Host 'OpenAI model ID from your API account').Trim()
        if ($model -cnotmatch '^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$') { throw 'Model ID is not valid.' }
        $secret = Read-Host 'OpenAI API key (hidden; never send in chat)' -AsSecureString
        $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
        $secretText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
        if ($secretText.Length -lt 20 -or $secretText.Length -gt 512 -or $secretText -match '\s') { throw 'Key format is not valid. Nothing saved.' }
        $settings = @{
            'Assistant:Provider' = 'OpenAI'
            'Assistant:ApiKey' = $secretText
            'Assistant:Model' = $model
            'Assistant:DailyRequests' = '20'
            'Assistant:DailyTokenAllowance' = '100000'
            'Assistant:MaxOutputTokens' = '1200'
            'Assistant:LedgerDirectory' = (Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Metis\api-assistant-usage')
        }
    }
    $start = New-Object System.Diagnostics.ProcessStartInfo
    $start.FileName = 'dotnet'
    $start.Arguments = 'user-secrets set --id metis-local-api'
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $start
    if (-not $process.Start()) { throw 'Could not start local configuration.' }
    $outTask = $process.StandardOutput.ReadToEndAsync()
    $errTask = $process.StandardError.ReadToEndAsync()
    # Compatible with Windows PowerShell 5.1; keys never enter command-line arguments.
    $inputBytes = [System.Text.Encoding]::UTF8.GetBytes(($settings | ConvertTo-Json -Compress) + "`n")
    $process.StandardInput.BaseStream.Write($inputBytes, 0, $inputBytes.Length)
    $process.StandardInput.BaseStream.Flush()
    $process.StandardInput.Close()
    if (-not $process.WaitForExit(15000)) { $process.Kill(); throw 'Local configuration timed out.' }
    if ($process.ExitCode -ne 0) { throw 'Configuration failed. Check the .NET SDK installation.' }
    Write-Host 'Saved outside Git. Restart the local API. Paid calls require explicit Send in Metis. Demo remains free.'
} finally {
    if ($inputBytes) { [Array]::Clear($inputBytes, 0, $inputBytes.Length) }
    $settings.Clear()
    $secretText = $null
    if ($secretPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer) }
    if ($secret) { $secret.Dispose() }
    if ($process) { $process.Dispose() }
}
