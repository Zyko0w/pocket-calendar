; Pocket Calendar s'appelait Agend-A. Windows range les logiciels par nom : sans ce retrait,
; l'ancien resterait à côté du nouveau et ses alarmes sonneraient en double.
!define ANCIEN "Agend-A"
!define DEMARRAGE "Software\Microsoft\Windows\CurrentVersion\Run"

!macro NSIS_HOOK_POSTINSTALL
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ANCIEN}" "UninstallString"
  ${If} $R0 != ""
    ; Lancement avec Windows : le choix est repris, sinon les alarmes se tairaient.
    ReadRegStr $R1 HKCU "${DEMARRAGE}" "${ANCIEN}"
    ${If} $R1 != ""
      WriteRegStr HKCU "${DEMARRAGE}" "${PRODUCTNAME}" '"$INSTDIR\${MAINBINARYNAME}.exe" --minimized'
    ${EndIf}
    ; Sans fenêtre, le désinstallateur ferme l'ancien logiciel et garde les données.
    ExecWait '$R0 /S'
  ${EndIf}
!macroend
