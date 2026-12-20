$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
    if (Test-Path -LiteralPath 'work/rust/cargo/bin/cargo.exe') {
        . ./scripts/use-workspace-rust.ps1
    }
    node scripts/desktop.mjs preview
    if ($LASTEXITCODE -ne 0) { throw 'Preview compilation failed.' }

    $version = (Get-Content -Raw -LiteralPath 'package.json' | ConvertFrom-Json).version
    $binary = Get-Item -LiteralPath 'work/preview-target/release/personal-os-desktop.exe'
    if ($binary.VersionInfo.ProductVersion -ne $version -or $binary.VersionInfo.ProductName -ne 'Metis Preview') {
        throw 'Unexpected preview version or product.'
    }

    $output = [IO.Directory]::CreateDirectory((Join-Path $PWD 'outputs'))
    $temp = Join-Path $output.FullName ("preview-" + [guid]::NewGuid().ToString('N') + '.zip')
    $destination = Join-Path $output.FullName "Metis-Preview-$version.zip"
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    Add-Type -AssemblyName System.IO.Compression
    # Never collect a directory. A release folder can contain unrelated tools or logs.
    $archive = [IO.Compression.ZipFile]::Open($temp, [IO.Compression.ZipArchiveMode]::Create)
    try {
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $binary.FullName, 'Metis.exe')
        $writer = [IO.StreamWriter]::new($archive.CreateEntry('BASLARKEN.txt').Open(), [Text.UTF8Encoding]::new($true))
        try {
            $guide = Get-Content -LiteralPath 'docs/preview.txt' -Raw -Encoding UTF8
            $writer.WriteLine($guide.Replace('{version}', $version))
            $writer.Write((Get-Content -LiteralPath 'docs/storage-notices.txt' -Raw -Encoding UTF8))
        } finally { $writer.Dispose() }
    } finally { $archive.Dispose() }

    $check = [IO.Compression.ZipFile]::OpenRead($temp)
    try {
        if ($check.Entries.Count -ne 2 -or !$check.GetEntry('BASLARKEN.txt')) { throw 'Invalid ZIP contents.' }
        $stream = $check.GetEntry('Metis.exe').Open()
        try { $packed = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
        finally { $stream.Dispose() }
        if ($packed -ne (Get-FileHash -LiteralPath $binary.FullName -Algorithm SHA256).Hash) { throw 'EXE hash mismatch.' }
    } finally { $check.Dispose() }
    [IO.File]::Move($temp, $destination, $true)
    Get-FileHash -LiteralPath $destination -Algorithm SHA256 | Format-List
} finally { Pop-Location }
