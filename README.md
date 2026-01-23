# Mod-uli Chrome Extension

A Chrome extension that allows you to customize the aesthetics of the Populi website with multiple theme options and customization settings.

## Features

- **Theme Presets**: Choose from Default, Dark, Light, Blue, or Green themes
- **Color Customization**: Customize header background, header text, page background, text color, and accent colors
- **Typography Options**: Change font family and font size
- **Layout Controls**: Adjust border radius and spacing
- **Easy Reset**: Reset individual settings or all settings at once

## Installation

### Step 1: Generate Icons (Optional but Recommended)

1. Open `generate-icons.html` in your web browser
2. Click "Download All Icons" button
3. Save the three PNG files (icon16.png, icon48.png, icon128.png) to the extension folder

**Note:** The extension will work without icons, but Chrome will show a default icon. If you want custom icons, use the generator above.

### Step 2: Load the Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in the top right)
3. Click "Load unpacked"
4. Select the extension folder
5. The extension should now be installed!

## Usage

1. Navigate to any Populi website (populi.co or populiweb.com)
2. Click the extension icon in your Chrome toolbar
3. Use the menu to customize:
   - Select a theme preset
   - Adjust colors using the color pickers
   - Change typography settings
   - Modify layout spacing and border radius
4. Changes are applied immediately
5. Use "Reset" buttons to revert individual settings or "Reset All Settings" to start fresh

## File Structure

- `manifest.json` - Extension configuration
- `content.js` - Script that applies styles to Populi pages
- `content.css` - Additional CSS styles
- `popup.html` - Extension popup interface
- `popup.css` - Popup styling
- `popup.js` - Popup functionality
- `background.js` - Background service worker
- `icon16.png`, `icon48.png`, `icon128.png` - Extension icons

## Notes

- You'll need to create icon files (icon16.png, icon48.png, icon128.png) or the extension will show default icons
- Settings are synced across your Chrome browsers if you're signed in
- The extension only works on Populi domains (populi.co and populiweb.com)
