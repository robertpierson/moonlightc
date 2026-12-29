; After a real uninstall (not an update, not a silent run), open a short "why did you leave" page.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    IfSilent +2
      ExecShell "open" "https://moonlightc.netlify.app/goodbye"
  ${endIf}
!macroend
