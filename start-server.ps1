$ErrorActionPreference = "Stop"

$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $appDir

$ip = Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object {
    $_.IPAddress -notlike "127.*" -and
    $_.IPAddress -notlike "169.254.*" -and
    $_.PrefixOrigin -ne "WellKnown"
  } |
  Select-Object -First 1 -ExpandProperty IPAddress

Write-Host "AI 人生管理系统已启动"
Write-Host "电脑访问: http://127.0.0.1:5173/"
if ($ip) {
  Write-Host "手机访问: http://$ip`:5173/"
}
Write-Host "关闭窗口即可停止服务"

python -m http.server 5173 --bind 0.0.0.0
