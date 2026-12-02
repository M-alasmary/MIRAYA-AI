# MIRAYA AI — zero-dependency local static server (Windows PowerShell 5.1+)
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/serve.ps1 [-Port 4173]
# Serves the repository root on http://localhost:<Port>/ . Binds to localhost only. GET/HEAD only.
param([int]$Port = 4173)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$mime = @{
  '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8';
  '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.svg'='image/svg+xml'; '.png'='image/png';
  '.ico'='image/x-icon'; '.ttf'='font/ttf'; '.woff2'='font/woff2'; '.md'='text/markdown; charset=utf-8'; '.txt'='text/plain; charset=utf-8'; '.csv'='text/csv; charset=utf-8'
}
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "MIRAYA AI serving $root at http://localhost:$Port/  (Ctrl+C to stop)"
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request; $res = $ctx.Response
    try {
      if ($req.HttpMethod -ne 'GET' -and $req.HttpMethod -ne 'HEAD') { $res.StatusCode = 405; $res.Close(); continue }
      $rel = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
      if ($rel -eq '') { $rel = 'index.html' }
      $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
      if (-not $full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) { $res.StatusCode = 403; $res.Close(); continue }
      if (Test-Path $full -PathType Container) {
        if (-not $req.Url.AbsolutePath.EndsWith('/')) { $res.StatusCode = 301; $res.RedirectLocation = $req.Url.AbsolutePath + '/'; $res.Close(); continue }
        $full = Join-Path $full 'index.html'
      }
      if (-not (Test-Path $full -PathType Leaf)) {
        $res.StatusCode = 404; $b = [System.Text.Encoding]::UTF8.GetBytes('Not found'); $res.OutputStream.Write($b, 0, $b.Length); $res.Close(); continue
      }
      $ext = [System.IO.Path]::GetExtension($full).ToLower()
      $res.ContentType = $(if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' })
      $res.Headers.Add('Cache-Control', 'no-cache')
      $res.Headers.Add('X-Content-Type-Options', 'nosniff')
      $res.Headers.Add('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self'; connect-src 'self'")
      $bytes = [System.IO.File]::ReadAllBytes($full)
      $res.ContentLength64 = $bytes.Length
      if ($req.HttpMethod -eq 'GET') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
      $res.Close()
    } catch { try { $res.StatusCode = 500; $res.Close() } catch {} }
  }
} finally { $listener.Stop() }
