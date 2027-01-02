$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$WebRoot = Join-Path $Root "apps\control-panel\public"
$IndexFile = Join-Path $WebRoot "index.html"
$RequiredAssets = @("control-panel.css", "cgn-neon.css", "control-panel.js", "cgnforce-mark.svg", "cgnforce-wordmark.svg", "cgnforce-icon-256.png", "manifest.webmanifest", "sw.js")
if (-not (Test-Path $IndexFile)) { throw "Control Deck entry point is missing: $IndexFile" }
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { throw "Python 3.10+ is required to generate the branded app icon." }
python -m pip install --user --disable-pip-version-check Pillow==11.3.0
if ($LASTEXITCODE -ne 0) { throw "Pillow installation failed; cannot generate Android launcher icon." }
python (Join-Path $PSScriptRoot "generate-brand-assets.py")
if ($LASTEXITCODE -ne 0) { throw "CGNForce neon-cat icon generation failed." }
foreach ($Asset in $RequiredAssets) {
  if (-not (Test-Path (Join-Path $WebRoot $Asset))) { throw "Required mobile web asset is missing: $Asset" }
}
$IndexHtml = Get-Content $IndexFile -Raw
foreach ($AssetUrl in @("./control-panel.css", "./cgn-neon.css", "./control-panel.js", "./cgnforce-mark.svg", "./cgnforce-wordmark.svg", "./manifest.webmanifest", "./cgnforce-icon-256.png", "./workflow-architecture.jpg")) {
  if (-not $IndexHtml.Contains($AssetUrl)) { throw "Control Deck references a missing packaged asset URL: $AssetUrl" }
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20+ is required." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm was not found." }
if (-not (Get-Command java -ErrorAction SilentlyContinue)) { throw "Install JDK 21 and set JAVA_HOME." }
if (-not ($env:ANDROID_HOME -or $env:ANDROID_SDK_ROOT)) { throw "Install Android SDK and set ANDROID_HOME or ANDROID_SDK_ROOT." }
if ([string]::IsNullOrWhiteSpace($env:ANDROID_HOME) -and $env:ANDROID_SDK_ROOT) { $env:ANDROID_HOME = $env:ANDROID_SDK_ROOT }
npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "Root workspace npm ci failed." }
$Stage = Join-Path $Root "apps\control-panel\public\baemoo-ai"
$Android = Join-Path $Root "android"
$Output = Join-Path $Root "dist\mobile"
try {
  npm install --no-save --no-package-lock --no-audit --no-fund @capacitor/cli@7 @capacitor/core@7 @capacitor/android@7 @capacitor/browser@7
  if ($LASTEXITCODE -ne 0) { throw "Capacitor dependency installation failed." }
  if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
  New-Item -ItemType Directory -Path $Stage -Force | Out-Null
  Copy-Item (Join-Path $Root "apps\baemoo-ai\public\*") $Stage -Recurse -Force
  $CapacitorConfig = Get-Content (Join-Path $Root "capacitor.config.json") -Raw | ConvertFrom-Json
  if ($CapacitorConfig.appId -ne "com.masterofcgn.cgnforce") { throw "Unexpected Android application ID." }
  if ($CapacitorConfig.server.hostname -ne "localhost" -or $CapacitorConfig.server.androidScheme -ne "https") { throw "Android Capacitor origin must use HTTPS on localhost." }
  if ($CapacitorConfig.android.allowMixedContent) { throw "Android mixed-content access must remain disabled." }
  $WebRoot = Join-Path $Root $CapacitorConfig.webDir
  if (-not (Test-Path (Join-Path $WebRoot "index.html")) -or -not (Test-Path (Join-Path $WebRoot "baemoo-ai\index.html"))) { throw "Android Control Deck or BaeMoo web assets are missing." }
  if (-not (Test-Path $Android)) {
    npx cap add android
    if ($LASTEXITCODE -ne 0) { throw "Capacitor could not generate Android project." }
  }
  npx cap sync android
  if ($LASTEXITCODE -ne 0) { throw "Capacitor Android sync failed." }
  $MainActivity = Get-ChildItem (Join-Path $Android "app\src\main\java") -Filter "MainActivity.java" -Recurse -File | Select-Object -First 1
  if (-not $MainActivity) { throw "Capacitor MainActivity.java was not generated." }
  $Java = Get-Content $MainActivity.FullName -Raw
  if ($Java -notmatch "FLAG_SECURE") {
    if ($Java -notmatch "public class MainActivity extends BridgeActivity") { throw "Unexpected Capacitor MainActivity template; refusing unsafe screen-protection patch." }
    $Java = $Java.Replace("import com.getcapacitor.BridgeActivity;", "import android.os.Bundle;" + [Environment]::NewLine + "import android.view.WindowManager;" + [Environment]::NewLine + "import com.getcapacitor.BridgeActivity;")
    $Java = $Java.Replace("public class MainActivity extends BridgeActivity {", "public class MainActivity extends BridgeActivity {" + [Environment]::NewLine + "    @Override" + [Environment]::NewLine + "    public void onCreate(Bundle savedInstanceState) {" + [Environment]::NewLine + "        super.onCreate(savedInstanceState);" + [Environment]::NewLine + "        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);" + [Environment]::NewLine + "    }")
    Set-Content -Path $MainActivity.FullName -Value $Java -Encoding utf8
  }
  if ((Get-Content $MainActivity.FullName -Raw) -notmatch "FLAG_SECURE") { throw "Android screenshot protection was not applied." }
  $VersionMatch = [regex]::Match((Get-Content $IndexFile -Raw), '<meta name="application-version" content="([0-9]+\.[0-9]+\.[0-9]+)"')
  if (-not $VersionMatch.Success) { throw "Application version metadata is missing or invalid." }
  $AppVersion = $VersionMatch.Groups[1].Value
  $VersionParts = $AppVersion.Split('.') | ForEach-Object { [int]$_ }
  $VersionCode = ($VersionParts[0] * 10000) + ($VersionParts[1] * 100) + $VersionParts[2]
  $GradleFile = Join-Path $Android "app\build.gradle"
  $Gradle = Get-Content $GradleFile -Raw
  $Gradle = [regex]::Replace($Gradle, 'versionCode\s+\d+', "versionCode $VersionCode", 1)
  $Gradle = [regex]::Replace($Gradle, 'versionName\s+.*', "versionName " + [char]34 + $AppVersion + [char]34, 1)
  if ($Gradle -notmatch "versionCode $VersionCode") { throw "Could not apply Android versionCode." }
  Set-Content -Path $GradleFile -Value $Gradle -Encoding utf8
  $IconPath = Join-Path $Root "desktop-app\assets\cgnforce-icon-256.png"
  if (-not (Test-Path $IconPath)) { throw "CGNForce launcher icon is missing: $IconPath" }
  Add-Type -AssemblyName System.Drawing
  $SourceIcon = [System.Drawing.Image]::FromFile($IconPath)
  try {
    $DensitySizes = @{ "mipmap-mdpi" = 48; "mipmap-hdpi" = 72; "mipmap-xhdpi" = 96; "mipmap-xxhdpi" = 144; "mipmap-xxxhdpi" = 192 }
    foreach ($Density in $DensitySizes.Keys) {
      $ResourceDir = Join-Path $Android ("app\src\main\res\" + $Density)
      New-Item -ItemType Directory -Path $ResourceDir -Force | Out-Null
      $Size = [int]$DensitySizes[$Density]
      $Bitmap = [System.Drawing.Bitmap]::new($Size, $Size)
      try {
        $Graphics = [System.Drawing.Graphics]::FromImage($Bitmap)
        try {
          $Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
          $Graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
          $Graphics.DrawImage($SourceIcon, 0, 0, $Size, $Size)
        } finally { $Graphics.Dispose() }
        $Bitmap.Save((Join-Path $ResourceDir "ic_launcher.png"), [System.Drawing.Imaging.ImageFormat]::Png)
        $Bitmap.Save((Join-Path $ResourceDir "ic_launcher_round.png"), [System.Drawing.Imaging.ImageFormat]::Png)
      } finally { $Bitmap.Dispose() }
    }
  } finally { $SourceIcon.Dispose() }
  Remove-Item $Stage -Recurse -Force
  Push-Location $Android
  try {
    .\gradlew.bat assembleDebug
    if ($LASTEXITCODE -ne 0) { throw "Gradle assembleDebug failed. Check Android SDK and JDK compatibility." }
  } finally { Pop-Location }
  New-Item -ItemType Directory -Path $Output -Force | Out-Null
  $Apk = Join-Path $Android "app\build\outputs\apk\debug\app-debug.apk"
  if (-not (Test-Path $Apk)) { throw "Gradle completed without app-debug.apk." }
  Copy-Item $Apk (Join-Path $Output "CGNForce-AI-FinallyCore-debug.apk") -Force
  Write-Host "BUILD SUCCESS: $(Join-Path $Output 'CGNForce-AI-FinallyCore-debug.apk')"
} finally {
  if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
}
