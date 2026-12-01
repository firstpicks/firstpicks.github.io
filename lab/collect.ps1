# First Pick Lab: takes ONE snapshot of FRSim data from its official public API (api.frsim.com) and saves it as plain
# data in lab/data.json (the Lab page reads it). Nothing here runs on a schedule and nothing is published.
#   powershell -ExecutionPolicy Bypass -File .\lab\collect.ps1
# Needs the FRSIM_API_KEY saved in Windows (user environment variable). The key is only ever sent to api.frsim.com.
# Uses only what the API is for: the ranked boards, the match list and tournaments. It does not read anyone's profile
# (FRSim asks apps not to copy everyone's profiles), and stays under the limits (120 requests a minute, 20,000 a day).
# Renamed drivers come from lab/aliases.json (old name -> current name), a plain list kept by hand.
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$key = [Environment]::GetEnvironmentVariable('FRSIM_API_KEY', 'User'); if (-not $key) { $key = $env:FRSIM_API_KEY }
if (-not $key) { throw 'No FRSIM_API_KEY saved in Windows. Make a key at https://frsim.com/developers and save it as a user environment variable named FRSIM_API_KEY.' }
$frs = New-Object System.Net.WebClient; $frs.Encoding = [System.Text.Encoding]::UTF8
$script:lastCall = [DateTime]::MinValue; $script:calls = 0
# One API request, at most ~85 a minute. A 429 ("too many") waits as long as FRSim says; network hiccups retry.
function Get-Api($path) {
  for ($try = 1; $try -le 6; $try++) {
    $gap = 700 - ([DateTime]::UtcNow - $script:lastCall).TotalMilliseconds; if ($gap -gt 0) { Start-Sleep -Milliseconds ([int]$gap) }
    $script:lastCall = [DateTime]::UtcNow; $script:calls++
    $frs.Headers.Clear(); $frs.Headers.Add('Authorization', "Bearer $key"); $frs.Headers.Add('User-Agent', 'FirstPick-Lab')
    try { return ($frs.DownloadString('https://api.frsim.com/v1' + $path) | ConvertFrom-Json) }
    catch {
      $r = $_.Exception.InnerException.Response; $code = if ($r) { [int]$r.StatusCode } else { 0 }; $body = ''
      if ($r) { try { $body = (New-Object IO.StreamReader($r.GetResponseStream())).ReadToEnd() } catch { } }
      if ($code -eq 429) { $wait = 30; if ($body -match '(\d+)\s*(s|sec|second)') { $wait = [int]$Matches[1] + 1 }; "  FRSim says slow down; waiting $wait s"; Start-Sleep -Seconds $wait; continue }
      if ($code -ge 400 -and $code -lt 500) { throw "API $path -> $code $body" }
      Start-Sleep -Seconds (2 * $try)
    }
  }
  throw "API $path kept failing"
}
function Esc($s) { if ($null -eq $s) { 'null' } else { '"' + ([string]$s).Replace('\', '\\').Replace('"', '\"') + '"' } }
function Num($v) { if ($null -eq $v -or "$v" -eq '') { 'null' } else { ([string]$v).Replace(',', '.') } }

# 1. FRSim's official top 100 in each ranked mode
$boards = [ordered]@{}; $seasonStart = 0
foreach ($m in '1v1', '2v2', '3v3') {
  $b = Get-Api "/ranked/rebuilt/$m"
  if ($b.season.start) { $seasonStart = [long]$b.season.start }   # when FRSim's current season started (ms)
  $boards[$m] = [ordered]@{ players = $b.players; season = $b.season.number; seasonStart = $b.season.start; rows = @($b.rows | ForEach-Object { [ordered]@{ place = $_.place; n = $_.name; region = $_.region; rank = $_.rank; rating = $_.rating; g = $_.games; w = $_.wins; l = $_.losses; d = $_.draws; robot = $_.robot } }) }
}
"Official boards: " + (($boards.Keys | ForEach-Object { "$_ $(@($boards[$_].rows).Count) of $($boards[$_].players)" }) -join ', ')

# 2. Which old matches were ranked: matches from before FRSim's Nov 30 update have no "kind", so they are matched by id
#    against First Pick's saved ranked games (build/archive/ranked on GitHub, plain JSON)
$ranked = New-Object 'System.Collections.Generic.HashSet[string]'; $raw = New-Object System.Net.WebClient
for ($d = [datetime]'2026-11-10'; $d -le (Get-Date).ToUniversalTime().Date; $d = $d.AddDays(1)) {
  try { $t = $raw.DownloadString("https://raw.githubusercontent.com/firstpicks/firstpicks.github.io/main/build/archive/ranked/$($d.ToString('yyyy-MM-dd')).json?t=$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())")
    foreach ($x in [regex]::Matches($t, '"id":"([0-9a-f]+)"')) { [void]$ranked.Add($x.Groups[1].Value) } } catch { }
}
"Saved ranked game ids: $($ranked.Count)"

# 3. Every match since mid-November, page by page (100 at a time, oldest first). Kept: ranked 1v1/2v2/3v3 games.
#    Per driver: name, alliance, robot, points, shots made, shots taken, blocks, fed (passes), launched, fouls, MVP, left
$sb = New-Object System.Text.StringBuilder; [void]$sb.Append('['); $kept = 0; $seen = 0; $withFed = 0; $pages = 0; $unl = 0
$ids = New-Object 'System.Collections.Generic.HashSet[string]'
# One UTC day at a time: the first page by day=, then the "next" marker while it stays on that day
for ($day = [datetime]'2026-11-10'; $day -le (Get-Date).ToUniversalTime().Date; $day = $day.AddDays(1)) {
 $ds = $day.ToString('yyyy-MM-dd'); $page = Get-Api "/matches?day=$ds&limit=100"; $pages++; $dayCount = 0
 while ($true) {
  foreach ($x in @($page.matches)) {
    if (-not $ids.Add([string]$x.id)) { continue }   # each match once
    $dayCount++
    $seen++
    if ($x.event -or $x.mode -notin '1v1', '2v2', '3v3') { continue }
    $dr = @($x.drivers); $size = [int]$x.mode.Substring(0, 1); if ($dr.Count -ne 2 * $size) { continue }
    # Ranked: labeled "ranked" (FRSim labels every match since its v50.2 update, Dec 1 ~02:00 UTC). Before that, FRSim's
    # match history only has ranked games (no rooms or guests in it, unlike after the update), so every full 1v1 / 2v2 /
    # 3v3 game without a guest counts; checked against FRSim's own season counts for the top players. Those are marked
    # "u" (games First Pick's archive also has stay unmarked).
    $guest = @($dr | Where-Object { $_.guest }).Count -gt 0
    $inArchive = $null -eq $x.kind -and $ranked.Contains([string]$x.id)
    $guestFree = $null -eq $x.kind -and -not $guest
    if (-not ($x.kind -eq 'ranked' -or $inArchive -or $guestFree)) { continue }
    $kind = if ($x.kind) { $x.kind } elseif ($inArchive) { $null } else { $unl++; 'u' }
    $parts = foreach ($v in $dr) { '[' + (Esc $v.name) + ',' + $(if ($v.alliance -eq 'red') { '"r"' } else { '"b"' }) + ',' + (Num $v.robot) + ',' + (Num $v.points) + ',' + (Num $v.hubMade) + ',' + (Num $v.hubShots) + ',' + (Num $v.blocked) + ',' + (Num $v.fed) + ',' + (Num $v.launched) + ',' + (Num $v.fouls) + ',' + $(if ($v.mvp) { 1 } else { 0 }) + ',' + $(if ($v.left) { 1 } else { 0 }) + ']' }
    if ($dr | Where-Object { $null -ne $_.fed }) { $withFed++ }
    if ($kept) { [void]$sb.Append(",`n") }
    [void]$sb.Append('{"id":' + (Esc $x.id) + ',"at":' + (Num $x.at) + ',"m":' + (Esc $x.mode) + ',"k":' + (Esc $kind) + ',"r":' + (Num $x.score.red.total) + ',"b":' + (Num $x.score.blue.total) + ',"d":[' + ($parts -join ',') + ']}')
    $kept++
  }
  $n = [string]$page.next
  if (-not $n -or -not $n.StartsWith($ds) -or @($page.matches).Count -lt 100) { break }   # end of this day
  $page = Get-Api ('/matches?limit=100&after=' + [uri]::EscapeDataString($n)); $pages++
  if ($pages -gt 4000) { throw 'Stopped at 4000 pages (safety limit)' }
 }
 "  $ds : $dayCount matches read; $kept ranked kept so far ($pages pages)"
}
[void]$sb.Append(']')
"Ranked matches kept: $kept of $seen ($withFed with feeding numbers; $unl unlabeled guest-free ones from before FRSim's labels), $pages pages"

# 4. Official tournaments (and their divisions): every game with each driver's points and blocks, and event averages
$list = @((Get-Api '/events?game=rebuilt&status=done&limit=100').events | Where-Object { $_.official -and $_.name -notmatch 'test' })
$events = @(); $done = New-Object 'System.Collections.Generic.HashSet[string]'
function Read-Event($id, $parent) {
  if (-not $id -or -not $done.Add([string]$id)) { return }
  $e = (Get-Api "/events/$id").event
  $members = @{}; foreach ($t in @($e.teams)) { $members[[string]$t.name] = @($t.members) }
  $champ = if ($e.champion -and $members.ContainsKey([string]$e.champion)) { $members[[string]$e.champion] } else { @() }
  $drv = @((Get-Api "/events/$id/drivers").drivers | Where-Object { -not $_.bot } | ForEach-Object { , @($_.name, $_.games, $_.wins, $_.avgPoints, $_.avgBlocked) })
  $games = @()
  foreach ($mt in @((Get-Api "/events/$id/matches").matches)) { foreach ($g in @($mt.games)) {
    if (-not $g.winner -or -not $g.drivers) { continue }
    $A = @($g.drivers | Where-Object { $_.side -eq 'a' -and -not $_.bot }); $B = @($g.drivers | Where-Object { $_.side -eq 'b' -and -not $_.bot })
    if (-not $A.Count -or -not $B.Count) { continue }
    $games += , @(@($A | ForEach-Object { $_.name }), @($B | ForEach-Object { $_.name }), @($g.score), $g.winner, $(if ($mt.qual) { 1 } else { 0 }), @($g.drivers | Where-Object { -not $_.bot } | ForEach-Object { , @($_.name, $_.side, $_.points, $_.blocked) }))
  } }
  $script:events += [ordered]@{ id = $id; name = $e.name; parent = $parent; size = $e.teamSize; date = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$(if ($e.started) { $e.started } else { $e.created })).ToString('yyyy-MM-dd'); champ = $champ; drivers = $drv; games = $games }
  foreach ($dv in @($e.divisions)) { $dvId = if ($dv -is [string]) { $dv } else { $dv.id }; if ($dvId -and -not $parent) { Read-Event $dvId $id } }
}
foreach ($ev in $list) { Read-Event $ev.id $null }
"Tournaments (with divisions): $($events.Count); games: $(($events | ForEach-Object { $_.games.Count } | Measure-Object -Sum).Sum)"

# 5. Renamed drivers (plain list in lab/aliases.json)
$aliases = '{}'
if (Test-Path "$lab\aliases.json") { $aliases = [System.IO.File]::ReadAllText("$lab\aliases.json").Trim() } else { 'No lab\aliases.json; names stay as they are' }

# Save everything as one plain JSON data file
$snap = [ordered]@{ taken = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm') + ' UTC'; source = 'api'; boards = $boards; events = $events }
$json = $snap | ConvertTo-Json -Depth 10 -Compress
[System.IO.File]::WriteAllText("$lab\data.json", '{"lab":' + $json + ',"matches":' + $sb.ToString() + ',"aliases":' + $aliases + '}', (New-Object System.Text.UTF8Encoding($false)))
"Saved lab\data.json ($([math]::Round(($json.Length + $sb.Length) / 1KB)) KB) using $($script:calls) API requests"
