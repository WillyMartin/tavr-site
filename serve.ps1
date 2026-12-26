<#
.SYNOPSIS
  Локальный статический сервер для предпросмотра лендинга «Таврические».

.DESCRIPTION
  Запускает простой HTTP-сервер на 127.0.0.1 без прав администратора.
  Нужен только для локальной проверки вёрстки и JS (PHP на машине не требуется).
  С ключом -MockApi запросы к /backend/send.php имитируют успешный ответ —
  это позволяет проверить работу формы в браузере без PHP.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File serve.ps1
  powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8080 -MockApi
#>
param(
  [int]$Port = 8080,
  [switch]$MockApi
)

$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
$utf8 = New-Object System.Text.UTF8Encoding($false)

$mime = @{
  '.html'  = 'text/html; charset=utf-8'
  '.css'   = 'text/css; charset=utf-8'
  '.js'    = 'application/javascript; charset=utf-8'
  '.json'  = 'application/json; charset=utf-8'
  '.svg'   = 'image/svg+xml'
  '.png'   = 'image/png'
  '.jpg'   = 'image/jpeg'
  '.jpeg'  = 'image/jpeg'
  '.webp'  = 'image/webp'
  '.woff2' = 'font/woff2'
  '.txt'   = 'text/plain; charset=utf-8'
  '.xml'   = 'application/xml; charset=utf-8'
  '.ico'   = 'image/x-icon'
}

function Send-HttpResponse {
  param(
    [System.IO.Stream]$Stream,
    [int]$StatusCode,
    [string]$StatusText,
    [string]$ContentType,
    [byte[]]$Body
  )
  if ($null -eq $Body) { $Body = [byte[]]@() }
  $head = "HTTP/1.1 $StatusCode $StatusText`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n"
  $headBytes = [Text.Encoding]::ASCII.GetBytes($head)
  $Stream.Write($headBytes, 0, $headBytes.Length)
  if ($Body.Length -gt 0) { $Stream.Write($Body, 0, $Body.Length) }
  $Stream.Flush()
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
try {
  $listener.Start()
} catch {
  Write-Host "Не удалось запустить сервер на порту $Port : $($_.Exception.Message)"
  Write-Host 'Попробуйте другой порт: -Port 8081'
  exit 1
}

Write-Host "Локальный сервер запущен: http://localhost:$Port/"
Write-Host "Корень сайта: $root"
if ($MockApi) { Write-Host 'Режим MockApi включён: POST /backend/send.php имитируется (PHP не требуется).' }
Write-Host 'Остановить сервер: Ctrl+C'
Write-Host ''

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $stream.ReadTimeout = 5000
      $stream.WriteTimeout = 5000
      $reader = New-Object System.IO.StreamReader($stream, $utf8, $false, 8192, $true)

      $requestLine = $reader.ReadLine()
      if ([string]::IsNullOrWhiteSpace($requestLine)) { $client.Close(); continue }

      $headers = @{}
      while ($true) {
        $line = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($line)) { break }
        $idx = $line.IndexOf(':')
        if ($idx -gt 0) {
          $headers[$line.Substring(0, $idx).Trim().ToLowerInvariant()] = $line.Substring($idx + 1).Trim()
        }
      }

      $contentLength = 0
      if ($headers.ContainsKey('content-length')) {
        [void][int]::TryParse($headers['content-length'], [ref]$contentLength)
      }
      $bodyBytes = New-Object byte[] $contentLength
      if ($contentLength -gt 0) {
        $read = 0
        while ($read -lt $contentLength) {
          $n = $stream.Read($bodyBytes, $read, $contentLength - $read)
          if ($n -le 0) { break }
          $read += $n
        }
      }

      $parts = $requestLine.Split(' ')
      if ($parts.Length -lt 2) { $client.Close(); continue }
      $method = $parts[0].ToUpperInvariant()
      $rawUrl = $parts[1]
      $path = [Uri]::UnescapeDataString(($rawUrl -split '\?')[0])

      # Имитация API формы для локальной проверки JS
      if ($path -eq '/backend/send.php') {
        if ($method -ne 'POST') {
          $json = $utf8.GetBytes('{"ok":false,"message":"Метод не поддерживается."}')
          Send-HttpResponse -Stream $stream -StatusCode 405 -StatusText 'Method Not Allowed' -ContentType $mime['.json'] -Body $json
        } elseif ($MockApi) {
          $formText = $utf8.GetString($bodyBytes)
          $pairs = @()
          foreach ($pair in ($formText -split '&')) {
            if ($pair -match '^([^=]+)=(.*)$') {
              $k = [Uri]::UnescapeDataString($Matches[1].Replace('+', ' '))
              $v = [Uri]::UnescapeDataString($Matches[2].Replace('+', ' '))
              if ($k -ne 'website') { $pairs += "$k=$v" }
            }
          }
          Write-Host ("[MockApi] POST /backend/send.php -> " + ($pairs -join '; '))
          $json = $utf8.GetBytes('{"ok":true,"message":"Заявка отправлена (mock)."}')
          Send-HttpResponse -Stream $stream -StatusCode 200 -StatusText 'OK' -ContentType $mime['.json'] -Body $json
        } else {
          $json = $utf8.GetBytes('{"ok":false,"message":"Локальный предпросмотр: PHP не запущен. Используйте serve.ps1 -MockApi или проверяйте отправку на хостинге с PHP."}')
          Send-HttpResponse -Stream $stream -StatusCode 501 -StatusText 'Not Implemented' -ContentType $mime['.json'] -Body $json
        }
        $client.Close(); continue
      }

      if ($method -ne 'GET' -and $method -ne 'HEAD') {
        $txt = $utf8.GetBytes('Method Not Allowed')
        Send-HttpResponse -Stream $stream -StatusCode 405 -StatusText 'Method Not Allowed' -ContentType $mime['.txt'] -Body $txt
        $client.Close(); continue
      }

      if ($path.EndsWith('/')) { $path += 'index.html' }
      $relative = $path.TrimStart('/').Replace('/', [IO.Path]::DirectorySeparatorChar)
      $full = [IO.Path]::GetFullPath((Join-Path $root $relative))

      if (-not $full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $full -PathType Leaf)) {
        $notFound = Join-Path $root '404.html'
        if (Test-Path -LiteralPath $notFound) {
          $bytes = [IO.File]::ReadAllBytes($notFound)
          Send-HttpResponse -Stream $stream -StatusCode 404 -StatusText 'Not Found' -ContentType $mime['.html'] -Body $bytes
        } else {
          $bytes = $utf8.GetBytes('404 Not Found')
          Send-HttpResponse -Stream $stream -StatusCode 404 -StatusText 'Not Found' -ContentType $mime['.txt'] -Body $bytes
        }
        $client.Close(); continue
      }

      $ext = [IO.Path]::GetExtension($full).ToLowerInvariant()
      $type = $mime[$ext]
      if (-not $type) { $type = 'application/octet-stream' }
      $bytes = [IO.File]::ReadAllBytes($full)
      if ($method -eq 'HEAD') { $bytes = [byte[]]@() }
      Send-HttpResponse -Stream $stream -StatusCode 200 -StatusText 'OK' -ContentType $type -Body $bytes
      $client.Close()
    } catch {
      try { $client.Close() } catch { }
    }
  }
} finally {
  $listener.Stop()
}
