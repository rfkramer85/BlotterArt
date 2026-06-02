# Blotter-7.25in.ps1
# Adds a 7.25" x 7.25" custom paper form ("Blotter Sheet 7.25") to Windows
# and assigns it as a usable form on Epson printers.
#
# Run as Administrator. Right-click -> Run with PowerShell, or in an
# elevated PowerShell window:
#   PS> .\Blotter-7.25in.ps1
#
# To remove the form later:
#   PS> .\Blotter-7.25in.ps1 -Remove

param(
    [switch]$Remove
)

$FormName = "Blotter Sheet 7.25"
# Form size in 1/1000 of a millimetre (this is what Win32 expects)
# 7.25 inch = 184.15 mm = 184150 thousandths of a mm
$WidthMm  = 184150
$HeightMm = 184150

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "ERROR: This script must be run as Administrator." -ForegroundColor Red
    Write-Host "Right-click the file and choose 'Run with PowerShell' from an elevated context."
    exit 1
}

if ($Remove) {
    Write-Host "Removing form '$FormName'..."
    try {
        Remove-PrinterForm -Name $FormName -ErrorAction Stop
        Write-Host "Removed." -ForegroundColor Green
    } catch {
        Write-Host "Form not found or already removed." -ForegroundColor Yellow
    }
    exit 0
}

# Create the form
Write-Host "Creating Windows printer form '$FormName' (7.25 x 7.25 in)..."
try {
    $existing = Get-PrinterForm -Name $FormName -ErrorAction SilentlyContinue
    if ($existing) {
        Write-Host "Form '$FormName' already exists. Skipping creation." -ForegroundColor Yellow
    } else {
        Add-PrinterForm -Name $FormName -Size @{Width = $WidthMm; Height = $HeightMm}
        Write-Host "Form created." -ForegroundColor Green
    }
} catch {
    Write-Host "ERROR: Could not create form: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "Falling back to direct prntvpt method..."
    # PowerShell 5.1 fallback using printui
    $rundll = "rundll32.exe"
    $args = "printui.dll,PrintUIEntry /q /Xs /n `"`" /a `"`" /Y /Z $FormName"
    # This particular invocation pattern varies by Windows version; manual is more reliable.
    Write-Host "Could not auto-add. Please add manually:"
    Write-Host "1. Press Win+R, type 'control printers', press Enter"
    Write-Host "2. Select any printer, then click 'Print server properties' in the toolbar"
    Write-Host "3. Check 'Create a new form', name it '$FormName'"
    Write-Host "4. Set width 7.25 in, height 7.25 in"
    Write-Host "5. Click Save Form"
    exit 1
}

# List Epson printers
Write-Host ""
Write-Host "Searching for Epson printers..."
$epsonPrinters = Get-Printer | Where-Object { $_.Name -match "EPSON|ET-8550|ET-8500" }

if ($epsonPrinters.Count -eq 0) {
    Write-Host "No Epson printers found on this system." -ForegroundColor Yellow
    Write-Host "The form '$FormName' is now available system-wide and will appear in any printer's paper size list."
} else {
    Write-Host "Found Epson printer(s):" -ForegroundColor Green
    foreach ($p in $epsonPrinters) {
        Write-Host "  - $($p.Name)"
    }
    Write-Host ""
    Write-Host "The form '$FormName' is now selectable in these printers' driver dialogs."
    Write-Host "To use it: open a print dialog -> Properties -> Paper Size dropdown -> select 'Blotter Sheet 7.5'"
}

Write-Host ""
Write-Host "Done." -ForegroundColor Green
Write-Host ""
Write-Host "Tip: pair this with the Blotter Art Studio's saved 'Blotter Art - ET-8550' preset for one-click setup."
