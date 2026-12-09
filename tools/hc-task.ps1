# hc-task: an agent's task list, kept in its hc terminal's labels (task.1 = "doing|Add tests"),
# so Herdr can show it: the agents list shows "2/5" on its row and the list when you rest the
# pointer on it. Its owner writes it when it hands out the work; the agent marks its progress.
# Every change answers with one short line, so keeping a list costs an agent almost nothing.

$Usage = @'
Usage: hc-task [command] [args] [--to <terminal>]

  hc-task                   show the list
  hc-task add "step" ...    add steps, in order
  hc-task doing N           mark step N as being worked on
  hc-task done N ...        mark steps done
  hc-task todo N ...        mark steps not started again
  hc-task rm N ...          remove steps
  hc-task clear             remove the whole list

  --to <terminal>   another terminal's list (an address or hc name), such as the worker
                    you are briefing; without it, your own ($HC_TERMINAL_ID).
'@

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Stop-With([string]$Message) { [Console]::Error.WriteLine("hc-task: $Message"); exit 1 }

# Runs hc with captured output (reliable in Windows PowerShell 5.1). Returns @{ code; out; err }.
function Invoke-Hc([string[]]$ArgList) {
    $exe = (Get-Command hc -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (-not $exe) { Stop-With 'hc is not on PATH.' }
    $psi = New-Object System.Diagnostics.ProcessStartInfo($exe)
    $psi.Arguments = ($ArgList | ForEach-Object {
            if ($_ -eq '' -or $_ -match '[\s"]') { '"' + ($_ -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1') + '"' } else { $_ }
        }) -join ' '
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.StandardOutputEncoding = New-Object System.Text.UTF8Encoding($false)
    $p = [System.Diagnostics.Process]::Start($psi)
    $out = $p.StandardOutput.ReadToEndAsync()
    $err = $p.StandardError.ReadToEndAsync()
    $p.WaitForExit()
    @{ code = $p.ExitCode; out = $out.Result.Trim(); err = $err.Result.Trim() }
}

# ---------- arguments ----------

$to = $null
$rest = @()
for ($i = 0; $i -lt $args.Count; $i++) {
    $a = [string]$args[$i]
    if ($a -match '^(-h|--help|-help|/\?)$') { Write-Output $Usage; exit 0 }
    elseif ($a -eq '--to' -or $a -eq '-to') { $i++; if ($i -ge $args.Count) { Stop-With '--to needs a terminal.' }; $to = [string]$args[$i] }
    elseif ($a -match '^--to=(.+)$') { $to = $Matches[1] }
    else { $rest += $a }
}
$command = if ($rest.Count) { $rest[0].ToLower() } else { 'show' }
$params = @($rest | Select-Object -Skip 1)
if (-not $to) { $to = $env:HC_TERMINAL_ID }
if (-not $to) { Stop-With 'not in an hc terminal: name one with --to <terminal>.' }

# ---------- the list ----------

$got = Invoke-Hc @('get', '--json', $to)
$t = $null
try { $t = $got.out | ConvertFrom-Json } catch {}
if ($got.code -ne 0 -or -not $t -or $t.error) {
    $why = if ($t -and $t.error) { $t.error.message } else { "$($got.err)$($got.out)" }
    Stop-With "no terminal ${to}: $why"
}
$address = "$($t.address)"
$who = if ($t.name) { "$($t.name)" } else { $address }

$tasks = @{}   # number -> @{ status; text }
if ($t.labels) {
    foreach ($p in $t.labels.PSObject.Properties) {
        if ($p.Name -notmatch '^task\.(\d+)$') { continue }
        $v = "$($p.Value)"
        $bar = $v.IndexOf('|')
        $status = if ($bar -gt 0) { $v.Substring(0, $bar) } else { 'todo' }
        if ($status -notin @('todo', 'doing', 'done')) { $status = 'todo' }
        $tasks[[int]$Matches[1]] = @{ status = $status; text = $(if ($bar -gt 0) { $v.Substring($bar + 1) } else { $v }) }
    }
}

function Get-Numbers([string[]]$List) {
    if (-not $List.Count) { Stop-With "$command needs step numbers (hc-task shows them)." }
    foreach ($n in $List) {
        if ($n -notmatch '^\d+$' -or -not $tasks.ContainsKey([int]$n)) { Stop-With "no step $n in ${who}'s list (hc-task shows it)." }
        [int]$n
    }
}

# One line: "m12-4a: 2/5 done, doing 3: Add tests". (ASCII only: Windows PowerShell reads a
# script without a byte-order mark in the ANSI code page.)
function Get-Summary {
    if (-not $tasks.Count) { return "${who}: no task list" }
    $done = @($tasks.Values | Where-Object { $_.status -eq 'done' }).Count
    $line = "${who}: $done/$($tasks.Count) done"
    $doing = @($tasks.Keys | Sort-Object | Where-Object { $tasks[$_].status -eq 'doing' })
    if ($doing.Count) { $line += ", doing $($doing[0]): $($tasks[$doing[0]].text)" }
    $line
}

$labels = @()
switch ($command) {
    'show' {
        if (-not $tasks.Count) { Write-Output (Get-Summary); exit 0 }
        $mark = @{ todo = '[ ]'; doing = '[>]'; done = '[x]' }
        foreach ($n in ($tasks.Keys | Sort-Object)) { Write-Output "$n $($mark[$tasks[$n].status]) $($tasks[$n].text)" }
        exit 0
    }
    'add' {
        if (-not $params.Count) { Stop-With 'add needs at least one step: hc-task add "Write the migration".' }
        $next = if ($tasks.Count) { ($tasks.Keys | Measure-Object -Maximum).Maximum + 1 } else { 1 }
        foreach ($text in $params) {
            $clean = ($text -replace '\s+', ' ').Trim()
            if (-not $clean) { continue }
            if ($clean.Length -gt 160) { $clean = $clean.Substring(0, 157) + '...' }
            $tasks[$next] = @{ status = 'todo'; text = $clean }
            $labels += "task.$next=todo|$clean"
            $next++
        }
    }
    { $_ -in @('doing', 'done', 'todo') } {
        foreach ($n in (Get-Numbers $params)) {
            $tasks[$n].status = $command
            $labels += "task.$n=$command|$($tasks[$n].text)"
        }
    }
    'rm' {
        foreach ($n in (Get-Numbers $params)) { $tasks.Remove($n); $labels += "task.$n=" }
    }
    'clear' {
        foreach ($n in @($tasks.Keys)) { $labels += "task.$n=" }
        $tasks.Clear()
    }
    default { Stop-With "unknown command '$command'. See hc-task --help." }
}

if ($labels.Count) {
    $r = Invoke-Hc (@('label', '--json', $address) + $labels)
    if ($r.code -ne 0) { Stop-With "could not save the list: $($r.err)$($r.out)" }
}
Write-Output (Get-Summary)
