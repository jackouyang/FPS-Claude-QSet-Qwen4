# Tiny local web server for BLACK HORIZON. Uses only what ships with Windows; reachable from this PC only.
param([int]$Port = 5180, [switch]$NoBrowser)
$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'
$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css' }
$srv = $null
foreach ($p in $Port..($Port + 9)) {
  try { $srv = New-Object Net.HttpListener; $srv.Prefixes.Add("http://localhost:$p/"); $srv.Start(); $Port = $p; break } catch { $srv = $null }
}
if (-not $srv) { Write-Host 'Could not start: ports are busy.'; exit 1 }
$url = "http://localhost:$Port/"
Write-Host "BLACK HORIZON is running at $url"
Write-Host 'Keep this window open while playing. Close it to stop the game.'
if (-not $NoBrowser) { Start-Process $url }
while ($srv.IsListening) {
  $c = $srv.GetContext(); $r = $c.Response
  try {
    $rel = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/'); if (-not $rel) { $rel = 'index.html' }
    $f = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if ($f.StartsWith($root) -and [IO.File]::Exists($f)) {
      $b = [IO.File]::ReadAllBytes($f); $t = $types[[IO.Path]::GetExtension($f)]; if (-not $t) { $t = 'application/octet-stream' }
      $r.ContentType = $t; $r.Headers['Cache-Control'] = 'no-store'; $r.ContentLength64 = $b.Length; $r.OutputStream.Write($b, 0, $b.Length)
    } else { $r.StatusCode = 404 }
  } catch { } finally { try { $r.Close() } catch { } }
}
