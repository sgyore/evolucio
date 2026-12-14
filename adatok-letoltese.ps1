<#
  Kontinensvándorlás – adatletöltő szkript (Windows PowerShell 5.1+)

  Letölti és helyi fájlokba menti:
    1. a programkönyvtárakat (Three.js, Leaflet)            -> lib\
    2. a szárazföldek/partvonalak rekonstrukcióját           -> data\land\
       (GPlates Web Service, MERDITH2021 modell, 5 millió évenként)
    3. a mai országhatárokat, a lemezekkel visszamozgatva    -> data\borders\
       (Natural Earth 1:110m, pontonként rekonstruálva GPlates-szel)
    4. az ősmaradvány-lelőhelyeket korszakonként             -> data\fossils\
       (Paleobiology Database, a korabeli helyük GPlates/MERDITH2021-gyel)

  Használat (a mappában, PowerShellben):
    powershell -ExecutionPolicy Bypass -File .\adatok-letoltese.ps1
  Csak egy részt újratölteni:
    ... -File .\adatok-letoltese.ps1 -Csak land          (land | borders | fossils | lib)
  Meglévő fájlok újratöltése:  -Ujra
#>
param(
  [ValidateSet('mind','lib','land','borders','fossils')][string]$Csak = 'mind',
  [int]$Lepes = 5,
  [int]$MaxKor = 550,
  [string]$Modell = 'MERDITH2021',
  [switch]$Ujra
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Threading.Thread]::CurrentThread.CurrentCulture = [Globalization.CultureInfo]::InvariantCulture
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.Web

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$GWS = 'https://gws.gplates.org'
$PBDB = 'https://paleobiodb.org/data1.2'
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Write-Info($msg) { Write-Host ("[{0}] {1}" -f (Get-Date -Format 'HH:mm:ss'), $msg) }
function Save-Text($path, $text) {
  $dir = Split-Path -Parent $path
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
  [IO.File]::WriteAllText($path, $text, $Utf8)
}
function Invoke-Retry([scriptblock]$Action, [string]$What) {
  for ($i = 1; $i -le 5; $i++) {
    try { return & $Action }
    catch {
      Write-Info "  Hiba ($What), $i. próbálkozás: $($_.Exception.Message)"
      Start-Sleep -Seconds (3 * $i)
    }
  }
  throw "Nem sikerült: $What"
}
function Get-Text($url) {
  Invoke-Retry { (Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 300).Content } $url
}
function JsStr($s) { if ($null -eq $s) { return '""' } '"' + [System.Web.HttpUtility]::JavaScriptStringEncode([string]$s) + '"' }
function R2($x) { [Math]::Round([double]$x, 2) }

# GPlates: sok pont visszaforgatása egy adott korra. Visszaadja a [lng,lat] párokat (vagy $null, ha az adott korban nem létezett).
function Get-ReconstructedPoints([double[]]$lngs, [double[]]$lats, [int]$time) {
  $out = New-Object 'System.Collections.Generic.List[object]'
  $chunk = 4000
  for ($start = 0; $start -lt $lngs.Length; $start += $chunk) {
    $end = [Math]::Min($start + $chunk, $lngs.Length) - 1
    $sb = New-Object System.Text.StringBuilder
    for ($k = $start; $k -le $end; $k++) {
      if ($k -gt $start) { [void]$sb.Append(',') }
      [void]$sb.Append($lngs[$k].ToString('0.####')).Append(',').Append($lats[$k].ToString('0.####'))
    }
    $body = @{ points = $sb.ToString(); time = "$time"; model = $Modell }
    $res = Invoke-Retry { Invoke-RestMethod -Method Post "$GWS/reconstruct/reconstruct_points/" -Body $body -TimeoutSec 300 } "pontok $time Ma"
    $coords = $res.coordinates
    if ($coords.Count -ne ($end - $start + 1)) { throw "Váratlan válasz a pontrekonstrukciónál ($time Ma)" }
    foreach ($c in $coords) {
      if ([Math]::Abs([double]$c[0]) -gt 400) { $out.Add($null) } else { $out.Add(@([double]$c[0], [double]$c[1])) }
    }
  }
  return ,$out
}

