$ErrorActionPreference = 'Stop'

# scripts/update-packaging.mjs rewrites these two lines for each release.
$url64 = 'https://github.com/kovirlabs/tenajlo/releases/download/v1.5.2/Tenajlo_1.5.2_x64-setup.exe'
$checksum64 = '158596c9b2ce8b2cb029d011e42c77f972a1930e06a546e07c40ae90f3d630fa'

# Tauri's NSIS installer is per-user (%LocalAppData%\Tenajlo) and needs no admin rights.
# /S runs it silently.
$packageArgs = @{
  packageName    = $env:ChocolateyPackageName
  fileType       = 'exe'
  url64bit       = $url64
  checksum64     = $checksum64
  checksumType64 = 'sha256'
  silentArgs     = '/S'
  validExitCodes = @(0)
  softwareName   = 'Tenajlo*'
}

Install-ChocolateyPackage @packageArgs
