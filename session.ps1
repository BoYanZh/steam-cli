param([string]$Mode)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'steam-dm'
$file = Join-Path $dir 'session.dpapi'
switch ($Mode) {
    save {
        $secret = ConvertTo-SecureString ([Console]::ReadLine()) -AsPlainText -Force
        [void][IO.Directory]::CreateDirectory($dir)
        [IO.File]::WriteAllText($file, (ConvertFrom-SecureString $secret))
    }
    load {
        if (!(Test-Path -LiteralPath $file)) { throw 'Run steam-cli login first' }
        ConvertFrom-SecureString (ConvertTo-SecureString ([IO.File]::ReadAllText($file))) -AsPlainText
    }
    logout {
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
    }
}