$Steps = @(); for ($t = 0; $t -le $MaxKor; $t += $Lepes) { $Steps += $t }
function StepName($t) { 't{0:000}' -f $t }

# ---------------------------------------------------------------- 1. könyvtárak
if ($Csak -in 'mind', 'lib') {
  Write-Info 'Programkönyvtárak letöltése...'
  $libs = [ordered]@{
    'three.min.js'                 = 'https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js'
    'OrbitControls.js'             = 'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/controls/OrbitControls.js'
    'leaflet.js'                   = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'
    'leaflet.css'                  = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'
    'leaflet.markercluster.js'     = 'https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js'
    'MarkerCluster.css'            = 'https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/MarkerCluster.css'
  }
  foreach ($name in $libs.Keys) {
    $dest = Join-Path $Root "lib\$name"
    if ((Test-Path $dest) -and -not $Ujra) { continue }
    Save-Text $dest (Get-Text $libs[$name])
    Write-Info "  lib\$name"
  }
}

# ---------------------------------------------------------------- 2. szárazföldek
if ($Csak -in 'mind', 'land') {
  Write-Info "Szárazföldek letöltése ($Modell, 0–$MaxKor millió év, $Lepes millió évenként)..."
  foreach ($t in $Steps) {
    $dest = Join-Path $Root ("data\land\{0}.js" -f (StepName $t))
    if ((Test-Path $dest) -and -not $Ujra) { continue }
    $json = Get-Text "$GWS/reconstruct/coastlines_low/?time=$t&model=$Modell"
    # tulajdonságok törlése, koordináták kerekítése 2 tizedesre (kb. 1 km) a kisebb fájlméretért
    $json = [regex]::Replace($json, '"properties":\s*\{[^{}]*\}', '"properties":{}')
    $json = [regex]::Replace($json, '(-?\d+\.\d\d)\d+', '$1')
    $json = $json -replace ', ', ','
    Save-Text $dest ("PALEO.addLand($t," + $json + ");")
    Write-Info ("  {0} millió év  ({1:N0} kB)" -f $t, ($json.Length / 1KB))
  }
}

# ---------------------------------------------------------------- 3. mai országhatárok, visszamozgatva
if ($Csak -in 'mind', 'borders') {
  Write-Info 'Mai országhatárok (Natural Earth) letöltése és visszamozgatása...'
  $ne = Get-Text 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson' | ConvertFrom-Json
  # gyűrűk kigyűjtése: minden gyűrű egy pontlista, a magyar határ külön jelölve
  $rings = New-Object 'System.Collections.Generic.List[object]'
  foreach ($f in $ne.features) {
    $hu = [int]($f.properties.ADM0_A3 -eq 'HUN')
    if ($f.geometry.type -eq 'Polygon') { $polys = @(, $f.geometry.coordinates) } else { $polys = @($f.geometry.coordinates) }
    foreach ($poly in $polys) { foreach ($ring in $poly) { $rings.Add(@($hu, $ring)) } }
  }
  $lngs = New-Object 'System.Collections.Generic.List[double]'; $lats = New-Object 'System.Collections.Generic.List[double]'
  foreach ($r in $rings) { foreach ($p in $r[1]) { $lngs.Add([double]$p[0]); $lats.Add([double]$p[1]) } }
  Write-Info "  $($rings.Count) határvonal, $($lngs.Count) pont"
  $lngArr = $lngs.ToArray(); $latArr = $lats.ToArray()
  foreach ($t in $Steps) {
    $dest = Join-Path $Root ("data\borders\{0}.js" -f (StepName $t))
    if ((Test-Path $dest) -and -not $Ujra) { continue }
    if ($t -eq 0) {
      $pts = New-Object 'System.Collections.Generic.List[object]'
      for ($k = 0; $k -lt $lngArr.Length; $k++) { $pts.Add(@($lngArr[$k], $latArr[$k])) }
    } else { $pts = Get-ReconstructedPoints $lngArr $latArr $t }
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append("PALEO.addBorders($t,[")
    $idx = 0; $first = $true
    foreach ($r in $rings) {
      if (-not $first) { [void]$sb.Append(',') }; $first = $false
      [void]$sb.Append('[').Append($r[0]).Append(',[')
      $n = $r[1].Count
      for ($k = 0; $k -lt $n; $k++) {
        if ($k -gt 0) { [void]$sb.Append(',') }
        $p = $pts[$idx + $k]
        if ($null -eq $p) { [void]$sb.Append('null,null') }
        else { [void]$sb.Append((R2 $p[0])).Append(',').Append((R2 $p[1])) }
      }
      [void]$sb.Append(']]')
      $idx += $n
    }
    [void]$sb.Append(']);')
    Save-Text $dest $sb.ToString()
    Write-Info "  $t millió év"
  }
}

