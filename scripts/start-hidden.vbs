' Silent launcher used by the Windows Run key, so nothing flashes on screen at
' login and the page keeps working after a reboot.
'
' NOTE: keep this file ASCII-only. cscript rejects UTF-8 with a BOM and reads a
' BOM-less UTF-8 file as ANSI, so Chinese comments turn into garbage and can
' break parsing. The Chinese name lives in the shortcut only.
'
' To disable auto-start, delete the value named "SignalLab" under
' HKCU\Software\Microsoft\Windows\CurrentVersion\Run. Double-clicking the desktop
' shortcut keeps working either way.

Option Explicit

Dim fso, shell, here, nodeExe, candidates, i

Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

' This file lives in <repo>\scripts\, so go one level up for the repo root.
here = fso.GetParentFolderName(WScript.ScriptFullName)
here = fso.GetParentFolderName(here)

nodeExe = FindNode(fso, shell)

' 0 = hidden window, False = do not wait for it to exit
shell.Run """" & nodeExe & """ """ & here & "\scripts\serve.mjs"" --silent", 0, False

' ---------------------------------------------------------------------------

' Prefer a system-wide node; fall back to the copy bundled with DSH. The DSH
' runtime folder carries a version in its name, so enumerate instead of
' hard-coding one path: a DSH upgrade would otherwise silently break auto-start.
Function FindNode(fso, shell)
  Dim list, i, p, runtimes, sub_

  list = Array( _
    shell.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe"), _
    shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\nodejs\node.exe"), _
    shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\nodejs\node.exe") _
  )
  For i = 0 To UBound(list)
    If fso.FileExists(list(i)) Then
      FindNode = list(i)
      Exit Function
    End If
  Next

  runtimes = shell.ExpandEnvironmentStrings("%USERPROFILE%") & "\.dsh\dsh-runtimes"
  If fso.FolderExists(runtimes) Then
    Dim root
    Set root = fso.GetFolder(runtimes)
    For Each sub_ In root.SubFolders
      p = sub_.Path & "\dependencies\node\bin\node.exe"
      If fso.FileExists(p) Then
        FindNode = p
        Exit Function
      End If
    Next
  End If

  ' Last resort: let the shell resolve "node" from PATH.
  FindNode = "node"
End Function
