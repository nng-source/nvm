// Popup script for Mod-uli
// Media stored in IndexedDB (background) - no 10MB chrome.storage limit

const MODULI_STORES = { IMAGES: 'images', MUSIC: 'music', CLICK_SOUNDS: 'clickSounds', PRESET_MEDIA: 'presetMedia' };

function isPopuliTabUrl(url) {
  const u = (url || '').toLowerCase();
  return u.includes('populi.co') || u.includes('populiweb.com');
}

function sendToPopuliTab(message, callback) {
  chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
    if (!tabs || !tabs[0]) {
      if (typeof callback === 'function') callback(false);
      return;
    }
    const tab = tabs[0];
    if (!isPopuliTabUrl(tab.url)) {
      if (typeof callback === 'function') callback(false);
      return;
    }
    chrome.tabs.sendMessage(tab.id, message, function() {
      if (chrome.runtime.lastError) {
        if (typeof callback === 'function') callback(false);
        return;
      }
      if (typeof callback === 'function') callback(true);
    });
  });
}

function moduliGetMedia(store, id, cb) {
  chrome.runtime.sendMessage({ action: 'moduli_getMedia', store, id }, function(r) {
    if (chrome.runtime.lastError) {
      cb(chrome.runtime.lastError.message || 'Connection error', null);
      return;
    }
    if (r && r.error) cb(r.error, null);
    else cb(null, r && r.item);
  });
}
function moduliPutMedia(store, item, cb) {
  chrome.runtime.sendMessage({ action: 'moduli_putMedia', store, item }, function(r) {
    if (chrome.runtime.lastError) {
      cb(chrome.runtime.lastError.message || 'Connection error');
      return;
    }
    cb(r && r.error || null);
  });
}
function moduliDeleteMedia(store, id, cb) {
  chrome.runtime.sendMessage({ action: 'moduli_deleteMedia', store, id }, function(r) {
    if (chrome.runtime.lastError) {
      cb(chrome.runtime.lastError.message || 'Connection error');
      return;
    }
    cb(r && r.error || null);
  });
}
function moduliListMedia(store, cb) {
  chrome.runtime.sendMessage({ action: 'moduli_listMedia', store }, function(r) {
    if (chrome.runtime.lastError) {
      cb(chrome.runtime.lastError.message || 'Connection error', []);
      return;
    }
    if (r && r.error) cb(r.error, []);
    else cb(null, r && r.items || []);
  });
}
function moduliGetPresetMedia(name, cb) {
  chrome.runtime.sendMessage({ action: 'moduli_getPresetMedia', presetName: name }, function(r) {
    if (chrome.runtime.lastError) {
      cb(chrome.runtime.lastError.message || 'Connection error', null);
      return;
    }
    if (r && r.error) cb(r.error, null);
    else cb(null, r && r.media || null);
  });
}
function moduliPutPresetMedia(name, media, cb) {
  chrome.runtime.sendMessage({ action: 'moduli_putPresetMedia', presetName: name, media }, function(r) {
    if (chrome.runtime.lastError) {
      cb(chrome.runtime.lastError.message || 'Connection error');
      return;
    }
    cb(r && r.error || null);
  });
}
function moduliDeletePresetMedia(name, cb) {
  chrome.runtime.sendMessage({ action: 'moduli_deletePresetMedia', presetName: name }, function(r) {
    if (chrome.runtime.lastError) {
      cb(chrome.runtime.lastError.message || 'Connection error');
      return;
    }
    cb(r && r.error || null);
  });
}
function moduliGetStorageUsage(cb) {
  chrome.runtime.sendMessage({ action: 'moduli_getStorageUsage' }, function(r) {
    if (chrome.runtime.lastError) {
      cb(chrome.runtime.lastError.message || 'Connection error', null);
      return;
    }
    if (r && r.error) cb(r.error, null);
    else cb(null, r);
  });
}

