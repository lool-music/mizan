# Meezan ميزان – desktop

Live sound measurement and tuning, Arabic / English. The measurement app is in `app/` (the same code as the web version); `main.js` and `preload.js` are the desktop shell (Electron).

## Install / التثبيت

**Windows**
- `Meezan-…-win-x64.exe` (installer) or `…-portable.exe` (runs without installing).
- The file is not signed, so Windows SmartScreen may warn: click **More info → Run anyway**.
- الملف غير موقّع، فقد يظهر تحذير SmartScreen: اضغط **More info** ثم **Run anyway**.

**macOS**
- Open `Meezan-…-mac-universal.dmg` and drag Meezan to Applications.
- First time: right-click Meezan → **Open** → **Open** (the app is not notarised by Apple). Allow the microphone when asked.
- أول مرة: زر الفأرة الأيمن على ميزان ← **فتح** ← **فتح**، ثم اسمح بالميكروفون.

**Linux**
- `chmod +x Meezan-…-linux-x86_64.AppImage` then run it. Some distributions need `libfuse2`.

## Audio interface / كرت الصوت
- Set the interface to **48 kHz** in the system sound settings.
- Reference on input 1, measurement mic on input 2 (change in *Hardware profile*).
- Windows uses WASAPI (Chromium has no ASIO); the delay finder compensates the system latency.
- Projects are saved in a file: *File → Show data folder*.

## Build / البناء
```
npm ci
npm run dist:linux   # or dist:win / dist:mac (macOS builds need a Mac or GitHub Actions)
```
To update the app files from the web version: `./sync-app.sh ../meezan`.
GitHub Actions: *Actions → Build Meezan → Run workflow* builds all three; a tag `v*` also creates a Release.
