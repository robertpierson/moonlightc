; Up to 0.8.2 the program file was MoonlightC.exe. The installer only closes a running Stjarna.exe by itself,
; so an update from those versions closes MoonlightC.exe here first, or its files couldn't be replaced.
!macro customInit
  nsExec::Exec `"$SYSDIR\taskkill.exe" /IM "MoonlightC.exe"`
  Pop $0
  ${if} $0 == 0
    Sleep 2000
    nsExec::Exec `"$SYSDIR\taskkill.exe" /F /IM "MoonlightC.exe"`
    Pop $0
    Sleep 500
  ${endIf}
!macroend

; After a real uninstall (not an update, not a silent run), open a short "why did you leave" page.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    IfSilent +2
      ExecShell "open" "https://moonlightc.vercel.app/goodbye"
  ${endIf}
!macroend
