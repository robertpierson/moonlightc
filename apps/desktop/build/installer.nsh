; Runs before anything else in the installer, including removing the version already installed.
!macro customInit
  ; Up to 0.8.2 the program file was MoonlightC.exe. The installer only closes a running Stjarna.exe by itself,
  ; so an update from those versions closes MoonlightC.exe here first, or its files couldn't be replaced.
  nsExec::Exec `"$SYSDIR\taskkill.exe" /IM "MoonlightC.exe"`
  Pop $0
  ${if} $0 == 0
    Sleep 2000
    nsExec::Exec `"$SYSDIR\taskkill.exe" /F /IM "MoonlightC.exe"`
    Pop $0
    Sleep 500
  ${endIf}
  ; The bundled web server (resources\app-server) has file paths close to Windows' old 260-letter limit. Removing the
  ; old version moves every file into a temp folder first, which makes those paths longer than the limit, so the old
  ; uninstaller fails with "Failed to uninstall old application files" and the update stops. Deleting that one folder
  ; here, with long-path support, lets the rest move as usual. The new version brings its own copy.
  ReadRegStr $R9 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${if} $R9 != ""
  ${andIf} ${FileExists} "$R9\resources\app-server\*.*"
    nsExec::Exec `"$SYSDIR\cmd.exe" /c rd /s /q "\\?\$R9\resources\app-server"`
    Pop $0
  ${endIf}
!macroend

; After a real uninstall (not an update, not a silent run), open a short "why did you leave" page.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    IfSilent +2
      ExecShell "open" "https://moonlightc.vercel.app/goodbye"
  ${endIf}
!macroend