# ---------------------------------------------------------------- 4. ősmaradvány-lelőhelyek
if ($Csak -in 'mind', 'fossils') {
  Write-Info 'Ősmaradvány-lelőhelyek letöltése (Paleobiology Database)...'
  # bit, kulcs, PBDB taxonnév (^ = kivéve)
  $groups = @(
    @(0,  'dino',   'Dinosauria^Aves'),
    @(1,  'bird',   'Aves'),
    @(2,  'rept',   'Reptilia^Dinosauria^Aves'),
    @(3,  'amph',   'Amphibia'),
    @(4,  'mamm',   'Mammalia'),
    @(5,  'homi',   'Hominini'),
    @(6,  'fish',   'Actinopterygii,Chondrichthyes,Placodermi,Acanthodii,Sarcopterygii^Tetrapoda'),
    @(7,  'plant',  'Plantae'),
    @(8,  'insect', 'Insecta'),
    @(9,  'trilo',  'Trilobita'),
    @(10, 'moll',   'Mollusca'),
    @(11, 'brach',  'Brachiopoda'),
    @(12, 'coral',  'Anthozoa'),
    @(13, 'echi',   'Echinodermata'),
    @(14, 'grapt',  'Graptolithina')
  )
  $colls = @{}
  foreach ($g in $groups) {
    $bit = [int]$g[0]; $name = $g[2]; $offset = 0; $page = 10000; $got = 0
    do {
      $url = "$PBDB/colls/list.json?base_name=$name&max_ma=$($MaxKor + 3)&show=loc,strat&limit=$page&offset=$offset"
      $res = Invoke-Retry { Invoke-RestMethod $url -TimeoutSec 600 } "PBDB $name"
      foreach ($c in $res.records) {
        $id = [int]($c.oid -replace '\D', '')
        $e = $colls[$id]
        if ($null -eq $e) {
          if ($null -eq $c.lng -or $null -eq $c.lat) { continue }
          $int = $c.oei; if ($c.oli) { $int = "$($c.oei)–$($c.oli)" }
          $e = [pscustomobject]@{ id = $id; nam = $c.nam; lng = [double]$c.lng; lat = [double]$c.lat; eag = [double]$c.eag; lag = [double]$c.lag
                                  int = $int; sfm = $c.sfm; cc = $c.cc2; noc = [int]$c.noc; mask = 0 }
          $colls[$id] = $e
        }
        $e.mask = $e.mask -bor (1 -shl $bit)
      }
      $n = @($res.records).Count; $got += $n; $offset += $page
    } while ($n -eq $page)
    Write-Info ("  {0,-7} {1,6} lelőhely" -f $g[1], $got)
  }
  Write-Info "  Összesen $($colls.Count) különböző lelőhely"

  # korszakok (ICS 2023) – a fájlok korszakonként készülnek
  $periods = @(
    @('negyedidoszak', 0, 2.58), @('neogen', 2.58, 23.03), @('paleogen', 23.03, 66), @('kreta', 66, 145),
    @('jura', 145, 201.4), @('triasz', 201.4, 251.9), @('perm', 251.9, 298.9), @('karbon', 298.9, 358.9),
    @('devon', 358.9, 419.2), @('szilur', 419.2, 443.8), @('ordovicium', 443.8, 485.4),
    @('kambrium', 485.4, 538.8), @('ediakara', 538.8, 10000)
  )
  function PeriodOf([double]$age) { foreach ($p in $periods) { if ($age -ge $p[1] -and $age -lt $p[2]) { return $p[0] } }; return 'ediakara' }

  # minden lelőhely a középső korához legközelebbi időlépéshez kerül
  $byStep = @{}
  foreach ($e in $colls.Values) {
    $mid = ($e.eag + $e.lag) / 2
    $s = [int]([Math]::Round($mid / $Lepes) * $Lepes)
    if ($s -gt $MaxKor) { continue }
    if (-not $byStep.ContainsKey($s)) { $byStep[$s] = New-Object 'System.Collections.Generic.List[object]' }
    $byStep[$s].Add($e)
  }

  $files = @{}; $index = New-Object System.Text.StringBuilder; $dropped = 0
  [void]$index.Append('PALEO.fossilIndex={')
  foreach ($t in $Steps) {
    $list = $byStep[$t]; if ($null -eq $list) { continue }
    Write-Info "  $t millió év: $($list.Count) lelőhely korabeli helyének kiszámítása..."
    # azonos helyek összevonása a lekérdezéshez
    $keys = @{}; $ul = New-Object 'System.Collections.Generic.List[double]'; $ut = New-Object 'System.Collections.Generic.List[double]'
    foreach ($e in $list) { $k = '{0:0.00},{1:0.00}' -f $e.lng, $e.lat; if (-not $keys.ContainsKey($k)) { $keys[$k] = $ul.Count; $ul.Add((R2 $e.lng)); $ut.Add((R2 $e.lat)) } }
    if ($t -eq 0) { $rec = New-Object 'System.Collections.Generic.List[object]'; for ($k = 0; $k -lt $ul.Count; $k++) { $rec.Add(@($ul[$k], $ut[$k])) } }
    else { $rec = Get-ReconstructedPoints $ul.ToArray() $ut.ToArray() $t }
    $pname = PeriodOf $t
    if (-not $files.ContainsKey($pname)) { $files[$pname] = New-Object System.Text.StringBuilder }
    $sb = $files[$pname]
    [void]$sb.Append("PALEO.addFossils($t,[")
    $first = $true; $cnt = 0
    foreach ($e in ($list | Sort-Object id)) {
      $p = $rec[$keys['{0:0.00},{1:0.00}' -f $e.lng, $e.lat]]
      if ($null -eq $p) { $dropped++; continue }
      if (-not $first) { [void]$sb.Append(',') }; $first = $false; $cnt++
      [void]$sb.Append('[').Append($e.id).Append(',').Append((JsStr $e.nam)).Append(',').Append((R2 $p[0])).Append(',').Append((R2 $p[1])).Append(',')
      [void]$sb.Append([Math]::Round($e.eag, 3)).Append(',').Append([Math]::Round($e.lag, 3)).Append(',').Append($e.mask).Append(',')
      [void]$sb.Append((JsStr $e.int)).Append(',').Append((JsStr $e.sfm)).Append(',').Append((JsStr $e.cc)).Append(',').Append($e.noc).Append(',')
      [void]$sb.Append((R2 $e.lng)).Append(',').Append((R2 $e.lat)).Append(']')
    }
    [void]$sb.Append("]);`n")
    [void]$index.Append("$($t):['$pname',$cnt],")
  }
  [void]$index.Append('};')
  $old = Join-Path $Root 'data\fossils'; if (Test-Path $old) { Remove-Item -Recurse -Force $old }
  foreach ($k in $files.Keys) { Save-Text (Join-Path $Root "data\fossils\$k.js") $files[$k].ToString() }
  $stamp = Get-Date -Format 'yyyy-MM-dd'
  Save-Text (Join-Path $Root 'data\fossils\index.js') ($index.ToString() + "`nPALEO.fossilDate='$stamp';PALEO.fossilTotal=$($colls.Count - $dropped);")
  Write-Info "  Kész. ($dropped lelőhelynek nem volt korabeli helye a modellben, ezek kimaradtak.)"
}

Write-Info 'Minden kész. Nyisd meg az index.html fájlt.'
