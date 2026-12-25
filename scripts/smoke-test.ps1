param(
  [string]$BaseUrl = "http://localhost:5000",
  [string]$Token = $env:WORKPULSE_TEST_TOKEN
)

if (-not $Token) {
  Write-Error "WORKPULSE_TEST_TOKEN environment variable ba -Token parameter dao."
  exit 1
}

$endpoints = @(
  "/api/auth/me",
  "/api/v1/projects",
  "/api/v1/tasks",
  "/api/v1/team",
  "/api/v1/notifications",
  "/api/v1/calendar",
  "/api/v1/search?q=test"
)

$headers = @{ Authorization = "Bearer $Token" }
$failed = 0

foreach ($ep in $endpoints) {
  $url = "$BaseUrl$ep"
  try {
    $res = Invoke-WebRequest -Uri $url -Headers $headers -Method GET -UseBasicParsing -ErrorAction Stop
    Write-Host "[OK]   $($res.StatusCode) $ep" -ForegroundColor Green
  } catch {
    $code = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { "ERR" }
    Write-Host "[FAIL] $code $ep" -ForegroundColor Red
    $failed++
  }
}

if ($failed -gt 0) {
  Write-Host "`n$failed endpoint(s) failed." -ForegroundColor Red
  exit 1
} else {
  Write-Host "`nAll smoke checks passed!" -ForegroundColor Green
}
