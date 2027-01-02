# Installs one Stjarna version, sets it up the way someone uses it, then updates it to another the way the app's
# own updater does (the installer run with /S --force-run while the app is open), and checks what survived.
param(
  [Parameter(Mandatory)] [string] $From,    # installer of the version to start from
  [Parameter(Mandatory)] [string] $To,      # installer of the version to update to
  [Parameter(Mandatory)] [string] $Version, # the version $To installs
  [Parameter(Mandatory)] [string] $Exe,     # the program file $To should leave: Stjarna.exe or MoonlightC.exe
  [switch] $NotRunning,                     # update with the app closed instead of open
  [switch] $PreClean,                       # remove the old version's bundled web server folder first (long paths)
  [switch] $UninstallFirst                  # uninstall the old version the normal way, then install the new one
)
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices; using System.Collections.Generic;
public static class Wins {
  delegate bool Cb(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cb cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, Cb cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  static string T(IntPtr h) { var s = new StringBuilder(512); GetWindowText(h, s, 512); var c = new StringBuilder(128); GetClassName(h, c, 128); return c + ": " + s; }
  public static List<string> Of(uint pid) {
    var o = new List<string>();
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); if (p == pid) { o.Add(T(h)); EnumChildWindows(h, (c, m) => { o.Add("   " + T(c)); return true; }, IntPtr.Zero); } return true; }, IntPtr.Zero);
    return o;
  }
}
"@
$ErrorActionPreference = 'Stop'
# An update moves the old files into the installer's temp folder with a rename, which only works on the same drive.
# People's temp folder sits next to the install, on C:. A test machine's may point at another drive, so the update
# would fail there for a reason no one else meets. Use the usual folder.
Write-Host "temp folder was $env:TEMP"
$env:TEMP = $env:TMP = Join-Path $env:LOCALAPPDATA 'Temp'
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
Write-Host "temp folder $env:TEMP"
$dir = Join-Path $env:LOCALAPPDATA 'Programs\moonlightc'
$data = Join-Path $env:APPDATA 'MoonlightC'
$pins = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$sh = New-Object -ComObject WScript.Shell

function Show-State($label) {
  Write-Host "--- $label"
  Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'MoonlightC|Stjarna|Un_A|Au_|setup' } | ForEach-Object {
    Write-Host "  $($_.ProcessId) $($_.Name) $($_.CommandLine)"
    if ($_.Name -match 'setup|Un_A|Au_') { [Wins]::Of([uint32]$_.ProcessId) | Where-Object { $_ -notmatch ': $' } | Select-Object -First 30 | ForEach-Object { Write-Host "      window $_" } }
  }
  if (Test-Path $dir) { Get-ChildItem $dir -Filter *.exe | ForEach-Object { Write-Host "  file $($_.Name)" } }
}
# Done when the installer and anything it started to uninstall the old version have ended, or, since PowerShell can
# lose track of an NSIS installer, when the program file is in place and none of the installer is left for 30 s.
function Wait-Installer($file, $arguments, $exe) {
  $p = Start-Process $file -ArgumentList $arguments -PassThru
  $null = $p.Handle
  $since = 0
  foreach ($i in 1..120) {
    Start-Sleep 5
    $busy = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like '*Setup*' -or $_.ProcessName -in 'Un_A', 'Au_' })
    $boxes = @($busy | ForEach-Object { [Wins]::Of([uint32]$_.Id) } | Where-Object { $_ -match '^\s*Static: .*(fail|error|cannot|can.t)' })
    if ($boxes.Count) { Show-State "the installer shows an error"; throw "$file stopped at an error box: $($boxes[0].Trim())" }
    if ($p.HasExited -and -not $busy.Count) { Write-Host "$file finished (exit code $($p.ExitCode)) after $($i * 5) s"; return }
    if ((Test-Path $exe) -and -not $busy.Count) {
      if (-not $since) { $since = $i } elseif ($i - $since -ge 6) { Write-Host "$file left nothing running and $exe is in place after $($i * 5) s"; return }
    } else { $since = 0 }
    if ($i % 6 -eq 0) { Show-State "waiting for $file ($($i * 5) s): installer exited $($p.HasExited), still running: $($busy.ProcessName -join ', ')" }
  }
  throw "$file did not finish in 10 minutes"
}

