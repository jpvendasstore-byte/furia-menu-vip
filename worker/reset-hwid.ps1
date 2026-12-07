param(
    [Parameter(Mandatory=$true)][ValidatePattern('^\d{17,20}$')][string]$DiscordId,
    [string]$BaseUrl = 'https://furia-auth.joaopedroxciptv.workers.dev'
)
$ErrorActionPreference = 'Stop'
$uri = [Uri]$BaseUrl
if ($uri.Scheme -ne 'https' -or $uri.AbsolutePath -ne '/' -or $uri.Query -or $uri.UserInfo) {
    throw 'BaseUrl deve ser a origem HTTPS do Worker, sem caminho.'
}
$secret = Read-Host 'ADMIN_TOKEN do Worker (nao use token do bot)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $body = @{ discord_id = $DiscordId } | ConvertTo-Json -Compress
    $result = Invoke-RestMethod -Method Post -Uri ($BaseUrl.TrimEnd('/') + '/api/admin/device/reset') `
        -Headers @{ Authorization = 'Bearer ' + $token } -ContentType 'application/json' -Body $body
    $result | ConvertTo-Json -Depth 4
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $token = $null
}
