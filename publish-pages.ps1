param(
    [string]$Remote = 'github',
    [string]$PagesBranch = 'gh-pages',
    [string]$BasePath = '/tavr-site'
)

# Builds a static-only GitHub Pages branch from the working tree and pushes it.
# Published: index.html, policy.html, 404.html, .nojekyll, assets/
# Not published: backend/, README.md, .htaccess, service scripts, source docs.
# Usage (from the project folder): powershell -ExecutionPolicy Bypass -File publish-pages.ps1
# Public URL: https://willymartin.github.io/tavr-site/
# For a custom domain at the root pass -BasePath '' (keeps 404 links at /assets/...).

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$git = 'E:\LocalGit\cmd\git.exe'
if (-not (Test-Path -LiteralPath $git)) { $git = 'git' }

$items = @('index.html', 'policy.html', '404.html', '.nojekyll', 'assets')
foreach ($item in $items) {
    if (-not (Test-Path -LiteralPath (Join-Path $root $item))) {
        Write-Host "Missing required file/folder: $item"
        exit 1
    }
}

$remoteUrl = (& $git -C $root remote get-url $Remote 2>$null | Select-Object -First 1)
if ($LASTEXITCODE -ne 0 -or -not $remoteUrl) {
    Write-Host "Git remote '$Remote' not found. Add it first: git remote add $Remote <url>"
    exit 1
}
$url = $remoteUrl.Trim()

$name = ((& $git -C $root config user.name) | Out-String).Trim()
$email = ((& $git -C $root config user.email) | Out-String).Trim()
if (-not $name -or -not $email) {
    Write-Host 'git user.name / user.email are not configured.'
    exit 1
}

$rev = ((& $git -C $root rev-parse --short HEAD) | Out-String).Trim()
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('tavr-pages-' + [guid]::NewGuid().ToString('N').Substring(0, 8))

try {
    New-Item -ItemType Directory -Path $tmp -Force | Out-Null
    foreach ($item in $items) {
        Copy-Item -LiteralPath (Join-Path $root $item) -Destination (Join-Path $tmp $item) -Recurse -Force
    }

    # 404.html is served from the project subpath on Pages: prefix root-absolute links with /tavr-site.
    if ($BasePath) {
        $base = '/' + $BasePath.Trim('/')
        if ($base -eq '/') { $base = '' }
        if ($base) {
            $f404 = Join-Path $tmp '404.html'
            $html = [IO.File]::ReadAllText($f404, [Text.Encoding]::UTF8)
            $html = $html.Replace('href="/', 'href="' + $base + '/').Replace('src="/', 'src="' + $base + '/')
            [IO.File]::WriteAllText($f404, $html, (New-Object Text.UTF8Encoding($false)))
        }
    }

    & $git -C $tmp init -q -b $PagesBranch
    if ($LASTEXITCODE -ne 0) { throw 'git init failed' }
    & $git -C $tmp config user.name $name
    & $git -C $tmp config user.email $email
    & $git -C $tmp config core.autocrlf false
    & $git -C $tmp add -A
    if ($LASTEXITCODE -ne 0) { throw 'git add failed' }
    & $git -C $tmp commit -q -m "Publish GitHub Pages from main@$rev"
    if ($LASTEXITCODE -ne 0) { throw 'git commit failed' }

    & $git -C $tmp -c credential.helper=manager push --force $url "HEAD:refs/heads/$PagesBranch"
    if ($LASTEXITCODE -ne 0) { throw 'git push failed' }

    Write-Host "Published main@$rev -> $url ($PagesBranch)"
} finally {
    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
}