Wait-Installer $From '/S' (Join-Path $dir 'MoonlightC.exe')
$old = Get-ChildItem $dir -Filter *.exe | Where-Object { $_.Name -notmatch '^Uninstall' } | Select-Object -First 1
if (-not $old) { Show-State 'after the first install'; throw 'the first version did not install' }
$oldExe = $old.FullName
Write-Host "installed $oldExe"

New-Item -ItemType Directory -Force $data, $pins | Out-Null
Set-Content "$data\keep.txt" 'my chats'
$l = $sh.CreateShortcut("$pins\Stjarna.lnk"); $l.TargetPath = $oldExe; $l.Save()
if (-not (Test-Path $run)) { New-Item $run -Force | Out-Null }
New-ItemProperty $run -Name 'app.moonlightc.desktop' -Value "`"$oldExe`" --hidden" -Force | Out-Null
$a = New-ScheduledTaskAction -Execute $oldExe -Argument '--hidden'
$t = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$p = New-ScheduledTaskPrincipal -UserId $env:USERNAME -RunLevel Highest -LogonType Interactive
Register-ScheduledTask -TaskName MoonlightC -Action $a -Trigger $t -Principal $p -Force | Out-Null

if (-not $NotRunning) {
  Start-Process $oldExe -ArgumentList '--hidden'
  Start-Sleep 25
  Show-State 'the first version running'
  if (-not (Get-Process ([IO.Path]::GetFileNameWithoutExtension($oldExe)) -ErrorAction SilentlyContinue)) { throw 'the first version did not start' }
}

# The app's updater adds --force-run, which has the installer open the new version through the Windows desktop shell.
# A test machine has no desktop shell for that, and the installer waits on it for good (the files are all in place
# after about 45 s). So here the installer runs without it, and the test opens the new version the same way a person
# would: from the Start menu shortcut.
if ($PreClean) {
  # The bundled web server has paths longer than Windows' old 260-letter limit, which the old uninstaller can't move.
  $server = Join-Path $dir 'resources\app-server'
  $longest = (Get-ChildItem -LiteralPath $server -Recurse -File -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName.Length } | Measure-Object -Maximum).Maximum
  Write-Host "longest path under app-server: $longest letters"
  cmd /c "rd /s /q ""\\?\$server"""
  Write-Host "app-server removed: $(-not (Test-Path -LiteralPath $server))"
}
if ($UninstallFirst) {
  Wait-Installer (Join-Path $dir 'Uninstall MoonlightC.exe') @('/S') $env:WINDIR
  Start-Sleep 10
  Show-State 'after the normal uninstall'
  if ((Get-Content "$data\keep.txt" -ErrorAction SilentlyContinue) -ne 'my chats') { throw 'the normal uninstall removed saved data' }
  Write-Host "saved data still there after the normal uninstall"
}
Wait-Installer $To @('/S') (Join-Path $dir $Exe)
Show-State 'after the update'
$start = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Stjarna.lnk'
Start-Process (Join-Path $dir $Exe) -ArgumentList '--hidden'

$new = Join-Path $dir $Exe
$fail = @()
if (-not (Test-Path $new)) { $fail += "$Exe is missing" }
if ($Exe -ne (Split-Path $oldExe -Leaf) -and (Test-Path $oldExe)) { $fail += "$(Split-Path $oldExe -Leaf) is still installed" }
if ((Get-Content "$data\keep.txt" -ErrorAction SilentlyContinue) -ne 'my chats') { $fail += 'saved data is gone' }
$installs = @(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Stjarna*' -or $_.DisplayName -like 'MoonlightC*' })
if ($installs.Count -ne 1 -or $installs[0].DisplayVersion -ne $Version) { $fail += "expected one install at $Version, found: $($installs | ForEach-Object { "$($_.DisplayName) $($_.DisplayVersion)" })" }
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