document.addEventListener('DOMContentLoaded', function() {
  // Define all available themes
  const themes = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'blue', label: 'Blue' },
    { value: 'green', label: 'Green' }
  ];

  let currentThemeIndex = 0;

  // Load saved settings
  loadSettings();
  loadPresetList();
  
  // Ensure default logo is set and add to all existing presets
  ensureDefaultLogoInPresets();

  // Preset management
  document.getElementById('savePreset').addEventListener('click', function() {
    const presetName = document.getElementById('presetName').value.trim();
    if (!presetName) {
      showStatus('Please enter a preset name');
      return;
    }
    savePreset(presetName);
  });

  document.getElementById('presetName').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
      document.getElementById('savePreset').click();
    }
  });

  document.getElementById('loadPreset').addEventListener('click', function() {
    const presetName = document.getElementById('presetSelect').value;
    if (!presetName) {
      showStatus('Please select a preset');
      return;
    }
    loadPreset(presetName);
  });

  document.getElementById('deletePreset').addEventListener('click', function() {
    const presetName = document.getElementById('presetSelect').value;
    if (!presetName) {
      showStatus('Please select a preset');
      return;
    }
    if (confirm('Are you sure you want to delete "' + presetName + '"?')) {
      deletePreset(presetName);
    }
  });

  document.getElementById('presetSelect').addEventListener('change', function() {
    const presetName = this.value;
    const deleteBtn = document.getElementById('deletePreset');
    // Show delete button only for non-default presets
    deleteBtn.style.display = presetName && !themes.some(t => t.label === presetName) ? 'inline-block' : 'none';
  });

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      const targetTab = this.dataset.tab;
      
      // Update tab buttons
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      
      // Update tab content
      document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
      });
      document.getElementById('tab-' + targetTab).classList.add('active');
    });
  });

  // Theme navigation functions
  function clearCustomSettings(callback, preserveTheme) {
    // Clear all custom color and style settings
    const settingsToClear = [
      'headerColor',
      'headerTextColor',
      'backgroundColor',
      'textColor',
      'accentColor',
      'headerTabColor',
      'courseLinkColor',
      'linkColor',
      'accountBarBackgroundColor',
      'accountBarTextColor',
      'secondaryTextColor',
      'fillInsColor',
      'buttonDropdownColor',
      'alertErrorColor',
      'fontFamily',
      'headerTextFont',
      'fontSize',
      'borderRadius',
      'spacing'
    ];
    
    chrome.storage.sync.remove(settingsToClear, function() {
      if (preserveTheme) {
        // Just update color inputs without reloading theme
        chrome.storage.sync.get([
          'headerColor', 'headerTextColor', 'backgroundColor', 'textColor',
          'accentColor', 'headerTabColor', 'courseLinkColor', 'linkColor', 'accountBarBackgroundColor',
          'accountBarTextColor', 'secondaryTextColor', 'fillInsColor', 'buttonDropdownColor', 'alertErrorColor',
          'fontFamily', 'headerTextFont', 'fontSize', 'borderRadius', 'spacing'
        ], function(result) {
          // Update color inputs
          if (result.headerColor) document.getElementById('headerColor').value = result.headerColor;
          if (result.headerTextColor) document.getElementById('headerTextColor').value = result.headerTextColor;
          if (result.backgroundColor) document.getElementById('backgroundColor').value = result.backgroundColor;
          if (result.textColor) document.getElementById('textColor').value = result.textColor;
          if (result.accentColor) document.getElementById('accentColor').value = result.accentColor;
          if (result.headerTabColor) document.getElementById('headerTabColor').value = result.headerTabColor;
          if (result.courseLinkColor) document.getElementById('courseLinkColor').value = result.courseLinkColor;
          if (result.linkColor) document.getElementById('linkColor').value = result.linkColor;
          if (result.accountBarBackgroundColor) document.getElementById('accountBarBackgroundColor').value = result.accountBarBackgroundColor;
          if (result.accountBarTextColor) document.getElementById('accountBarTextColor').value = result.accountBarTextColor;
          if (result.secondaryTextColor) document.getElementById('secondaryTextColor').value = result.secondaryTextColor;
          if (result.fillInsColor) document.getElementById('fillInsColor').value = result.fillInsColor;
          if (result.buttonDropdownColor) document.getElementById('buttonDropdownColor').value = result.buttonDropdownColor;
          if (result.alertErrorColor) document.getElementById('alertErrorColor').value = result.alertErrorColor;
          if (result.fontFamily) document.getElementById('fontFamily').value = result.fontFamily;
          if (result.fontSize) {
            document.getElementById('fontSize').value = result.fontSize;
            document.getElementById('fontSizeValue').textContent = result.fontSize + 'px';
          }
          if (result.borderRadius !== undefined) {
            document.getElementById('borderRadius').value = result.borderRadius;
            document.getElementById('borderRadiusValue').textContent = result.borderRadius + 'px';
          }
          if (result.spacing !== undefined) {
            document.getElementById('spacing').value = result.spacing;
            document.getElementById('spacingValue').textContent = result.spacing + 'px';
          }
          if (callback) callback();
        });
      } else {
        // Reload all settings including theme
        loadSettings();
        if (callback) callback();
      }
    });
  }

  function updateThemeDisplay(index) {
    currentThemeIndex = index;
    const theme = themes[index];
    const themeDisplay = document.getElementById('themeCurrent');
    themeDisplay.textContent = theme.label;
    themeDisplay.dataset.theme = theme.value || 'light';
    
    // Save theme first, then clear custom settings (preserve theme during clear)
    saveSetting('theme', theme.value);
    
    // Clear background image, music, click sound, directory image, and logo image when switching to default presets
    // For default presets, explicitly disable music
    chrome.storage.local.remove(['backgroundImage', 'clickSound', 'directoryImage', 'logoImage', 'backgroundMusic', 'cursor'], function() {
      sendToPopuliTab({action: 'removeMusic'});
      sendToPopuliTab({action: 'removeBackgroundImage'});
      sendToPopuliTab({action: 'removeClickSound'});
      sendToPopuliTab({action: 'removeDirectoryImage'});
      sendToPopuliTab({action: 'removeLogoImage'});
      sendToPopuliTab({action: 'removeCursor'});
      updateBackgroundImageInfo();
      updateMusicInfo(); // This will set toggle to false when backgroundMusic is null
      updateClickSoundInfo();
      updateLogoImageInfo();
      updateDirectoryImageInfo();
      updateCursorInfo();
    });
    
    // Clear all custom settings when theme changes, but preserve theme display
    clearCustomSettings(function() {
      showStatus('Theme: ' + theme.label + ' (custom settings cleared)');
    }, true);
  }

  function cycleTheme(direction) {
    if (direction === 'next') {
      currentThemeIndex = (currentThemeIndex + 1) % themes.length;
    } else {
      currentThemeIndex = (currentThemeIndex - 1 + themes.length) % themes.length;
    }
    updateThemeDisplay(currentThemeIndex);
  }

  // Theme navigation buttons
  document.getElementById('themePrev').addEventListener('click', function() {
    cycleTheme('prev');
  });

  document.getElementById('themeNext').addEventListener('click', function() {
    cycleTheme('next');
  });

  // Color inputs
  ['headerColor', 'headerTextColor', 'backgroundColor', 'textColor', 'accentColor', 'headerTabColor', 'courseLinkColor', 'linkColor', 'accountBarBackgroundColor', 'accountBarTextColor', 'secondaryTextColor', 'fillInsColor', 'buttonDropdownColor', 'alertErrorColor'].forEach(id => {
    const input = document.getElementById(id);
    input.addEventListener('change', function() {
      saveSetting(id, this.value);
      showStatus('Color updated!');
    });
  });

  // Reset buttons
  document.querySelectorAll('.reset-btn[data-reset]').forEach(btn => {
    btn.addEventListener('click', function() {
      const setting = this.dataset.reset;
      if (!setting) {
        console.error('Mod-uli: No reset setting specified for button');
        return;
      }
      chrome.storage.sync.remove(setting, function() {
        loadSettings();
        showStatus('Setting reset!');
      });
    });
  });

  // Custom font upload
  const fontUploadArea = document.getElementById('fontUploadArea');
  const fontFileInput = document.getElementById('fontFileInput');
  
  fontUploadArea.addEventListener('click', function() {
    fontFileInput.click();
  });
  
  fontUploadArea.addEventListener('dragover', function(e) {
    e.preventDefault();
    fontUploadArea.style.borderColor = '#667eea';
    fontUploadArea.style.background = '#f0f4ff';
  });
  
  fontUploadArea.addEventListener('dragleave', function(e) {
    e.preventDefault();
    fontUploadArea.style.borderColor = '#ccc';
    fontUploadArea.style.background = 'white';
  });
  
  fontUploadArea.addEventListener('drop', function(e) {
    e.preventDefault();
    fontUploadArea.style.borderColor = '#ccc';
    fontUploadArea.style.background = 'white';
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFontFile(files[0]);
    }
  });
  
  fontFileInput.addEventListener('change', function(e) {
    if (e.target.files.length > 0) {
      handleFontFile(e.target.files[0]);
    }
  });
  
  function handleFontFile(file) {
    // Check file type
    const validTypes = ['.otf', '.ttf', '.woff', '.woff2'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Please upload .otf, .ttf, .woff, or .woff2 files.');
      return;
    }
    
    // Check file size (limit to 2MB to avoid storage issues)
    if (file.size > 2 * 1024 * 1024) {
      showStatus('File too large. Please use a font file smaller than 2MB.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const fontData = e.target.result;
      const fontName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9]/g, ' ');
      
      // Store font in chrome.storage.local (has more space than sync)
      chrome.storage.local.get(['customFonts'], function(result) {
        const customFonts = result.customFonts || {};
        customFonts[fontName] = {
          name: fontName,
          data: fontData,
          format: fileExt === '.woff' ? 'woff' : fileExt === '.woff2' ? 'woff2' : 'truetype',
          fileName: file.name
        };
        
            chrome.storage.local.set({ customFonts: customFonts }, function() {
              showStatus('Font "' + fontName + '" uploaded successfully!');
              updateCustomFontsList();
              updateFontFamilyDropdown();
              updateHeaderTextFontDropdown();
            });
      });
    };
    
    reader.readAsDataURL(file);
  }
  
  function updateCustomFontsList() {
    chrome.storage.local.get(['customFonts'], function(result) {
      const customFonts = result.customFonts || {};
      const listDiv = document.getElementById('customFontsList');
      
      if (Object.keys(customFonts).length === 0) {
        listDiv.innerHTML = '';
        return;
      }
      
      let html = '<div style="font-size: 12px; color: #555; margin-top: 10px;"><strong>Uploaded Fonts:</strong></div>';
      Object.keys(customFonts).forEach(fontName => {
        html += '<div style="display: flex; justify-content: space-between; align-items: center; padding: 5px 0; font-size: 11px;">';
        html += '<span>' + fontName + '</span>';
        html += '<button class="reset-btn" data-delete-font="' + fontName + '" style="padding: 2px 8px; font-size: 10px;">Delete</button>';
        html += '</div>';
      });
      
      listDiv.innerHTML = html;
      
      // Add delete handlers
      listDiv.querySelectorAll('[data-delete-font]').forEach(btn => {
        btn.addEventListener('click', function() {
          const fontName = this.getAttribute('data-delete-font');
          chrome.storage.local.get(['customFonts'], function(result) {
            const customFonts = result.customFonts || {};
            delete customFonts[fontName];
            chrome.storage.local.set({ customFonts: customFonts }, function() {
              showStatus('Font "' + fontName + '" deleted.');
              updateCustomFontsList();
              updateFontFamilyDropdown();
              updateHeaderTextFontDropdown();
            });
          });
        });
      });
    });
  }
  
  function updateFontFamilyDropdown() {
    chrome.storage.local.get(['customFonts'], function(result) {
      const customFonts = result.customFonts || {};
      const fontSelect = document.getElementById('fontFamily');
      
      // Remove existing custom fonts optgroup if it exists
      const existingCustomGroup = fontSelect.querySelector('optgroup[label="Custom Uploaded Fonts"]');
      if (existingCustomGroup) {
        existingCustomGroup.remove();
      }
      
      // Add custom fonts optgroup
      if (Object.keys(customFonts).length > 0) {
        const customGroup = document.createElement('optgroup');
        customGroup.label = 'Custom Uploaded Fonts';
        
        Object.keys(customFonts).forEach(fontName => {
          const option = document.createElement('option');
          option.value = "'" + fontName + "', sans-serif";
          option.textContent = fontName;
          customGroup.appendChild(option);
        });
        
        fontSelect.appendChild(customGroup);
      }
    });
  }

  // Font family
  document.getElementById('fontFamily').addEventListener('change', function() {
    saveSetting('fontFamily', this.value);
    showStatus('Font updated!');
  });

  // Header text font
  document.getElementById('headerTextFont').addEventListener('change', function() {
    saveSetting('headerTextFont', this.value);
    showStatus('Header text font updated!');
  });
  
  // Background image upload
  const backgroundUploadArea = document.getElementById('backgroundUploadArea');
  const backgroundFileInput = document.getElementById('backgroundFileInput');
  const removeBackgroundBtn = document.getElementById('removeBackgroundImage');
  
  backgroundUploadArea.addEventListener('click', function() {
    backgroundFileInput.click();
  });
  
  backgroundUploadArea.addEventListener('dragover', function(e) {
    e.preventDefault();
    backgroundUploadArea.style.borderColor = '#667eea';
    backgroundUploadArea.style.background = '#f0f4ff';
  });
  
  backgroundUploadArea.addEventListener('dragleave', function(e) {
    e.preventDefault();
    backgroundUploadArea.style.borderColor = '#ccc';
    backgroundUploadArea.style.background = 'white';
  });
  
  backgroundUploadArea.addEventListener('drop', function(e) {
    e.preventDefault();
    backgroundUploadArea.style.borderColor = '#ccc';
    backgroundUploadArea.style.background = 'white';
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleBackgroundImage(files[0]);
    }
  });
  
  backgroundFileInput.addEventListener('change', function(e) {
    if (e.target.files.length > 0) {
      handleBackgroundImage(e.target.files[0]);
    }
  });
  
  removeBackgroundBtn.addEventListener('click', function() {
    chrome.storage.local.remove('backgroundImage', function() {
      showStatus('Background image removed!');
      updateBackgroundImageInfo();
    });
  });
  
  function handleBackgroundImage(file) {
    // Check file type
    const validTypes = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Please upload .jpg, .png, .gif, or .webp files.');
      return;
    }
    
    const maxSize = 20 * 1024 * 1024; // 20MB - IndexedDB, no shared quota
    if (file.size > maxSize) {
      showStatus('File too large. Please use an image smaller than 20MB.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const imageData = e.target.result;
      const dataUrlSize = imageData.length;
      const imageId = 'img_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      const imageInfo = {
        id: imageId,
        data: imageData,
        fileName: file.name,
        type: file.type,
        size: file.size,
        dataUrlSize: dataUrlSize,
        dateAdded: Date.now()
      };
      
      moduliPutMedia(MODULI_STORES.IMAGES, imageInfo, function(err) {
        if (err) {
          showStatus('Error saving image: ' + err);
          return;
        }
        chrome.storage.local.set({ backgroundImage: { id: imageId } }, function() {
          showStatus('Background image uploaded and saved!');
          updateBackgroundImageInfo();
          updateSavedImagesList();
        });
      });
    };
    
    reader.readAsDataURL(file);
  }
  
  function updateBackgroundImageInfo() {
    chrome.storage.local.get(['backgroundImage'], function(result) {
      const infoDiv = document.getElementById('backgroundImageInfo');
      const removeBtn = document.getElementById('removeBackgroundImage');
      
      if (result.backgroundImage && result.backgroundImage.id) {
        moduliGetMedia(MODULI_STORES.IMAGES, result.backgroundImage.id, function(err, item) {
          if (err || !item) {
            infoDiv.textContent = result.backgroundImage.fileName || 'Current image';
          } else {
            infoDiv.textContent = 'Current: ' + item.fileName;
          }
          removeBtn.style.display = 'block';
        });
      } else if (result.backgroundImage && result.backgroundImage.fileName) {
        infoDiv.textContent = 'Current: ' + result.backgroundImage.fileName;
        removeBtn.style.display = 'block';
      } else {
        infoDiv.textContent = '';
        removeBtn.style.display = 'none';
      }
    });
  }
  
  function updateSavedImagesList() {
    chrome.storage.local.get(['backgroundImage'], function(result) {
      const currentId = result.backgroundImage && result.backgroundImage.id;
      const listDiv = document.getElementById('savedImagesList');
      const select = document.getElementById('savedBackgroundImageSelect');
      
      moduliListMedia(MODULI_STORES.IMAGES, function(err, items) {
        if (err || !items || !items.length) {
          select.innerHTML = '<option value="">-- Select saved image --</option>';
          listDiv.textContent = 'No saved images';
          return;
        }
        select.innerHTML = '<option value="">-- Select saved image --</option>';
        items.forEach(function(img) {
          const imageId = img.id;
          const option = document.createElement('option');
          option.value = imageId;
          option.textContent = img.fileName + (currentId === imageId ? ' (current)' : '');
          if (currentId === imageId) option.selected = true;
          select.appendChild(option);
        });
        
        listDiv.innerHTML = items.map(function(img) {
          const imageId = img.id;
          const isCurrent = currentId === imageId;
          return `<div style="display: flex; justify-content: space-between; align-items: center; padding: 5px; margin-bottom: 3px; background: ${isCurrent ? '#e8f4f8' : '#f9f9f9'}; border-radius: 4px;">
            <span>${img.fileName}</span>
            <div>
              <button class="use-image-btn" data-id="${imageId}" style="font-size: 9px; padding: 2px 6px; margin-right: 3px;">Use</button>
              <button class="delete-image-btn" data-id="${imageId}" style="font-size: 9px; padding: 2px 6px; background: #ff4757; color: white; border: none;">Delete</button>
            </div>
          </div>`;
        }).join('');
        
        listDiv.querySelectorAll('.use-image-btn').forEach(function(btn) {
          btn.addEventListener('click', function() {
            useSavedImage(this.getAttribute('data-id'));
          });
        });
        listDiv.querySelectorAll('.delete-image-btn').forEach(function(btn) {
          btn.addEventListener('click', function() {
            deleteSavedImage(this.getAttribute('data-id'));
          });
        });
      });
    });
  }
  
  function useSavedImage(imageId) {
    moduliGetMedia(MODULI_STORES.IMAGES, imageId, function(err, image) {
      if (err || !image) {
        showStatus('Could not load image.');
        return;
      }
      chrome.storage.local.set({ backgroundImage: { id: imageId } }, function() {
        showStatus('Image applied!');
        updateBackgroundImageInfo();
        updateSavedImagesList();
        sendToPopuliTab({ action: 'loadBackgroundImage', imageInfo: image });
      });
    });
  }
  
  function deleteSavedImage(imageId) {
    chrome.storage.local.get(['backgroundImage'], function(result) {
      const currentImage = result.backgroundImage;
      const wasCurrent = currentImage && currentImage.id === imageId;
      
      moduliDeleteMedia(MODULI_STORES.IMAGES, imageId, function(err) {
        if (err) {
          showStatus('Error deleting image: ' + err);
          return;
        }
        if (wasCurrent) {
          chrome.storage.local.remove('backgroundImage', function() {
            sendToPopuliTab({ action: 'removeBackgroundImage' });
            updateBackgroundImageInfo();
          });
        }
        showStatus('Image deleted!');
        updateSavedImagesList();
      });
    });
  }
  
  // Directory image upload
  const directoryImageUploadArea = document.getElementById('directoryImageUploadArea');
  const directoryImageFileInput = document.getElementById('directoryImageFileInput');
  const removeDirectoryImageBtn = document.getElementById('removeDirectoryImage');
  
  directoryImageUploadArea.addEventListener('click', function() {
    directoryImageFileInput.click();
  });
  
  directoryImageUploadArea.addEventListener('dragover', function(e) {
    e.preventDefault();
    directoryImageUploadArea.style.borderColor = '#667eea';
    directoryImageUploadArea.style.background = '#f0f4ff';
  });
  
  directoryImageUploadArea.addEventListener('dragleave', function(e) {
    e.preventDefault();
    directoryImageUploadArea.style.borderColor = '#ccc';
    directoryImageUploadArea.style.background = 'white';
  });
  
  directoryImageUploadArea.addEventListener('drop', function(e) {
    e.preventDefault();
    directoryImageUploadArea.style.borderColor = '#ccc';
    directoryImageUploadArea.style.background = 'white';
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleDirectoryImage(files[0]);
    }
  });
  
  directoryImageFileInput.addEventListener('change', function(e) {
    if (e.target.files.length > 0) {
      handleDirectoryImage(e.target.files[0]);
    }
  });
  
  removeDirectoryImageBtn.addEventListener('click', function() {
    chrome.storage.local.get(['directoryImage'], function(r) {
      const id = r.directoryImage && r.directoryImage.id;
      function done() {
        chrome.storage.local.remove('directoryImage', function() {
          sendToPopuliTab({action: 'removeDirectoryImage'});
          updateDirectoryImageInfo();
        });
      }
      if (id) {
        moduliDeleteMedia(MODULI_STORES.IMAGES, id, function() { done(); });
      } else {
        done();
      }
    });
  });
  
  function handleDirectoryImage(file) {
    // Check file type
    const validTypes = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Please upload .jpg, .png, .gif, or .webp files.');
      return;
    }
    
    const maxSize = 20 * 1024 * 1024; // 20MB - IndexedDB
    if (file.size > maxSize) {
      showStatus('File too large. Please use an image smaller than 20MB.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const imageData = e.target.result;
      const dirId = 'dir_' + Date.now();
      const imageInfo = {
        id: dirId,
        data: imageData,
        fileName: file.name,
        type: file.type,
        size: file.size,
        dataUrlSize: imageData.length,
        dateAdded: Date.now(),
        scale: 100,
        x: 20,
        y: 0
      };
      
      moduliPutMedia(MODULI_STORES.IMAGES, imageInfo, function(err) {
        if (err) {
          showStatus('Error saving directory image: ' + err);
          return;
        }
        chrome.storage.local.set({ directoryImage: { id: dirId, scale: 100, x: 20, y: 0 } }, function() {
          showStatus('Directory image uploaded!');
          updateDirectoryImageInfo();
          moduliGetMedia(MODULI_STORES.IMAGES, dirId, function(_, item) {
            if (!item) return;
            sendToPopuliTab({ action: 'loadDirectoryImage', imageInfo: item });
          });
        });
      });
    };
    
    reader.readAsDataURL(file);
  }
  
  function updateDirectoryImageInfo() {
    chrome.storage.local.get(['directoryImage'], function(result) {
      const infoDiv = document.getElementById('directoryImageInfo');
      const removeBtn = document.getElementById('removeDirectoryImage');
      const controlsDiv = document.getElementById('directoryImageControls');
      const scaleInput = document.getElementById('directoryImageScale');
      const scaleValue = document.getElementById('directoryImageScaleValue');
      const xInput = document.getElementById('directoryImageX');
      const xValue = document.getElementById('directoryImageXValue');
      const yInput = document.getElementById('directoryImageY');
      const yValue = document.getElementById('directoryImageYValue');
      
      const ref = result.directoryImage;
      if (ref && (ref.id || ref.fileName)) {
        const scale = ref.scale !== undefined ? ref.scale : 100;
        const xPos = ref.x !== undefined ? ref.x : 20;
        const yPos = ref.y !== undefined ? ref.y : 0;
        scaleInput.value = scale;
        scaleValue.textContent = scale + '%';
        xInput.value = xPos;
        xValue.textContent = xPos + 'px';
        yInput.value = yPos;
        yValue.textContent = yPos + 'px';
        removeBtn.style.display = 'block';
        controlsDiv.style.display = 'block';
        if (ref.id) {
          moduliGetMedia(MODULI_STORES.IMAGES, ref.id, function(err, item) {
            infoDiv.textContent = item ? 'Current: ' + item.fileName : (ref.fileName || 'Directory image');
          });
        } else {
          infoDiv.textContent = 'Current: ' + ref.fileName;
        }
      } else {
        infoDiv.textContent = '';
        removeBtn.style.display = 'none';
        controlsDiv.style.display = 'none';
      }
    });
  }
  
  // Directory image scale control
  const directoryImageScaleInput = document.getElementById('directoryImageScale');
  if (directoryImageScaleInput) {
    directoryImageScaleInput.addEventListener('input', function() {
      const scale = parseInt(this.value);
      document.getElementById('directoryImageScaleValue').textContent = scale + '%';
      
      // Update scale in storage
      chrome.storage.local.get(['directoryImage'], function(result) {
        if (result.directoryImage) {
          result.directoryImage.scale = scale;
          chrome.storage.local.set({ directoryImage: result.directoryImage }, function() {
            sendToPopuliTab({action: 'updateDirectoryImagePosition', scale: scale, x: result.directoryImage.x !== undefined ? result.directoryImage.x : 20, y: result.directoryImage.y !== undefined ? result.directoryImage.y : 0});
          });
        }
      });
    });
  }
  
  // Directory image X position control
  const directoryImageXInput = document.getElementById('directoryImageX');
  if (directoryImageXInput) {
    directoryImageXInput.addEventListener('input', function() {
      const xPos = parseInt(this.value);
      document.getElementById('directoryImageXValue').textContent = xPos + 'px';
      
      // Update X position in storage
      chrome.storage.local.get(['directoryImage'], function(result) {
        if (result.directoryImage) {
          result.directoryImage.x = xPos;
          chrome.storage.local.set({ directoryImage: result.directoryImage }, function() {
            sendToPopuliTab({action: 'updateDirectoryImagePosition', scale: result.directoryImage.scale !== undefined ? result.directoryImage.scale : 100, x: xPos, y: result.directoryImage.y !== undefined ? result.directoryImage.y : 0});
          });
        }
      });
    });
  }
  
  // Directory image Y position control
  const directoryImageYInput = document.getElementById('directoryImageY');
  if (directoryImageYInput) {
    directoryImageYInput.addEventListener('input', function() {
      const yPos = parseInt(this.value);
      document.getElementById('directoryImageYValue').textContent = yPos + 'px';
      
      // Update Y position in storage
      chrome.storage.local.get(['directoryImage'], function(result) {
        if (result.directoryImage) {
          result.directoryImage.y = yPos;
          chrome.storage.local.set({ directoryImage: result.directoryImage }, function() {
            sendToPopuliTab({action: 'updateDirectoryImagePosition', scale: result.directoryImage.scale !== undefined ? result.directoryImage.scale : 100, x: result.directoryImage.x !== undefined ? result.directoryImage.x : 20, y: yPos});
          });
        }
      });
    });
  }
  
  // Saved image select dropdown
  const savedBackgroundImageSelect = document.getElementById('savedBackgroundImageSelect');
  if (savedBackgroundImageSelect) {
    savedBackgroundImageSelect.addEventListener('change', function() {
      const imageId = this.value;
      if (imageId) {
        useSavedImage(imageId);
      }
    });
  }

  // Logo image upload
  const logoImageUploadArea = document.getElementById('logoImageUploadArea');
  const logoImageFileInput = document.getElementById('logoImageFileInput');
  const removeLogoImageBtn = document.getElementById('removeLogoImage');
  const useDefaultLogoBtn = document.getElementById('useDefaultLogo');
  
  if (logoImageUploadArea) {
    logoImageUploadArea.addEventListener('click', function() {
      if (logoImageFileInput) logoImageFileInput.click();
    });
    
    logoImageUploadArea.addEventListener('dragover', function(e) {
      e.preventDefault();
      logoImageUploadArea.classList.add('dragover');
    });
    
    logoImageUploadArea.addEventListener('dragleave', function() {
      logoImageUploadArea.classList.remove('dragover');
    });
    
    logoImageUploadArea.addEventListener('drop', function(e) {
      e.preventDefault();
      logoImageUploadArea.classList.remove('dragover');
      if (e.dataTransfer.files.length > 0) {
        handleLogoImageFile(e.dataTransfer.files[0]);
      }
    });
  }
  
  if (logoImageFileInput) {
    logoImageFileInput.addEventListener('change', function(e) {
      if (e.target.files.length > 0) {
        handleLogoImageFile(e.target.files[0]);
      }
    });
  }
  
  function handleLogoImageFile(file) {
    const validTypes = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Please upload .jpg, .png, .gif, or .webp files.');
      return;
    }
    const maxSize = 20 * 1024 * 1024; // 20MB - IndexedDB
    if (file.size > maxSize) {
      showStatus('File too large. Please use an image smaller than 20MB.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const imageData = e.target.result;
      const logoId = 'logo_' + Date.now();
      const imageInfo = {
        id: logoId,
        data: imageData,
        fileName: file.name,
        type: file.type,
        size: file.size
      };
      moduliPutMedia(MODULI_STORES.IMAGES, imageInfo, function(err) {
        if (err) {
          showStatus('Error saving logo image: ' + err);
          return;
        }
        chrome.storage.local.set({ logoImage: { id: logoId } }, function() {
          showStatus('Logo image uploaded successfully!');
          updateLogoImageInfo();
          sendToPopuliTab({ action: 'loadLogoImage', imageInfo: imageInfo });
        });
      });
    };
    reader.readAsDataURL(file);
  }
  
  function updateLogoImageInfo() {
    chrome.storage.local.get(['logoImage'], function(result) {
      const infoDiv = document.getElementById('logoImageInfo');
      const removeBtn = document.getElementById('removeLogoImage');
      const ref = result.logoImage;
      
      if (ref && (ref.id || ref.data)) {
        removeBtn.style.display = 'block';
        if (ref.id) {
          moduliGetMedia(MODULI_STORES.IMAGES, ref.id, function(err, item) {
            infoDiv.textContent = item ? 'Current: ' + item.fileName : (ref.fileName || 'Custom logo');
          });
        } else if (ref.data) {
          infoDiv.textContent = 'Current: ' + (ref.fileName || 'Custom logo');
        }
      } else {
        infoDiv.textContent = '';
        removeBtn.style.display = 'none';
      }
    });
  }
  
  if (removeLogoImageBtn) {
    removeLogoImageBtn.addEventListener('click', function() {
      chrome.storage.local.get(['logoImage'], function(r) {
        const id = r.logoImage && r.logoImage.id;
        if (id) {
          moduliDeleteMedia(MODULI_STORES.IMAGES, id, function() {
            chrome.storage.local.remove('logoImage', function() {
              sendToPopuliTab({action: 'removeLogoImage'});
              updateLogoImageInfo();
            });
          });
        } else {
          chrome.storage.local.remove('logoImage', function() {
            sendToPopuliTab({action: 'removeLogoImage'});
            updateLogoImageInfo();
          });
        }
      });
    });
  }
  
  // Load the default shield logo from local file
  function loadDefaultShieldLogo(silent) {
    // Get the extension URL for the local file
    const logoUrl = chrome.runtime.getURL('UatxFixed.png');
    
    fetch(logoUrl)
      .then(response => {
        if (!response.ok) {
          throw new Error('Failed to load default logo file');
        }
        return response.blob();
      })
      .then(blob => {
        const reader = new FileReader();
        reader.onload = function(e) {
          const logoId = 'logo_default_shield';
          const imageInfo = {
            id: logoId,
            data: e.target.result,
            fileName: 'UatxFixed.png',
            type: 'image/png',
            size: blob.size
          };
          moduliPutMedia(MODULI_STORES.IMAGES, imageInfo, function(err) {
            if (!err) {
              chrome.storage.local.set({ logoImage: { id: logoId } }, function() {
                if (!silent) {
                  showStatus('Default shield logo applied!');
                }
                updateLogoImageInfo();
                sendToPopuliTab({ action: 'loadLogoImage', imageInfo: imageInfo });
              });
            } else {
              if (!silent) {
                showStatus('Error saving default logo: ' + err);
              }
            }
          });
        };
        reader.onerror = function() {
          if (!silent) {
            showStatus('Error reading default logo file.');
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(err => {
        console.error('Error loading default shield logo:', err);
        if (!silent) {
          showStatus('Error loading default logo. Please try uploading manually.');
        }
      });
  }
  
  if (useDefaultLogoBtn) {
    useDefaultLogoBtn.addEventListener('click', function() {
      loadDefaultShieldLogo();
    });
  }

  // Custom cursor
  const cursorNormalUploadArea = document.getElementById('cursorNormalUploadArea');
  const cursorNormalFileInput = document.getElementById('cursorNormalFileInput');
  const cursorClickingUploadArea = document.getElementById('cursorClickingUploadArea');
  const cursorClickingFileInput = document.getElementById('cursorClickingFileInput');
  const cursorSizeInput = document.getElementById('cursorSize');
  const cursorSizeValue = document.getElementById('cursorSizeValue');
  const removeCursorBtn = document.getElementById('removeCursor');

  function handleCursorNormalFile(file) {
    const validTypes = ['.jpg', '.jpeg', '.png', '.gif', '.cur', '.webp'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Use .png, .gif, .webp, or .cur.');
      return;
    }
    const maxSize = 2 * 1024 * 1024; // 2MB for cursor
    if (file.size > maxSize) {
      showStatus('Cursor image too large. Use under 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = function(e) {
      const data = e.target.result;
      const id = 'cursor_normal_' + Date.now();
      const imageInfo = { id: id, data: data, fileName: file.name, type: file.type, size: file.size };
      moduliPutMedia(MODULI_STORES.IMAGES, imageInfo, function(err) {
        if (err) {
          showStatus('Error saving cursor: ' + err);
          return;
        }
        chrome.storage.local.get(['cursor'], function(r) {
          const cur = r.cursor || { size: 32 };
          cur.normalId = id;
          chrome.storage.local.set({ cursor: cur }, function() {
            showStatus('Normal cursor set!');
            updateCursorInfo();
            sendCursorToTab();
          });
        });
      });
    };
    reader.readAsDataURL(file);
  }

  function handleCursorClickingFile(file) {
    const validTypes = ['.jpg', '.jpeg', '.png', '.gif', '.cur', '.webp'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Use .png, .gif, .webp, or .cur.');
      return;
    }
    const maxSize = 2 * 1024 * 1024;
    if (file.size > maxSize) {
      showStatus('Cursor image too large. Use under 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = function(e) {
      const data = e.target.result;
      const id = 'cursor_click_' + Date.now();
      const imageInfo = { id: id, data: data, fileName: file.name, type: file.type, size: file.size };
      moduliPutMedia(MODULI_STORES.IMAGES, imageInfo, function(err) {
        if (err) {
          showStatus('Error saving clicking cursor: ' + err);
          return;
        }
        chrome.storage.local.get(['cursor'], function(r) {
          const cur = r.cursor || { size: 32 };
          if (!cur.normalId) {
            showStatus('Set normal cursor first.');
            return;
          }
          cur.clickingId = id;
          chrome.storage.local.set({ cursor: cur }, function() {
            showStatus('Clicking cursor set!');
            updateCursorInfo();
            sendCursorToTab();
          });
        });
      });
    };
    reader.readAsDataURL(file);
  }

  function sendCursorToTab() {
    chrome.storage.local.get(['cursor'], function(r) {
      const c = r.cursor;
      if (!c || !c.normalId) return;
      const size = c.size || 32;
      moduliGetMedia(MODULI_STORES.IMAGES, c.normalId, function(_, norm) {
        if (!norm || !norm.data) return;
        let clickData = null;
        if (c.clickingId) {
          moduliGetMedia(MODULI_STORES.IMAGES, c.clickingId, function(_, click) {
            if (click && click.data) clickData = click.data;
            sendToPopuliTab({ action: 'loadCursor', normalData: norm.data, clickingData: clickData, size: size });
          });
        } else {
          sendToPopuliTab({ action: 'loadCursor', normalData: norm.data, clickingData: null, size: size });
        }
      });
    });
  }

  function updateCursorInfo() {
    chrome.storage.local.get(['cursor'], function(r) {
      const info = document.getElementById('cursorInfo');
      const removeBtn = document.getElementById('removeCursor');
      const sizeEl = document.getElementById('cursorSize');
      const sizeVal = document.getElementById('cursorSizeValue');
      const c = r.cursor;
      if (!c || !c.normalId) {
        if (info) info.textContent = '';
        if (removeBtn) removeBtn.style.display = 'none';
        if (sizeEl) sizeEl.value = 32;
        if (sizeVal) sizeVal.textContent = '32px';
        return;
      }
      if (removeBtn) removeBtn.style.display = 'block';
      const size = c.size || 32;
      if (sizeEl) sizeEl.value = size;
      if (sizeVal) sizeVal.textContent = size + 'px';
      moduliGetMedia(MODULI_STORES.IMAGES, c.normalId, function(_, item) {
        if (info) info.textContent = 'Normal: ' + (item ? item.fileName : '?') + (c.clickingId ? ' • Clicking: set' : '');
      });
    });
  }

  if (cursorNormalUploadArea) {
    cursorNormalUploadArea.addEventListener('click', function() { if (cursorNormalFileInput) cursorNormalFileInput.click(); });
    cursorNormalUploadArea.addEventListener('dragover', function(e) { e.preventDefault(); cursorNormalUploadArea.style.borderColor = '#667eea'; cursorNormalUploadArea.style.background = '#f0f4ff'; });
    cursorNormalUploadArea.addEventListener('dragleave', function(e) { e.preventDefault(); cursorNormalUploadArea.style.borderColor = '#ccc'; cursorNormalUploadArea.style.background = 'white'; });
    cursorNormalUploadArea.addEventListener('drop', function(e) {
      e.preventDefault();
      cursorNormalUploadArea.style.borderColor = '#ccc';
      cursorNormalUploadArea.style.background = 'white';
      if (e.dataTransfer.files.length > 0) handleCursorNormalFile(e.dataTransfer.files[0]);
    });
  }
  if (cursorNormalFileInput) cursorNormalFileInput.addEventListener('change', function(e) { if (e.target.files.length > 0) handleCursorNormalFile(e.target.files[0]); });

  if (cursorClickingUploadArea) {
    cursorClickingUploadArea.addEventListener('click', function() { if (cursorClickingFileInput) cursorClickingFileInput.click(); });
    cursorClickingUploadArea.addEventListener('dragover', function(e) { e.preventDefault(); cursorClickingUploadArea.style.borderColor = '#667eea'; cursorClickingUploadArea.style.background = '#f0f4ff'; });
    cursorClickingUploadArea.addEventListener('dragleave', function(e) { e.preventDefault(); cursorClickingUploadArea.style.borderColor = '#ccc'; cursorClickingUploadArea.style.background = 'white'; });
    cursorClickingUploadArea.addEventListener('drop', function(e) {
      e.preventDefault();
      cursorClickingUploadArea.style.borderColor = '#ccc';
      cursorClickingUploadArea.style.background = 'white';
      if (e.dataTransfer.files.length > 0) handleCursorClickingFile(e.dataTransfer.files[0]);
    });
  }
  if (cursorClickingFileInput) cursorClickingFileInput.addEventListener('change', function(e) { if (e.target.files.length > 0) handleCursorClickingFile(e.target.files[0]); });

  if (cursorSizeInput) {
    cursorSizeInput.addEventListener('input', function() {
      const size = parseInt(this.value, 10) || 32;
      if (cursorSizeValue) cursorSizeValue.textContent = size + 'px';
      chrome.storage.local.get(['cursor'], function(r) {
        const c = r.cursor || {};
        c.size = size;
        chrome.storage.local.set({ cursor: c }, function() {
          sendToPopuliTab({ action: 'updateCursorSize', size: size });
        });
      });
    });
  }

  if (removeCursorBtn) {
    removeCursorBtn.addEventListener('click', function() {
      chrome.storage.local.get(['cursor'], function(r) {
        const c = r.cursor;
        const normId = c && c.normalId;
        const clickId = c && c.clickingId;
        function done() {
          chrome.storage.local.remove('cursor', function() {
            updateCursorInfo();
            sendToPopuliTab({ action: 'removeCursor' });
            showStatus('Custom cursor removed.');
          });
        }
        if (normId) moduliDeleteMedia(MODULI_STORES.IMAGES, normId, function() {});
        if (clickId) moduliDeleteMedia(MODULI_STORES.IMAGES, clickId, function() {});
        done();
      });
    });
  }

  // Background music upload
  const musicUploadArea = document.getElementById('musicUploadArea');
  const musicFileInput = document.getElementById('musicFileInput');
  const musicToggle = document.getElementById('musicToggle');
  const removeMusicBtn = document.getElementById('removeMusic');
  const musicControls = document.getElementById('musicControls');
  
  musicUploadArea.addEventListener('click', function() {
    musicFileInput.click();
  });
  
  musicUploadArea.addEventListener('dragover', function(e) {
    e.preventDefault();
    musicUploadArea.style.borderColor = '#667eea';
    musicUploadArea.style.background = '#f0f4ff';
  });
  
  musicUploadArea.addEventListener('dragleave', function(e) {
    e.preventDefault();
    musicUploadArea.style.borderColor = '#ccc';
    musicUploadArea.style.background = 'white';
  });
  
  musicUploadArea.addEventListener('drop', function(e) {
    e.preventDefault();
    musicUploadArea.style.borderColor = '#ccc';
    musicUploadArea.style.background = 'white';
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleMusicFile(files[0]);
    }
  });
  
  musicFileInput.addEventListener('change', function(e) {
    if (e.target.files.length > 0) {
      handleMusicFile(e.target.files[0]);
    }
  });
  
  function handleMusicFile(file) {
    // Check file type
    const validTypes = ['.mp3', '.wav', '.ogg', '.m4a'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Please upload .mp3, .wav, .ogg, or .m4a files.');
      return;
    }
    
    const maxSize = 25 * 1024 * 1024; // 25MB - IndexedDB
    if (file.size > maxSize) {
      showStatus('File too large. Please use an audio file smaller than 25MB.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const audioData = e.target.result;
      const musicId = 'music_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      const audioInfo = {
        id: musicId,
        data: audioData,
        fileName: file.name,
        type: file.type,
        size: file.size,
        dataUrlSize: audioData.length,
        dateAdded: Date.now(),
        volume: 0.5,
        enabled: true
      };
      
      moduliPutMedia(MODULI_STORES.MUSIC, audioInfo, function(err) {
        if (err) {
          showStatus('Error saving music: ' + err);
          return;
        }
        const ref = { id: musicId, fileName: audioInfo.fileName, enabled: true, volume: 0.5 };
        chrome.storage.local.set({ backgroundMusic: ref }, function() {
          showStatus('Background music uploaded and saved!');
          updateMusicInfo();
          updateSavedMusicList();
          sendToPopuliTab({ action: 'loadMusic', musicData: audioData, musicEnabled: true, musicVolume: 0.5 });
        });
      });
    };
    
    reader.readAsDataURL(file);
  }
  
  function updateMusicInfo() {
    chrome.storage.local.get(['backgroundMusic'], function(result) {
      const infoDiv = document.getElementById('musicInfo');
      const volumeInput = document.getElementById('musicVolume');
      const volumeValue = document.getElementById('musicVolumeValue');
      const ref = result.backgroundMusic;
      
      if (ref && ref.id) {
        infoDiv.textContent = 'Current: ' + (ref.fileName || 'Unknown');
        if (musicControls) musicControls.style.display = 'block';
        if (musicToggle) {
          const en = ref.enabled !== undefined ? ref.enabled : true;
          musicToggle.checked = en === true;
        }
        if (volumeInput && volumeValue) {
          const v = ref.volume !== undefined ? ref.volume : 0.5;
          const pct = Math.round(v * 100);
          volumeInput.value = pct;
          volumeValue.textContent = pct + '%';
        }
      } else {
        moduliListMedia(MODULI_STORES.MUSIC, function(_, items) {
          if (items && items.length > 0) {
            infoDiv.textContent = 'No music loaded. Select from saved music above.';
          } else {
            infoDiv.textContent = '';
          }
        });
        if (musicToggle) musicToggle.checked = false;
        if (volumeInput && volumeValue) {
          volumeInput.value = 50;
          volumeValue.textContent = '50%';
        }
      }
    });
  }
  
  function updateSavedMusicList() {
    chrome.storage.local.get(['backgroundMusic'], function(result) {
      const currentId = result.backgroundMusic && result.backgroundMusic.id;
      const listDiv = document.getElementById('savedMusicList');
      const select = document.getElementById('savedMusicSelect');
      
      moduliListMedia(MODULI_STORES.MUSIC, function(err, items) {
        if (err || !items || !items.length) {
          if (select) select.innerHTML = '<option value="">-- Select saved music --</option>';
          if (listDiv) listDiv.textContent = 'No saved music';
          return;
        }
        if (select) {
          select.innerHTML = '<option value="">-- Select saved music --</option>';
          items.forEach(function(m) {
            const o = document.createElement('option');
            o.value = m.id;
            o.textContent = m.fileName + (currentId === m.id ? ' (current)' : '');
            if (currentId === m.id) o.selected = true;
            select.appendChild(o);
          });
        }
        if (listDiv) {
          listDiv.innerHTML = items.map(function(m) {
            const isCurrent = currentId === m.id;
            return `<div style="display: flex; justify-content: space-between; align-items: center; padding: 5px; margin-bottom: 3px; background: ${isCurrent ? '#e8f4f8' : '#f9f9f9'}; border-radius: 4px;">
              <span>${m.fileName}</span>
              <div>
                <button class="use-music-btn" data-id="${m.id}" style="font-size: 9px; padding: 2px 6px; margin-right: 3px;">Use</button>
                <button class="delete-music-btn" data-id="${m.id}" style="font-size: 9px; padding: 2px 6px; background: #ff4757; color: white; border: none;">Delete</button>
              </div>
            </div>`;
          }).join('');
          listDiv.querySelectorAll('.use-music-btn').forEach(function(btn) {
            btn.addEventListener('click', function() { useSavedMusic(this.getAttribute('data-id')); });
          });
          listDiv.querySelectorAll('.delete-music-btn').forEach(function(btn) {
            btn.addEventListener('click', function() { deleteSavedMusic(this.getAttribute('data-id')); });
          });
        }
      });
    });
  }
  
  function useSavedMusic(musicId) {
    moduliGetMedia(MODULI_STORES.MUSIC, musicId, function(err, music) {
      if (err || !music || !music.data) {
        showStatus('Could not load music.');
        return;
      }
      const ref = {
        id: musicId,
        fileName: music.fileName,
        enabled: music.enabled !== undefined ? music.enabled === true : true,
        volume: music.volume !== undefined ? music.volume : 0.5
      };
      chrome.storage.local.set({ backgroundMusic: ref }, function() {
        showStatus('Music applied!');
        updateMusicInfo();
        updateSavedMusicList();
        sendToPopuliTab({ action: 'loadMusic', musicData: music.data, musicEnabled: ref.enabled, musicVolume: ref.volume });
      });
    });
  }
  
  function deleteSavedMusic(musicId) {
    chrome.storage.local.get(['backgroundMusic'], function(result) {
      const current = result.backgroundMusic;
      const wasCurrent = current && current.id === musicId;
      
      moduliDeleteMedia(MODULI_STORES.MUSIC, musicId, function(err) {
        if (err) {
          showStatus('Error deleting music: ' + err);
          return;
        }
        if (wasCurrent) {
          chrome.storage.local.remove('backgroundMusic', function() {
            sendToPopuliTab({ action: 'removeMusic' });
            updateMusicInfo();
          });
        }
        showStatus('Music deleted!');
        updateSavedMusicList();
      });
    });
  }
  
  // Saved music select dropdown
  const savedMusicSelect = document.getElementById('savedMusicSelect');
  if (savedMusicSelect) {
    savedMusicSelect.addEventListener('change', function() {
      const musicId = this.value;
      if (musicId) {
        useSavedMusic(musicId);
      }
    });
  }
  
  // Music toggle functionality - REIMPLEMENTED
  if (musicToggle) {
    musicToggle.addEventListener('change', function() {
      const isEnabled = this.checked;
      console.log('Mod-uli: Toggle changed to:', isEnabled);
      
      // Get current music and update enabled state
      chrome.storage.local.get(['backgroundMusic'], function(result) {
        if (result.backgroundMusic) {
          // Explicitly set as boolean
          result.backgroundMusic.enabled = isEnabled === true;
          
          // Save to storage
          chrome.storage.local.set({ backgroundMusic: result.backgroundMusic }, function() {
            console.log('Mod-uli: Saved enabled state:', result.backgroundMusic.enabled);
            showStatus(isEnabled ? 'Music enabled' : 'Music disabled');
            
            sendToPopuliTab({ action: isEnabled ? 'playMusic' : 'pauseMusic' });
          });
        } else {
          // No music loaded, can't toggle
          this.checked = false;
          showStatus('No music loaded');
        }
      });
    });
  }
  
  // Music volume control - REIMPLEMENTED
  const musicVolumeInput = document.getElementById('musicVolume');
  const musicVolumeValue = document.getElementById('musicVolumeValue');
  
  if (musicVolumeInput && musicVolumeValue) {
    // Update volume display immediately on input
    musicVolumeInput.addEventListener('input', function() {
      const volume = parseFloat(this.value) / 100;
      const volumePercent = Math.round(volume * 100);
      musicVolumeValue.textContent = volumePercent + '%';
      
      // Save volume to music data in storage
      chrome.storage.local.get(['backgroundMusic'], function(result) {
        if (result.backgroundMusic) {
          result.backgroundMusic.volume = volume;
          // Only save the reference (enabled, volume, id), not full data
          chrome.storage.local.set({ backgroundMusic: result.backgroundMusic }, function() {
            console.log('Mod-uli: Volume saved to storage:', volume);
          });
        }
      });
      
      sendToPopuliTab({ action: 'setVolume', volume: volume });
    });
    
    // Also update on change (when user releases slider)
    musicVolumeInput.addEventListener('change', function() {
      const volume = parseFloat(this.value) / 100;
      console.log('Mod-uli: Volume changed to:', volume);
    });
  }
  
  removeMusicBtn.addEventListener('click', function() {
    chrome.storage.local.remove('backgroundMusic', function() {
      showStatus('Background music removed!');
      updateMusicInfo();
      sendToPopuliTab({action: 'removeMusic'});
    });
  });
  
  // Click sound upload
  const clickSoundUploadArea = document.getElementById('clickSoundUploadArea');
  const clickSoundFileInput = document.getElementById('clickSoundFileInput');
  const clickSoundToggle = document.getElementById('clickSoundToggle');
  const removeClickSoundBtn = document.getElementById('removeClickSound');
  const clickSoundControls = document.getElementById('clickSoundControls');
  
  clickSoundUploadArea.addEventListener('click', function() {
    clickSoundFileInput.click();
  });
  
  clickSoundUploadArea.addEventListener('dragover', function(e) {
    e.preventDefault();
    clickSoundUploadArea.style.borderColor = '#667eea';
    clickSoundUploadArea.style.background = '#f0f4ff';
  });
  
  clickSoundUploadArea.addEventListener('dragleave', function(e) {
    e.preventDefault();
    clickSoundUploadArea.style.borderColor = '#ccc';
    clickSoundUploadArea.style.background = 'white';
  });
  
  clickSoundUploadArea.addEventListener('drop', function(e) {
    e.preventDefault();
    clickSoundUploadArea.style.borderColor = '#ccc';
    clickSoundUploadArea.style.background = 'white';
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleClickSoundFile(files[0]);
    }
  });
  
  clickSoundFileInput.addEventListener('change', function(e) {
    if (e.target.files.length > 0) {
      handleClickSoundFile(e.target.files[0]);
    }
  });
  
  function handleClickSoundFile(file) {
    const validTypes = ['.mp3', '.wav', '.ogg', '.m4a'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Please upload .mp3, .wav, .ogg, or .m4a files.');
      return;
    }
    const maxSize = 5 * 1024 * 1024; // 5MB - IndexedDB
    if (file.size > maxSize) {
      showStatus('File too large. Please use an audio file smaller than 5MB.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const audioData = e.target.result;
      const clickId = 'click_' + Date.now();
      const audioInfo = {
        id: clickId,
        data: audioData,
        fileName: file.name,
        type: file.type,
        size: file.size,
        volume: 0.5,
        enabled: true,
        cooldown: 0
      };
      moduliPutMedia(MODULI_STORES.CLICK_SOUNDS, audioInfo, function(err) {
        if (err) {
          showStatus('Error saving click sound: ' + err);
          return;
        }
        chrome.storage.local.set({ clickSound: { id: clickId, fileName: file.name, volume: 0.5, enabled: true, cooldown: 0 } }, function() {
          showStatus('Click sound uploaded successfully!');
          updateClickSoundInfo();
        });
      });
    };
    reader.readAsDataURL(file);
  }
  
  function updateClickSoundInfo() {
    chrome.storage.local.get(['clickSound'], function(result) {
      const infoDiv = document.getElementById('clickSoundInfo');
      const volumeInput = document.getElementById('clickSoundVolume');
      const volumeValue = document.getElementById('clickSoundVolumeValue');
      const ref = result.clickSound;
      
      if (ref && ref.id) {
        infoDiv.textContent = 'Current: ' + (ref.fileName || 'Unknown');
        clickSoundControls.style.display = 'block';
        if (clickSoundToggle) clickSoundToggle.checked = ref.enabled !== false;
        const v = ref.volume !== undefined ? ref.volume : 0.5;
        volumeInput.value = Math.round(v * 100);
        volumeValue.textContent = Math.round(v * 100) + '%';
      } else if (ref && ref.fileName) {
        infoDiv.textContent = 'Current: ' + ref.fileName;
        clickSoundControls.style.display = 'block';
        if (clickSoundToggle) clickSoundToggle.checked = ref.enabled !== false;
        volumeInput.value = ref.volume !== undefined ? Math.round(ref.volume * 100) : 50;
        volumeValue.textContent = (ref.volume !== undefined ? Math.round(ref.volume * 100) : 50) + '%';
      } else {
        infoDiv.textContent = '';
        clickSoundControls.style.display = 'none';
        if (clickSoundToggle) clickSoundToggle.checked = false;
      }
    });
  }
  
  if (clickSoundToggle) {
    clickSoundToggle.addEventListener('change', function() {
      const isEnabled = this.checked;
      chrome.storage.local.get(['clickSound'], function(result) {
        if (result.clickSound) {
          result.clickSound.enabled = isEnabled;
          chrome.storage.local.set({ clickSound: result.clickSound }, function() {
            showStatus(isEnabled ? 'Click sound enabled' : 'Click sound disabled');
          });
        }
      });
    });
  }
  
  const clickSoundVolumeInput = document.getElementById('clickSoundVolume');
  const clickSoundVolumeValue = document.getElementById('clickSoundVolumeValue');
  if (clickSoundVolumeInput && clickSoundVolumeValue) {
    clickSoundVolumeInput.addEventListener('input', function() {
      const volume = this.value / 100;
      clickSoundVolumeValue.textContent = this.value + '%';
      chrome.storage.local.get(['clickSound'], function(result) {
        if (result.clickSound) {
          result.clickSound.volume = volume;
          chrome.storage.local.set({ clickSound: result.clickSound });
        }
      });
    });
  }
  
  const clickSoundCooldownInput = document.getElementById('clickSoundCooldown');
  const clickSoundCooldownValue = document.getElementById('clickSoundCooldownValue');
  if (clickSoundCooldownInput && clickSoundCooldownValue) {
    clickSoundCooldownInput.addEventListener('input', function() {
      const cooldown = parseInt(this.value);
      clickSoundCooldownValue.textContent = cooldown + 'ms';
      chrome.storage.local.get(['clickSound'], function(result) {
        if (result.clickSound) {
          result.clickSound.cooldown = cooldown;
          chrome.storage.local.set({ clickSound: result.clickSound });
        }
      });
    });
  }
  
  removeClickSoundBtn.addEventListener('click', function() {
    chrome.storage.local.get(['clickSound'], function(r) {
      const id = r.clickSound && r.clickSound.id;
      function done() {
        chrome.storage.local.remove('clickSound', function() {
          showStatus('Click sound removed!');
          updateClickSoundInfo();
          sendToPopuliTab({ action: 'removeClickSound' });
        });
      }
      if (id) moduliDeleteMedia(MODULI_STORES.CLICK_SOUNDS, id, function() { done(); });
      else done();
    });
  });

  // Storage usage (IndexedDB media)
  function updateStorageUsage() {
    moduliGetStorageUsage(function(err, r) {
      const storageUsageDiv = document.getElementById('storageUsage');
      if (!storageUsageDiv) return;
      if (err || !r) {
        storageUsageDiv.textContent = '--';
        return;
      }
      const bytes = r.bytes || 0;
      const mbUsed = (bytes / (1024 * 1024)).toFixed(2);
      // IndexedDB quota is typically hundreds of MB; show usage only
      storageUsageDiv.textContent = mbUsed + 'MB media';
      storageUsageDiv.style.color = '#888';
      storageUsageDiv.onclick = function() {
        let details = 'Media storage (IndexedDB):\n\n';
        details += 'Images: ' + (r.images ? r.images.length : 0) + '\n';
        details += 'Music: ' + (r.music ? r.music.length : 0) + '\n';
        details += 'Click sounds: ' + (r.clicks ? r.clicks.length : 0) + '\n';
        details += 'Presets with media: ' + (r.presets ? r.presets.length : 0) + '\n\n';
        details += 'Total: ' + mbUsed + 'MB';
        alert(details);
      };
    });
  }

  // Load custom fonts on page load
  updateCustomFontsList();
  updateFontFamilyDropdown();
  updateBackgroundImageInfo();
  updateClickSoundInfo();
  updateDirectoryImageInfo();
  updateLogoImageInfo();
  updateCursorInfo();
  updateSavedImagesList();
  updateSavedMusicList();
  updateStorageUsage();
  
  // Ensure default logo is loaded if none exists
  ensureDefaultLogoLoaded();
  
  // Check if we have saved music but no current music, and set the first one as current
  chrome.storage.local.get(['backgroundMusic'], function(result) {
    if (result.backgroundMusic) {
      updateMusicInfo();
      return;
    }
    moduliListMedia(MODULI_STORES.MUSIC, function(_, items) {
      if (items && items.length > 0) {
        useSavedMusic(items[0].id);
      } else {
        updateMusicInfo();
      }
    });
  });
  
  // Update storage usage when storage changes
  chrome.storage.onChanged.addListener(function(changes, namespace) {
    if (namespace === 'local') {
      updateStorageUsage();
    }
  });
  
  // Refresh preset list when popup opens (in case it was updated in another window)
  setTimeout(function() {
    loadPresetList();
  }, 100);
  
  // Also refresh preset list when storage changes
  chrome.storage.onChanged.addListener(function(changes, namespace) {
    if (namespace === 'sync' && changes.presets) {
      loadPresetList();
    }
  });
  
  // Update header text font dropdown with custom fonts
  function updateHeaderTextFontDropdown() {
    chrome.storage.local.get(['customFonts'], function(result) {
      const customFonts = result.customFonts || {};
      const headerFontSelect = document.getElementById('headerTextFont');
      
      // Remove existing custom fonts optgroup if it exists
      const existingCustomGroup = headerFontSelect.querySelector('optgroup[label="Custom Uploaded Fonts"]');
      if (existingCustomGroup) {
        existingCustomGroup.remove();
      }
      
      // Add custom fonts optgroup
      if (Object.keys(customFonts).length > 0) {
        const customGroup = document.createElement('optgroup');
        customGroup.label = 'Custom Uploaded Fonts';
        
        Object.keys(customFonts).forEach(fontName => {
          const option = document.createElement('option');
          option.value = "'" + fontName + "', sans-serif";
          option.textContent = fontName;
          customGroup.appendChild(option);
        });
        
        headerFontSelect.appendChild(customGroup);
      }
    });
  }
  
  updateHeaderTextFontDropdown();

  // Font size
  const fontSizeInput = document.getElementById('fontSize');
  const fontSizeValue = document.getElementById('fontSizeValue');
  fontSizeInput.addEventListener('input', function() {
    fontSizeValue.textContent = this.value + 'px';
    saveSetting('fontSize', parseInt(this.value));
    showStatus('Font size updated!');
  });

  // Border radius
  const borderRadiusInput = document.getElementById('borderRadius');
  const borderRadiusValue = document.getElementById('borderRadiusValue');
  borderRadiusInput.addEventListener('input', function() {
    borderRadiusValue.textContent = this.value + 'px';
    saveSetting('borderRadius', parseInt(this.value));
    showStatus('Border radius updated!');
  });

  // Spacing
  const spacingInput = document.getElementById('spacing');
  const spacingValue = document.getElementById('spacingValue');
  spacingInput.addEventListener('input', function() {
    spacingValue.textContent = this.value + 'px';
    saveSetting('spacing', parseInt(this.value));
    showStatus('Spacing updated!');
  });

  // Reset all
  document.getElementById('resetAll').addEventListener('click', function() {
    if (confirm('Are you sure you want to reset all settings?')) {
      chrome.storage.sync.clear(function() {
        loadSettings();
        showStatus('All settings reset!');
      });
    }
  });

  function loadSettings() {
    chrome.storage.sync.get([
      'theme',
      'headerColor',
      'headerTextColor',
      'backgroundColor',
      'textColor',
      'accentColor',
      'headerTabColor',
      'courseLinkColor',
      'linkColor',
      'accountBarBackgroundColor',
      'accountBarTextColor',
      'secondaryTextColor',
      'fillInsColor',
      'buttonDropdownColor',
      'alertErrorColor',
      'fontFamily',
      'headerTextFont',
      'fontSize',
      'borderRadius',
      'spacing'
    ], function(result) {
      // Migrate 'default' theme to 'light' if it exists
      if (result.theme === 'default') {
        chrome.storage.sync.set({ theme: 'light' }, function() {
          result.theme = 'light';
        });
      }
      
      // Set current theme index and display
      const themeValue = result.theme || 'light'; // Default to light if no theme set
      const index = themes.findIndex(t => t.value === themeValue);
      currentThemeIndex = index >= 0 ? index : 0;
      const theme = themes[currentThemeIndex];
      const themeDisplay = document.getElementById('themeCurrent');
      themeDisplay.textContent = theme.label;
      themeDisplay.dataset.theme = theme.value || 'light';
      
      // If no theme was set, save 'light' as the default
      if (!result.theme) {
        chrome.storage.sync.set({ theme: 'light' });
      }

      // Set color inputs
      if (result.headerColor) document.getElementById('headerColor').value = result.headerColor;
      if (result.headerTextColor) document.getElementById('headerTextColor').value = result.headerTextColor;
      if (result.backgroundColor) document.getElementById('backgroundColor').value = result.backgroundColor;
      if (result.textColor) document.getElementById('textColor').value = result.textColor;
      if (result.accentColor) document.getElementById('accentColor').value = result.accentColor;
      if (result.headerTabColor) document.getElementById('headerTabColor').value = result.headerTabColor;
      if (result.courseLinkColor) document.getElementById('courseLinkColor').value = result.courseLinkColor;
      if (result.linkColor) document.getElementById('linkColor').value = result.linkColor;
      if (result.accountBarBackgroundColor) document.getElementById('accountBarBackgroundColor').value = result.accountBarBackgroundColor;
      if (result.accountBarTextColor) document.getElementById('accountBarTextColor').value = result.accountBarTextColor;
      if (result.secondaryTextColor) document.getElementById('secondaryTextColor').value = result.secondaryTextColor;
      if (result.fillInsColor) document.getElementById('fillInsColor').value = result.fillInsColor;
      if (result.buttonDropdownColor) document.getElementById('buttonDropdownColor').value = result.buttonDropdownColor;
      if (result.alertErrorColor) document.getElementById('alertErrorColor').value = result.alertErrorColor;

      // Set font family
      if (result.fontFamily) document.getElementById('fontFamily').value = result.fontFamily;

      // Set font size
      if (result.fontSize) {
        document.getElementById('fontSize').value = result.fontSize;
        document.getElementById('fontSizeValue').textContent = result.fontSize + 'px';
      }

      // Set border radius
      if (result.borderRadius !== undefined) {
        document.getElementById('borderRadius').value = result.borderRadius;
        document.getElementById('borderRadiusValue').textContent = result.borderRadius + 'px';
      }

      // Set spacing
      if (result.spacing !== undefined) {
        document.getElementById('spacing').value = result.spacing;
        document.getElementById('spacingValue').textContent = result.spacing + 'px';
      }
    });
  }

  function saveSetting(key, value) {
    const obj = {};
    obj[key] = value;
    chrome.storage.sync.set(obj);
    sendToPopuliTab({action: 'updateStyles'});
  }

  function showStatus(message) {
    const statusEl = document.getElementById('statusMessage');
    statusEl.textContent = message;
    statusEl.classList.add('show');
    setTimeout(() => {
      statusEl.classList.remove('show');
    }, 2000);
  }

  function savePreset(name) {
    // Get all current settings from sync storage
    chrome.storage.sync.get([
      'theme',
      'headerColor',
      'headerTextColor',
      'backgroundColor',
      'textColor',
      'accentColor',
      'headerTabColor',
      'courseLinkColor',
      'linkColor',
      'accountBarBackgroundColor',
      'accountBarTextColor',
      'secondaryTextColor',
      'fillInsColor',
      'buttonDropdownColor',
      'alertErrorColor',
      'fontFamily',
      'headerTextFont',
      'fontSize',
      'borderRadius',
      'spacing'
    ], function(result) {
      chrome.storage.local.get(['backgroundImage', 'backgroundMusic', 'clickSound', 'directoryImage', 'logoImage', 'cursor'], function(localResult) {
        let musicEnabled = false;
        let musicVolume = 0.5;
        if (localResult.backgroundMusic) {
          musicEnabled = localResult.backgroundMusic.enabled === true;
          musicVolume = localResult.backgroundMusic.volume !== undefined ? localResult.backgroundMusic.volume : 0.5;
        }
        // Migrate 'default' theme to 'light' if it exists
        const themeValue = (result.theme === 'default' || !result.theme) ? 'light' : result.theme;
        
        const presetData = {
          ...result,
          theme: themeValue, // Ensure 'default' is converted to 'light'
          hasBackgroundImage: !!(localResult.backgroundImage && (localResult.backgroundImage.id || localResult.backgroundImage.data)),
          hasBackgroundMusic: !!localResult.backgroundMusic,
          hasClickSound: !!(localResult.clickSound && (localResult.clickSound.id || localResult.clickSound.data)),
          hasDirectoryImage: !!(localResult.directoryImage && (localResult.directoryImage.id || localResult.directoryImage.data)),
          hasLogoImage: !!(localResult.logoImage && (localResult.logoImage.id || localResult.logoImage.data)),
          hasCursor: !!(localResult.cursor && (localResult.cursor.normalId || localResult.cursor.normalData)),
          cursorSize: (localResult.cursor && localResult.cursor.size) || 32,
          musicEnabled: musicEnabled,
          musicVolume: musicVolume
        };
        
        chrome.storage.sync.get(['presets'], function(data) {
          const presets = data.presets || {};
          presets[name] = presetData;
          chrome.storage.sync.set({ presets: presets }, function() {
            if (chrome.runtime.lastError) {
              showStatus('Error saving preset: ' + chrome.runtime.lastError.message);
              return;
            }
            const presetMedia = {};
            let pending = 0;
            function checkDone() {
              if (--pending <= 0) {
                moduliPutPresetMedia(name, presetMedia, function(err) {
                  document.getElementById('presetName').value = '';
                  loadPresetList();
                  showStatus(err ? 'Preset saved, but media error: ' + err : 'Preset "' + name + '" saved!');
                });
              }
            }
            if (localResult.backgroundImage && localResult.backgroundImage.id) {
              pending++;
              moduliGetMedia(MODULI_STORES.IMAGES, localResult.backgroundImage.id, function(_, item) {
                if (item) presetMedia.backgroundImage = item;
                checkDone();
              });
            }
            if (localResult.backgroundMusic && localResult.backgroundMusic.id) {
              pending++;
              moduliGetMedia(MODULI_STORES.MUSIC, localResult.backgroundMusic.id, function(_, item) {
                if (item) presetMedia.backgroundMusic = { ...item, enabled: musicEnabled, volume: musicVolume };
                checkDone();
              });
            }
            if (localResult.clickSound && localResult.clickSound.id) {
              pending++;
              moduliGetMedia(MODULI_STORES.CLICK_SOUNDS, localResult.clickSound.id, function(_, item) {
                if (item) {
                  presetMedia.clickSound = { 
                    ...item, 
                    cooldown: localResult.clickSound.cooldown !== undefined ? localResult.clickSound.cooldown : 0 
                  };
                }
                checkDone();
              });
            }
            if (localResult.directoryImage && localResult.directoryImage.id) {
              pending++;
              moduliGetMedia(MODULI_STORES.IMAGES, localResult.directoryImage.id, function(_, item) {
                if (item) {
                  presetMedia.directoryImage = { ...item, scale: localResult.directoryImage.scale, x: localResult.directoryImage.x, y: localResult.directoryImage.y };
                }
                checkDone();
              });
            }
            if (localResult.logoImage && localResult.logoImage.id) {
              pending++;
              moduliGetMedia(MODULI_STORES.IMAGES, localResult.logoImage.id, function(_, item) {
                if (item) presetMedia.logoImage = item;
                checkDone();
              });
            }
            if (localResult.cursor && localResult.cursor.normalId) {
              const size = localResult.cursor.size || 32;
              const normId = localResult.cursor.normalId;
              const clickId = localResult.cursor.clickingId;
              pending++;
              moduliGetMedia(MODULI_STORES.IMAGES, normId, function(_, item) {
                if (item) presetMedia.cursorNormal = item;
                presetMedia.cursorSize = size;
                if (clickId) {
                  pending++;
                  moduliGetMedia(MODULI_STORES.IMAGES, clickId, function(_, cItem) {
                    if (cItem) presetMedia.cursorClicking = cItem;
                    checkDone();
                  });
                }
                checkDone();
              });
            }
            if (pending === 0) {
              moduliPutPresetMedia(name, presetMedia, function(err) {
                document.getElementById('presetName').value = '';
                loadPresetList();
                showStatus(err ? 'Preset saved, but media error: ' + err : 'Preset "' + name + '" saved!');
              });
            }
          });
        });
      });
    });
  }

  function loadPreset(name) {
    chrome.storage.sync.get(['presets'], function(data) {
      const presets = data.presets || {};
      const preset = presets[name];
      
      if (!preset) {
        showStatus('Preset not found');
        return;
      }

      // Clear ALL settings first to prevent bleeding from previous presets
      const allSettingsToClear = [
        'theme',
        'headerColor',
        'headerTextColor',
        'backgroundColor',
        'textColor',
        'accentColor',
        'headerTabColor',
        'courseLinkColor',
        'linkColor',
        'accountBarBackgroundColor',
        'accountBarTextColor',
        'secondaryTextColor',
        'fillInsColor',
      'buttonDropdownColor',
      'alertErrorColor',
      'fontFamily',
      'headerTextFont',
      'fontSize',
      'borderRadius',
      'spacing'
    ];

      chrome.storage.sync.remove(allSettingsToClear, function() {
        // Now apply all settings from preset
        const settingsToApply = {};
        if (preset.theme !== undefined) {
          // Migrate 'default' theme to 'light' if it exists in preset
          settingsToApply.theme = (preset.theme === 'default') ? 'light' : preset.theme;
        }
        if (preset.headerColor !== undefined) settingsToApply.headerColor = preset.headerColor;
        if (preset.headerTextColor !== undefined) settingsToApply.headerTextColor = preset.headerTextColor;
        if (preset.backgroundColor !== undefined) settingsToApply.backgroundColor = preset.backgroundColor;
        if (preset.textColor !== undefined) settingsToApply.textColor = preset.textColor;
        if (preset.accentColor !== undefined) settingsToApply.accentColor = preset.accentColor;
        if (preset.headerTabColor !== undefined) settingsToApply.headerTabColor = preset.headerTabColor;
        if (preset.courseLinkColor !== undefined) settingsToApply.courseLinkColor = preset.courseLinkColor;
        if (preset.linkColor !== undefined) settingsToApply.linkColor = preset.linkColor;
        if (preset.accountBarBackgroundColor !== undefined) settingsToApply.accountBarBackgroundColor = preset.accountBarBackgroundColor;
        if (preset.accountBarTextColor !== undefined) settingsToApply.accountBarTextColor = preset.accountBarTextColor;
        if (preset.secondaryTextColor !== undefined) settingsToApply.secondaryTextColor = preset.secondaryTextColor;
        if (preset.fillInsColor !== undefined) settingsToApply.fillInsColor = preset.fillInsColor;
        if (preset.buttonDropdownColor !== undefined) settingsToApply.buttonDropdownColor = preset.buttonDropdownColor;
        if (preset.alertErrorColor !== undefined) settingsToApply.alertErrorColor = preset.alertErrorColor;
        if (preset.fontFamily !== undefined) settingsToApply.fontFamily = preset.fontFamily;
        if (preset.headerTextFont !== undefined) settingsToApply.headerTextFont = preset.headerTextFont;
        if (preset.fontSize !== undefined) settingsToApply.fontSize = preset.fontSize;
        if (preset.borderRadius !== undefined) settingsToApply.borderRadius = preset.borderRadius;
        if (preset.spacing !== undefined) settingsToApply.spacing = preset.spacing;

        chrome.storage.sync.set(settingsToApply, function() {
          chrome.storage.local.remove(['backgroundImage', 'backgroundMusic', 'clickSound', 'directoryImage', 'logoImage', 'cursor'], function() {
            sendToPopuliTab({ action: 'removeMusic' });
            sendToPopuliTab({ action: 'removeBackgroundImage' });
            sendToPopuliTab({ action: 'removeClickSound' });
            sendToPopuliTab({ action: 'removeDirectoryImage' });
            sendToPopuliTab({ action: 'removeCursor' });

            moduliGetPresetMedia(name, function(err, presetMedia) {
              const pm = presetMedia || {};
              const localSettings = {};
              const toSend = { bgImg: null, music: null, click: null, dirImg: null, logoImg: null, cursor: null };
              
              function apply() {
                chrome.storage.local.set(localSettings, function() {
                  setTimeout(function() {
                    if (toSend.bgImg) sendToPopuliTab({ action: 'loadBackgroundImage', imageInfo: toSend.bgImg });
                    else sendToPopuliTab({ action: 'removeBackgroundImage' });
                    if (toSend.music) sendToPopuliTab({ action: 'loadMusic', musicData: toSend.music.data, musicEnabled: preset.musicEnabled !== undefined ? preset.musicEnabled : false, musicVolume: preset.musicVolume !== undefined ? preset.musicVolume : 0.5 });
                    else sendToPopuliTab({ action: 'removeMusic' });
                    if (toSend.click) sendToPopuliTab({ action: 'loadClickSound', clickSoundData: toSend.click.data, clickSoundVolume: toSend.click.volume !== undefined ? toSend.click.volume : 0.5, clickSoundEnabled: toSend.click.enabled !== false, clickSoundCooldown: toSend.click.cooldown !== undefined ? toSend.click.cooldown : 0 });
                    else sendToPopuliTab({ action: 'removeClickSound' });
                    if (toSend.dirImg) sendToPopuliTab({ action: 'loadDirectoryImage', imageInfo: toSend.dirImg });
                    else sendToPopuliTab({ action: 'removeDirectoryImage' });
                    if (toSend.logoImg) sendToPopuliTab({ action: 'loadLogoImage', imageInfo: toSend.logoImg });
                    else sendToPopuliTab({ action: 'removeLogoImage' });
                    if (toSend.cursor) sendToPopuliTab({ action: 'loadCursor', normalData: toSend.cursor.normalData, clickingData: toSend.cursor.clickingData, size: toSend.cursor.size });
                    else sendToPopuliTab({ action: 'removeCursor' });
                  }, 200);
                  updateBackgroundImageInfo();
                  updateMusicInfo();
                  updateClickSoundInfo();
                  updateDirectoryImageInfo();
                  updateLogoImageInfo();
                  updateCursorInfo();
                  if (preset.theme !== undefined) {
                    // Migrate 'default' theme to 'light' if it exists in preset
                    let themeValue = preset.theme === 'default' ? 'light' : (preset.theme || 'light');
                    const idx = themes.findIndex(function(t) { return t.value === themeValue; });
                    if (idx >= 0) {
                      currentThemeIndex = idx;
                      const theme = themes[currentThemeIndex];
                      const themeDisplay = document.getElementById('themeCurrent');
                      themeDisplay.textContent = theme.label;
                      themeDisplay.dataset.theme = theme.value || 'light';
                    }
                  }
                  loadSettings();
                  showStatus('Preset "' + name + '" loaded!');
                });
              }
              
              let pending = 0;
              function done() { if (--pending <= 0) apply(); }
              
              // Helper function to find existing media by fileName and size to avoid duplicates
              function findExistingMedia(store, fileName, size, cb) {
                moduliListMedia(store, function(err, items) {
                  if (err || !items) {
                    cb(null);
                    return;
                  }
                  // Find item with matching fileName and size
                  const found = items.find(function(item) {
                    return item.fileName === fileName && item.size === size;
                  });
                  cb(found ? found.id : null);
                });
              }
              
              if (preset.hasBackgroundImage && pm.backgroundImage && pm.backgroundImage.data) {
                pending++;
                findExistingMedia(MODULI_STORES.IMAGES, pm.backgroundImage.fileName, pm.backgroundImage.size, function(existingId) {
                  const id = existingId || 'img_preset_' + Date.now();
                  pm.backgroundImage.id = id;
                  if (!existingId) {
                    // Only put if it doesn't exist
                    moduliPutMedia(MODULI_STORES.IMAGES, pm.backgroundImage, function() {
                      localSettings.backgroundImage = { id: id };
                      toSend.bgImg = pm.backgroundImage;
                      done();
                    });
                  } else {
                    // Reuse existing
                    localSettings.backgroundImage = { id: id };
                    toSend.bgImg = pm.backgroundImage;
                    done();
                  }
                });
              }
              if (preset.hasBackgroundMusic && pm.backgroundMusic && pm.backgroundMusic.data) {
                pending++;
                findExistingMedia(MODULI_STORES.MUSIC, pm.backgroundMusic.fileName, pm.backgroundMusic.size, function(existingId) {
                  const id = existingId || 'music_preset_' + Date.now();
                  pm.backgroundMusic.id = id;
                  if (!existingId) {
                    moduliPutMedia(MODULI_STORES.MUSIC, pm.backgroundMusic, function() {
                      localSettings.backgroundMusic = { id: id, fileName: pm.backgroundMusic.fileName, enabled: preset.musicEnabled !== undefined ? preset.musicEnabled : false, volume: preset.musicVolume !== undefined ? preset.musicVolume : 0.5 };
                      toSend.music = pm.backgroundMusic;
                      done();
                    });
                  } else {
                    localSettings.backgroundMusic = { id: id, fileName: pm.backgroundMusic.fileName, enabled: preset.musicEnabled !== undefined ? preset.musicEnabled : false, volume: preset.musicVolume !== undefined ? preset.musicVolume : 0.5 };
                    toSend.music = pm.backgroundMusic;
                    done();
                  }
                });
              }
              if (preset.hasClickSound && pm.clickSound && pm.clickSound.data) {
                pending++;
                findExistingMedia(MODULI_STORES.CLICK_SOUNDS, pm.clickSound.fileName, pm.clickSound.size, function(existingId) {
                  const id = existingId || 'click_preset_' + Date.now();
                  pm.clickSound.id = id;
                  if (!existingId) {
                    moduliPutMedia(MODULI_STORES.CLICK_SOUNDS, pm.clickSound, function() {
                      localSettings.clickSound = { id: id, fileName: pm.clickSound.fileName, volume: pm.clickSound.volume !== undefined ? pm.clickSound.volume : 0.5, enabled: pm.clickSound.enabled !== false, cooldown: pm.clickSound.cooldown !== undefined ? pm.clickSound.cooldown : 0 };
                      toSend.click = pm.clickSound;
                      done();
                    });
                  } else {
                    localSettings.clickSound = { id: id, fileName: pm.clickSound.fileName, volume: pm.clickSound.volume !== undefined ? pm.clickSound.volume : 0.5, enabled: pm.clickSound.enabled !== false, cooldown: pm.clickSound.cooldown !== undefined ? pm.clickSound.cooldown : 0 };
                    toSend.click = pm.clickSound;
                    done();
                  }
                });
              }
              if (preset.hasDirectoryImage && pm.directoryImage && pm.directoryImage.data) {
                pending++;
                findExistingMedia(MODULI_STORES.IMAGES, pm.directoryImage.fileName, pm.directoryImage.size, function(existingId) {
                  const id = existingId || 'dir_preset_' + Date.now();
                  const di = { ...pm.directoryImage, id: id, scale: pm.directoryImage.scale !== undefined ? pm.directoryImage.scale : 100, x: pm.directoryImage.x !== undefined ? pm.directoryImage.x : 20, y: pm.directoryImage.y !== undefined ? pm.directoryImage.y : 0 };
                  if (!existingId) {
                    moduliPutMedia(MODULI_STORES.IMAGES, di, function() {
                      localSettings.directoryImage = { id: id, scale: di.scale, x: di.x, y: di.y };
                      toSend.dirImg = di;
                      done();
                    });
                  } else {
                    localSettings.directoryImage = { id: id, scale: di.scale, x: di.x, y: di.y };
                    toSend.dirImg = di;
                    done();
                  }
                });
              }
              if (preset.hasLogoImage && pm.logoImage && pm.logoImage.data) {
                pending++;
                findExistingMedia(MODULI_STORES.IMAGES, pm.logoImage.fileName, pm.logoImage.size, function(existingId) {
                  const id = existingId || 'logo_preset_' + Date.now();
                  pm.logoImage.id = id;
                  if (!existingId) {
                    moduliPutMedia(MODULI_STORES.IMAGES, pm.logoImage, function() {
                      localSettings.logoImage = { id: id };
                      toSend.logoImg = pm.logoImage;
                      done();
                    });
                  } else {
                    localSettings.logoImage = { id: id };
                    toSend.logoImg = pm.logoImage;
                    done();
                  }
                });
              }
              if (preset.hasCursor && pm.cursorNormal && pm.cursorNormal.data) {
                pending++;
                const cursorSize = preset.cursorSize || pm.cursorSize || 32;
                findExistingMedia(MODULI_STORES.IMAGES, pm.cursorNormal.fileName, pm.cursorNormal.size, function(existingNormId) {
                  const normId = existingNormId || 'cursor_normal_' + Date.now();
                  pm.cursorNormal.id = normId;
                  function finish(clickId, clickData) {
                    localSettings.cursor = { normalId: normId, clickingId: clickId || undefined, size: cursorSize };
                    toSend.cursor = { normalData: pm.cursorNormal.data, clickingData: clickData || undefined, size: cursorSize };
                    done();
                  }
                  function doClick() {
                    if (pm.cursorClicking && pm.cursorClicking.data) {
                      findExistingMedia(MODULI_STORES.IMAGES, pm.cursorClicking.fileName, pm.cursorClicking.size, function(existingClickId) {
                        const clickId = existingClickId || 'cursor_click_' + Date.now();
                        pm.cursorClicking.id = clickId;
                        if (!existingClickId) {
                          moduliPutMedia(MODULI_STORES.IMAGES, pm.cursorClicking, function() {
                            finish(clickId, pm.cursorClicking.data);
                          });
                        } else {
                          finish(clickId, pm.cursorClicking.data);
                        }
                      });
                    } else {
                      finish();
                    }
                  }
                  if (!existingNormId) {
                    moduliPutMedia(MODULI_STORES.IMAGES, pm.cursorNormal, function() {
                      doClick();
                    });
                  } else {
                    doClick();
                  }
                });
              }
              if (pending === 0) apply();
            });
          });
        });
      });
    });
  }

  function deletePreset(name) {
    chrome.storage.sync.get(['presets'], function(data) {
      const presets = data.presets || {};
      delete presets[name];
      chrome.storage.sync.set({ presets: presets }, function() {
        moduliDeletePresetMedia(name, function() {
          document.getElementById('presetSelect').value = '';
          document.getElementById('deletePreset').style.display = 'none';
          loadPresetList();
          showStatus('Preset "' + name + '" deleted!');
        });
      });
    });
  }

  function loadPresetList() {
    chrome.storage.sync.get(['presets'], function(data) {
      if (chrome.runtime.lastError) {
        console.error('Error loading presets:', chrome.runtime.lastError);
        return;
      }
      
      const presets = data.presets || {};
      const presetSelect = document.getElementById('presetSelect');
      
      if (!presetSelect) {
        console.error('Preset select element not found');
        return;
      }
      
      // Clear existing options except the first one
      presetSelect.innerHTML = '<option value="">-- Select a preset --</option>';
      
      // Add all saved presets
      const presetNames = Object.keys(presets).sort();
      if (presetNames.length === 0) {
        // No presets saved yet
        return;
      }
      
      presetNames.forEach(name => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        presetSelect.appendChild(option);
      });
    });
  }
  
  // Ensure default logo is loaded if none exists
  function ensureDefaultLogoLoaded() {
    chrome.storage.local.get(['logoImage'], function(result) {
      if (!result.logoImage) {
        // No logo set, load default
        loadDefaultShieldLogo(true); // silent mode - don't show status
      }
    });
  }
  
  // Add default logo to all existing presets
  function ensureDefaultLogoInPresets() {
    chrome.storage.sync.get(['presets'], function(data) {
      const presets = data.presets || {};
      let hasChanges = false;
      
      // First, ensure default logo is in IndexedDB
      const logoUrl = chrome.runtime.getURL('UatxFixed.png');
      fetch(logoUrl)
        .then(response => {
          if (!response.ok) return;
          return response.blob();
        })
        .then(blob => {
          if (!blob) return;
          const reader = new FileReader();
          reader.onload = function(e) {
            const logoId = 'logo_default_shield';
            const imageInfo = {
              id: logoId,
              data: e.target.result,
              fileName: 'UatxFixed.png',
              type: 'image/png',
              size: blob.size
            };
            // Store default logo in IndexedDB
            moduliPutMedia(MODULI_STORES.IMAGES, imageInfo, function(err) {
              if (err) {
                console.log('Mod-uli: Error storing default logo:', err);
                return;
              }
              
              // Now update all presets to include default logo
              const presetNames = Object.keys(presets);
              let updatedCount = 0;
              
              presetNames.forEach(function(presetName) {
                const preset = presets[presetName];
                if (!preset.hasLogoImage) {
                  // Preset doesn't have logo, add default
                  preset.hasLogoImage = true;
                  hasChanges = true;
                  updatedCount++;
                  
                  // Also update preset media in IndexedDB
                  moduliGetPresetMedia(presetName, function(err, presetMedia) {
                    if (!err && presetMedia) {
                      presetMedia.logoImage = imageInfo;
                      moduliPutPresetMedia(presetName, presetMedia, function() {});
                    } else {
                      // No preset media yet, create it
                      moduliPutPresetMedia(presetName, { logoImage: imageInfo }, function() {});
                    }
                  });
                }
              });
              
              if (hasChanges) {
                chrome.storage.sync.set({ presets: presets }, function() {
                  if (updatedCount > 0) {
                    console.log('Mod-uli: Added default logo to ' + updatedCount + ' preset(s)');
                  }
                });
              }
            });
          };
          reader.readAsDataURL(blob);
        })
        .catch(err => {
          console.log('Mod-uli: Error loading default logo for presets:', err);
        });
    });
  }
});
