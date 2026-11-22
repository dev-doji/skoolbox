; Hooks compiled into the Tauri NSIS installer.
;
; The model weights cannot live inside this installer: makensis is a 32-bit
; process and cannot memory-map a 2.4 GB file or write an installer that large
; (see scripts/build-windows-sfx.ps1). A release therefore ships the installer
; and the weights together inside a self-extracting archive, which unpacks both
; into one temp folder and runs this installer from it.
;
; So when the weights are present they sit beside this executable, and this hook
; puts them where ai/runtime.rs looks on first launch. Running the installer on
; its own just skips the whole block.

; Stop any running SkoolBox or its AI helper (ollama.exe) before files are replaced or
; removed. A leftover helper keeps ggml-base.dll and the other runtime files locked,
; which fails an update with "Error opening file for writing".
;
; Only processes running from inside the install folder are stopped, so an unrelated
; Ollama the user runs elsewhere is left alone. $$ is NSIS's escape for a literal $.
!macro SKOOLBOX_STOP_RUNNING
  DetailPrint "Closing SkoolBox if it is running..."
  nsExec::Exec `powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -Name ollama,schoolbox -ErrorAction SilentlyContinue | Where-Object { $$_.Path -like '$INSTDIR\*' } | Stop-Process -Force"`
  Pop $0
  ; Give Windows a moment to release the file handles.
  Sleep 1500
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro SKOOLBOX_STOP_RUNNING
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro SKOOLBOX_STOP_RUNNING
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; $APPDATA is the roaming folder, which is what Tauri's app_data_dir() resolves
  ; to for this bundle identifier.
  StrCpy $R0 "$APPDATA\com.foniolabs.skoolbox"
  StrCpy $R1 "$EXEDIR\skoolbox-qwen.gguf"

  IfFileExists "$R1" 0 skoolbox_no_model
    DetailPrint "Installing the offline AI model..."
    CreateDirectory "$R0"
    ClearErrors
    ; Normally the temp folder and app data are on the same volume, so this is a
    ; rename rather than a 2.4 GB copy. Falls back when they are not.
    Rename "$R1" "$R0\skoolbox-qwen.gguf"
    IfErrors 0 skoolbox_no_model
      DetailPrint "Copying the offline AI model, this takes a minute..."
      CopyFiles /SILENT "$R1" "$R0\skoolbox-qwen.gguf"
  skoolbox_no_model:
!macroend
