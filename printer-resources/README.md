# Printer Resources

These files configure Windows and your Epson printer for blotter art.

## Blotter-7.5in.ps1

PowerShell script that registers a custom **7.5" × 7.5" paper size** named "Blotter Sheet 7.5" with Windows, and confirms it's available on any installed Epson printers.

Once installed, this paper size appears in every Windows app's print dialog → Properties → Paper Size dropdown. No more cropping/rotating Letter-size workarounds.

### Install

1. **Right-click** `Blotter-7.5in.ps1` → **Run with PowerShell** (must be admin)
2. If PowerShell execution policy blocks it, open an elevated PowerShell and run:
   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass -Force
   .\Blotter-7.5in.ps1
   ```

### Remove

```powershell
.\Blotter-7.5in.ps1 -Remove
```

### Manual fallback

If both scripts fail, add the form manually:

1. Press `Win + R`, type `control printers`, press Enter
2. Click any printer once, then click **Print server properties** in the toolbar
3. On the **Forms** tab, check "Create a new form"
4. Name: `Blotter Sheet 7.5`
5. Width: `7.50 in`, Height: `7.50 in`
6. Click **Save Form**, then OK

The form is now available system-wide.

## Why this matters

The Epson ET-8550 driver doesn't ship with a 7.5"×7.5" paper preset. Without this form:

- Letter (8.5×11) → wastes a lot of paper, requires cropping
- A4 → close but not square
- Custom size → must be re-entered every print job

With this form:

- Pick "Blotter Sheet 7.5" once → driver remembers
- Pair with the saved "Blotter Art - ET-8550" preset (created via the app's Setup Wizard) → one-click full configuration
