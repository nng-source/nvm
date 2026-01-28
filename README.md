# Mod-uli Chrome Extension

A Chrome extension that allows you to customize the aesthetics of the Populi website with multiple theme options, presets, and media customization.

## Features

- **Theme Presets**: Light, Dark, Blue, and Green themes
- **Color Customization**: Customize header, background, text, accents, buttons, dropdowns, and more
- **Typography**: Change font family, header font, and font size
- **Layout Controls**: Adjust border radius and spacing
- **Background Media**: Upload background images/GIFs and background music
- **Click Sound Effects**: Add custom click sounds with configurable cooldown
- **Custom Presets**: Save and load custom presets with all settings
- **Logo Replacement**: Replace the Populi logo with a custom image
- **Custom Cursor**: Upload custom cursor images for normal and clicking states
- **Directory Page Images**: Add custom images to directory and links pages

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in the top right)
3. Click "Load unpacked"
4. Select the extension folder
5. The extension should now be installed!

## Usage

1. Navigate to any Populi website (populi.co or populiweb.com)
2. Click the extension icon in your Chrome toolbar
3. Use the **Main** tab to:
   - Cycle through theme presets
   - Load, save, or delete custom presets
4. Use the **Advanced** tab to:
   - Customize colors, fonts, and layout
   - Upload background images/GIFs
   - Upload background music
   - Upload click sound effects
   - Replace the logo
   - Customize cursor images
   - Configure directory page images

## File Structure

- `manifest.json` - Extension configuration
- `content.js` - Main script that applies styles and handles media
- `popup.html` - Extension popup interface
- `popup.css` - Popup styling
- `popup.js` - Popup functionality and preset management
- `background.js` - Background service worker for IndexedDB media storage
- `moduli_logo.png` - Extension icon

## Notes

- Settings are synced across your Chrome browsers if you're signed in
- Media files (images, music, sounds) are stored locally using IndexedDB
- The extension only works on Populi domains (populi.co and populiweb.com)
- Custom presets include all settings including media files
