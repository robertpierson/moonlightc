# Installs one Stjarna version, sets it up the way someone uses it, then updates it to another the way the app's
# own updater does (the installer run with /S --force-run while the app is open), and checks what survived.
param(
  [Parameter(Mandatory)] [string] $From,    # installer of the version to start from
  [Parameter(Mandatory)] [string] $To,      # installer of the version to update to
  [Parameter(Mandatory)] [string] $Version, # the version $To installs
  [Parameter(Mandatory)] [string] $Exe      # the program file $To should leave: Stjarna.exe or MoonlightC.exe
)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'Programs\moonlightc'
$data = Join-Path $env:APPDATA 'MoonlightC'
$pins = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$sh = New-Object -ComObject WScript.Shell

function Show-State($label) {
  Write-Host "--- $label"
  Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'MoonlightC|Stjarna|Un_A|Au_|setup' } | ForEach-Object { Write-Host "  $($_.ProcessId) $($_.Name) $($_.CommandLine)" }
  if (Test-Path $dir) { Get-ChildItem $dir -Filter *.exe | ForEach-Object { Write-Host "  file $($_.Name)" } }
}
function Wait-Installer($file, $arguments) {
  $p = Start-Process $file -ArgumentList $arguments -PassThru
  foreach ($i in 1..40) {
    if ($p.WaitForExit(15000)) { Write-Host "$file exit code $($p.ExitCode)"; return }
    Show-State "waiting for $file ($($i * 15) s)"
  }
  throw "$file did not finish in 10 minutes"
}

Wait-Installer $From '/S'
$old = Get-ChildItem $dir -Filter *.exe | Where-Object { $_.Name -notmatch '^Uninstall' } | Select-Object -First 1
if (-not $old) { Show-State 'after the first install'; throw 'the first version did not install' }
$oldExe = $old.FullName
Write-Host "installed $oldExe"

New-Item -ItemType Directory -Force $data, $pins | Out-Null
Set-Content "$data\keep.txt" 'my chats'
$l = $sh.CreateShortcut("$pins\Stjarna.lnk"); $l.TargetPath = $oldExe; $l.Save()
New-ItemProperty $run -Name 'app.moonlightc.desktop' -Value "`"$oldExe`" --hidden" -Force | Out-Null
$a = New-ScheduledTaskAction -Execute $oldExe -Argument '--hidden'
$t = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$p = New-ScheduledTaskPrincipal -UserId $env:USERNAME -RunLevel Highest -LogonType Interactive
Register-ScheduledTask -TaskName MoonlightC -Action $a -Trigger $t -Principal $p -Force | Out-Null

Start-Process $oldExe -ArgumentList '--hidden'
Start-Sleep 25
Show-State 'the first version running'
if (-not (Get-Process ([IO.Path]::GetFileNameWithoutExtension($oldExe)) -ErrorAction SilentlyContinue)) { throw 'the first version did not start' }

Wait-Installer $To '/S', '--force-run'
Show-State 'after the update'

$new = Join-Path $dir $Exe
$fail = @()
if (-not (Test-Path $new)) { $fail += "$Exe is missing" }
if ($Exe -ne (Split-Path $oldExe -Leaf) -and (Test-Path $oldExe)) { $fail += "$(Split-Path $oldExe -Leaf) is still installed" }
if ((Get-Content "$data\keep.txt" -ErrorAction SilentlyContinue) -ne 'my chats') { $fail += 'saved data is gone' }
$installs = @(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Stjarna*' -or $_.DisplayName -like 'MoonlightC*' })
if ($installs.Count -ne 1 -or $installs[0].DisplayVersion -ne $Version) { $fail += "expected one install at $Version, found: $($installs | ForEach-Object { "$($_.DisplayName) $($_.DisplayVersion)" })" }
$start = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Stjarna.lnk'
if (-not (Test-Path $start) -or $sh.CreateShortcut($start).TargetPath -ne $new) { $fail += "the Start menu shortcut does not open $Exe" }

# The new app, started by the installer, moves the pin, open at sign-in and the admin task.
$pin = "$pins\Stjarna.lnk"
foreach ($i in 1..60) {
  Start-Sleep 5
  $pinOk = (Test-Path $pin) -and $sh.CreateShortcut($pin).TargetPath -eq $new
  $runOk = (Get-ItemProperty $run).'app.moonlightc.desktop' -eq "`"$new`" --hidden"
  $taskOk = (Get-ScheduledTask -TaskName MoonlightC).Actions[0].Execute -eq $new
  if ($pinOk -and $runOk -and $taskOk) { break }
}
if (-not ($pinOk -and $runOk -and $taskOk)) { $fail += "after 5 minutes: pin $pinOk, open at sign-in $runOk, admin task $taskOk" }
if (-not (Get-Process ([IO.Path]::GetFileNameWithoutExtension($Exe)) -ErrorAction SilentlyContinue)) { $fail += "$Exe is not running after the update" }
Get-Content "$data\app-health.log" -Tail 30 -ErrorAction SilentlyContinue | Write-Host
Show-State 'at the end'
Get-Process MoonlightC, Stjarna -ErrorAction SilentlyContinue | Stop-Process -Force
if ($fail.Count) { $fail | ForEach-Object { Write-Host "FAILED: $_" }; exit 1 }
Write-Host "Update to $Version kept data, shortcuts, pin, open at sign-in and the admin task."
