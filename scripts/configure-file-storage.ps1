param([switch]$LocalDemo, [switch]$Disable)
$ErrorActionPreference = 'Stop'
if ($LocalDemo -and $Disable) { throw 'Choose LocalDemo or Disable, not both.' }
# Local development only. User Secrets is outside Git but is not encrypted.
$settings = @{}
$access = $null
$secret = $null
$accessPointer = [IntPtr]::Zero
$secretPointer = [IntPtr]::Zero
$process = $null
$inputBytes = $null
try {
    if ($LocalDemo -or $Disable) {
        $settings['FileStorage:Provider'] = $(if ($LocalDemo) { 'LocalDemo' } else { 'Disabled' })
    } else {
        $account = (Read-Host 'R2 Account ID (32 characters)').Trim()
        $bucket = (Read-Host 'Private R2 bucket name').Trim()
        if ($account -cnotmatch '^[0-9a-f]{32}$') { throw 'Account ID must contain 32 lowercase hexadecimal characters.' }
        if ($bucket -cnotmatch '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$') { throw 'Bucket name must use 3-63 lowercase letters, digits or hyphens.' }
        $access = Read-Host 'R2 Access Key ID (hidden; never send in chat)' -AsSecureString
        $secret = Read-Host 'R2 Secret Access Key (hidden; never send in chat)' -AsSecureString
        $accessPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($access)
        $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
        $accessText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($accessPointer)
        $secretText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
        if ($accessText -cnotmatch '^[A-Za-z0-9]{16,128}$' -or $secretText.Length -lt 32 -or $secretText.Length -gt 256) { throw 'The R2 key format is not valid. No settings were saved.' }
        $settings = @{
            'FileStorage:Provider' = 'R2'
            'FileStorage:AccountId' = $account
            'FileStorage:Bucket' = $bucket
            'FileStorage:AccessKeyId' = $accessText
            'FileStorage:SecretAccessKey' = $secretText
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
    Write-Host 'Saved outside the repository. Restart the local API. No cloud resource was created.'
} finally {
    if ($inputBytes) { [Array]::Clear($inputBytes, 0, $inputBytes.Length) }
    $settings.Clear()
    $accessText = $null
    $secretText = $null
    if ($accessPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($accessPointer) }
    if ($secretPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer) }
    if ($access) { $access.Dispose() }
    if ($secret) { $secret.Dispose() }
    if ($process) { $process.Dispose() }
}
