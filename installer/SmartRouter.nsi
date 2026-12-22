; Custom single page SmartRouter installer. Build with APP_EXE, OUT_FILE and VERSION defines.
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "WinMessages.nsh"
!ifndef APP_EXE
  !error "APP_EXE is required"
!endif
!ifndef OUT_FILE
  !error "OUT_FILE is required"
!endif
!ifndef VERSION
  !define VERSION "0.2.0"
!endif

Name "SmartRouter ${VERSION}"
Unicode true
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\SmartRouter"
RequestExecutionLevel user
Icon "..\src-tauri\icons\icon.ico"
UninstallIcon "..\src-tauri\icons\icon.ico"
ShowInstDetails nevershow
AutoCloseWindow true
SetCompressor /SOLID lzma

Var Dialog
Var Title
Var Caption
Var Progress
Var Status
Var InstallButton

Page custom Welcome InstallFromPage
Page instfiles "" HideFinalizePage
UninstPage uninstConfirm
UninstPage instfiles

Function Welcome
  nsDialogs::Create 1018
  Pop $Dialog
  SetCtlColors $Dialog 0xE9EBF1 0x111419
  SetCtlColors $HWNDPARENT 0xE9EBF1 0x111419
  GetDlgItem $InstallButton $HWNDPARENT 1
  SendMessage $InstallButton ${WM_SETTEXT} 0 "STR:Zainstaluj"
  GetDlgItem $0 $HWNDPARENT 2
  ShowWindow $0 0
  GetDlgItem $0 $HWNDPARENT 3
  ShowWindow $0 0
  ${NSD_CreateLabel} 18u 17u 230u 14u "SMARTROUTER  /  DESKTOP"
  Pop $0
  SetCtlColors $0 0xA8B4FF 0x111419
  ${NSD_CreateLabel} 18u 40u 250u 25u "SmartRouter"
  Pop $Title
  CreateFont $1 "Segoe UI" 20 700
  SendMessage $Title ${WM_SETFONT} $1 1
  SetCtlColors $Title 0xE9EBF1 0x111419
  ${NSD_CreateLabel} 18u 75u 245u 27u "Lokalny czat i inteligentny wybór modeli AI."
  Pop $Caption
  SetCtlColors $Caption 0xA4ABBA 0x111419
  ${NSD_CreateProgressBar} 18u 112u 240u 8u ""
  Pop $Progress
  ${NSD_CreateLabel} 18u 126u 240u 14u "Gotowy do instalacji · ${VERSION}"
  Pop $Status
  SetCtlColors $Status 0x828B9A 0x111419
  nsDialogs::Show
FunctionEnd

Function InstallFromPage
  EnableWindow $InstallButton 0
  SendMessage $Status ${WM_SETTEXT} 0 "STR:Instalowanie…"
  SendMessage $Progress 0x0402 20 0
  ClearErrors
  SetOutPath "$INSTDIR"
  File /oname=SmartRouter.exe "${APP_EXE}"
  IfErrors install_failed
  SendMessage $Progress 0x0402 75 0
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\SmartRouter"
  CreateShortcut "$SMPROGRAMS\SmartRouter\SmartRouter.lnk" "$INSTDIR\SmartRouter.exe"
  CreateShortcut "$SMPROGRAMS\SmartRouter\Odinstaluj.lnk" "$INSTDIR\Uninstall.exe"
  SendMessage $Progress 0x0402 100 0
  SendMessage $Status ${WM_SETTEXT} 0 "STR:Gotowe"
  Goto install_done
  install_failed:
    SendMessage $Status ${WM_SETTEXT} 0 "STR:Instalacja nie powiodła się"
    EnableWindow $InstallButton 1
    Abort
  install_done:
FunctionEnd

Function HideFinalizePage
  ShowWindow $HWNDPARENT 0
FunctionEnd

Section "-Finalize"
  Exec '"$INSTDIR\SmartRouter.exe"'
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\SmartRouter\SmartRouter.lnk"
  Delete "$SMPROGRAMS\SmartRouter\Odinstaluj.lnk"
  RMDir "$SMPROGRAMS\SmartRouter"
  Delete "$INSTDIR\SmartRouter.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
