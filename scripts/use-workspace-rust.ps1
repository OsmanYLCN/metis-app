# Dot-source this file: . ./scripts/use-workspace-rust.ps1
$personalOsWorkspace = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\work\rust'))
if (-not (Test-Path (Join-Path $personalOsWorkspace 'cargo\bin\cargo.exe'))) {
    throw 'Bu sohbetin yerel Rust araçları bulunamadı. Standart Rust MSVC kurulumu kullanın.'
}
$env:CARGO_HOME = Join-Path $personalOsWorkspace 'cargo'
$env:RUSTUP_HOME = Join-Path $personalOsWorkspace 'rustup'
$env:PATH = "$env:CARGO_HOME\bin;$env:PATH"
Write-Host 'Yerel Rust araçları bu terminal oturumu için etkin.'

$metisPerl = Join-Path $personalOsWorkspace '..\perl-h3\perl\bin'
if (Test-Path (Join-Path $metisPerl 'perl.exe')) { $env:PATH = "$metisPerl;$env:PATH" }

# Reuse the locally built, static OpenSSL libraries when available on this machine.
$metisSsl = Join-Path $personalOsWorkspace '..\openssl-h3'
if (!$env:OPENSSL_DIR -and (Test-Path (Join-Path $metisSsl 'lib\libcrypto.lib')) -and (Test-Path (Join-Path $metisSsl 'include\openssl\opensslv.h'))) {
    $env:OPENSSL_DIR = (Resolve-Path -LiteralPath $metisSsl).Path
    $env:OPENSSL_NO_VENDOR = '1'
    $env:OPENSSL_STATIC = '1'
}
