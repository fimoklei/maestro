param([int]$NodePid, [int]$Button)
$chooser = Get-CimInstance Win32_Process -Filter "ParentProcessId=$NodePid AND Name='powershell.exe'" |
  Where-Object { $_.ProcessId -ne $PID } | Select-Object -First 1
Add-Type @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Probe {
  const int DwmwaCloaked = 14; const uint WmCommand = 0x0111; const string DialogClass = "#32770"; const int SmallestCoveringSize = 300;
  delegate bool Each(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  static string Name(uint p) { return System.Diagnostics.Process.GetProcessById((int)p).ProcessName; }
  public static string ReadThenPress(uint pid, int button) {
    var order = new List<string>(); var dialog = IntPtr.Zero; var own = 0; uint active;
    GetWindowThreadProcessId(GetForegroundWindow(), out active);
    EnumWindows((h, l) => {
      int cloaked; DwmGetWindowAttribute(h, DwmwaCloaked, out cloaked, 4);
      if (!IsWindowVisible(h) || IsIconic(h) || cloaked != 0) return true;
      uint p; GetWindowThreadProcessId(h, out p); Rect r; GetWindowRect(h, out r);
      if (p != pid && (r.R - r.L < SmallestCoveringSize || r.B - r.T < SmallestCoveringSize)) return true;
      if (p == pid) {
        own++; var s = new StringBuilder(64); GetClassNameW(h, s, 64);
        if (s.ToString() == DialogClass) dialog = h;
      }
      order.Add(p == pid ? "CHOOSER" : Name(p));
      return true;
    }, IntPtr.Zero);
    if (dialog != IntPtr.Zero) PostMessageW(dialog, WmCommand, (IntPtr)button, IntPtr.Zero);
    return "active=" + Name(active) + " front-to-back=" + string.Join(",", order.GetRange(0, Math.Min(3, order.Count))) + " chooser-windows=" + own;
  }
}
'@
[Probe]::ReadThenPress($chooser.ProcessId, $Button)
