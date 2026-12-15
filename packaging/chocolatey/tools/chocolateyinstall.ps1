$ErrorActionPreference = 'Stop'

# scripts/update-packaging.mjs rewrites these two lines for each release.
$url64 = 'https://github.com/kovirlabs/tenajlo/releases/download/v1.5.1/Tenajlo_1.5.1_x64-setup.exe'
$checksum64 = '997637e633348f8a1137fc61d527344c7fff5e50d9655c4e2eaf06491ffef3ed'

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
