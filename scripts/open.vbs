' Desktop launcher: start the local page if it is not running yet, then show it.
'
' The server script itself notices when a copy is already listening and simply
' opens the browser instead of starting a second one, so this file can be
' double-clicked any number of times.
'
' NOTE: keep this file ASCII-only. cscript rejects UTF-8 with a BOM and reads a
' BOM-less UTF-8 file as ANSI, which garbles Chinese comments and can break
' parsing. Chinese text lives in the shortcut names.

Option Explicit

Dim fso, shell, here, nodeExe

Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

' This file lives in <repo>\scripts\, so go one level up for the repo root.
here = fso.GetParentFolderName(WScript.ScriptFullName)
here = fso.GetParentFolderName(here)

nodeExe = FindNode(fso, shell)

' No --silent here: this variant is expected to bring the browser forward.
' 0 = hidden window, False = do not wait for it to exit
shell.Run """" & nodeExe & """ """ & here & "\scripts\serve.mjs""", 0, False

' ---------------------------------------------------------------------------

' Prefer a system-wide node; fall back to the copy bundled with DSH. The DSH
' runtime folder carries a version in its name, so enumerate instead of
' hard-coding one path: a DSH upgrade would otherwise silently break the
' launcher.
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
