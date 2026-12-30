; A taskbar pin keeps the name it was made with, so pins from before the new name still said MoonlightC.
!macro customInstall
  IfFileExists "$QUICKLAUNCH\User Pinned\TaskBar\MoonlightC.lnk" 0 +2
    Rename "$QUICKLAUNCH\User Pinned\TaskBar\MoonlightC.lnk" "$QUICKLAUNCH\User Pinned\TaskBar\Stjarna.lnk"
!macroend

; After a real uninstall (not an update, not a silent run), open a short "why did you leave" page.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    IfSilent +2
      ExecShell "open" "https://moonlightc.vercel.app/goodbye"
  ${endIf}
!macroend
