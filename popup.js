// Popup script for Mod-uli

document.addEventListener('DOMContentLoaded', function() {
  // Define all available themes
  const themes = [
    { value: '', label: 'Default' },
    { value: 'dark', label: 'Dark' },
    { value: 'light', label: 'Light' },
    { value: 'blue', label: 'Blue' },
    { value: 'green', label: 'Green' }
  ];

  let currentThemeIndex = 0;

  // Load saved settings
  loadSettings();
  loadPresetList();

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
    themeDisplay.dataset.theme = theme.value || 'default';
    
    // Save theme first, then clear custom settings (preserve theme during clear)
    saveSetting('theme', theme.value);
    
    // Clear background image, music, click sound, and directory image when switching to default presets
    chrome.storage.local.remove(['backgroundImage', 'backgroundMusic', 'clickSound', 'directoryImage'], function() {
      // Send message to content script to remove background image, music, click sound, and directory image
      chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {action: 'removeMusic'});
          chrome.tabs.sendMessage(tabs[0].id, {action: 'removeBackgroundImage'});
          chrome.tabs.sendMessage(tabs[0].id, {action: 'removeClickSound'});
          chrome.tabs.sendMessage(tabs[0].id, {action: 'removeDirectoryImage'});
        }
      });
      updateBackgroundImageInfo();
      updateMusicInfo();
      updateClickSoundInfo();
      updateDirectoryImageInfo();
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
  document.querySelectorAll('.reset-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      const setting = this.dataset.reset;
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
    
    // Check file size (limit to 3MB for images to avoid quota issues)
    const maxSize = 3 * 1024 * 1024; // 3MB
    if (file.size > maxSize) {
      showStatus('File too large. Please use an image smaller than 3MB to avoid storage quota issues.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const imageData = e.target.result;
      
      // Check data URL size
      const dataUrlSize = imageData.length;
      const estimatedStorageSize = dataUrlSize * 1.5;
      
      if (estimatedStorageSize > 8 * 1024 * 1024) {
        showStatus('File too large after conversion. Please use a smaller file (< 3MB original size).');
        return;
      }
      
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
      
      // Save to library
      chrome.storage.local.get(['savedImages'], function(result) {
        const savedImages = result.savedImages || {};
        
        // Check total storage size
        let totalSize = 0;
        Object.keys(savedImages).forEach(id => {
          if (savedImages[id].dataUrlSize) {
            totalSize += savedImages[id].dataUrlSize;
          } else if (savedImages[id].data) {
            totalSize += savedImages[id].data.length;
          }
        });
        totalSize += dataUrlSize;
        
        if (totalSize > 8 * 1024 * 1024) {
          showStatus('Storage quota would be exceeded. Please delete some saved images first.');
          return;
        }
        
        savedImages[imageId] = imageInfo;
        chrome.storage.local.set({ savedImages: savedImages }, function() {
          if (chrome.runtime.lastError) {
            if (chrome.runtime.lastError.message && chrome.runtime.lastError.message.includes('quota')) {
              showStatus('Storage quota exceeded! Please delete some saved images first.');
            } else {
              showStatus('Error saving image: ' + chrome.runtime.lastError.message);
            }
            console.error('Mod-uli: Error saving image:', chrome.runtime.lastError);
            return;
          }
          
          // Set as current image
          chrome.storage.local.set({ backgroundImage: imageInfo }, function() {
            if (chrome.runtime.lastError) {
              if (chrome.runtime.lastError.message && chrome.runtime.lastError.message.includes('quota')) {
                showStatus('Storage quota exceeded! Please delete some saved images first.');
              } else {
                showStatus('Error setting current image: ' + chrome.runtime.lastError.message);
              }
              console.error('Mod-uli: Error setting background image:', chrome.runtime.lastError);
            } else {
              showStatus('Background image uploaded and saved!');
              updateBackgroundImageInfo();
              updateSavedImagesList();
            }
          });
        });
      });
    };
    
    reader.readAsDataURL(file);
  }
  
  function updateBackgroundImageInfo() {
    chrome.storage.local.get(['backgroundImage'], function(result) {
      const infoDiv = document.getElementById('backgroundImageInfo');
      const removeBtn = document.getElementById('removeBackgroundImage');
      
      if (result.backgroundImage) {
        infoDiv.textContent = 'Current: ' + result.backgroundImage.fileName;
        removeBtn.style.display = 'block';
      } else {
        infoDiv.textContent = '';
        removeBtn.style.display = 'none';
      }
    });
  }
  
  function updateSavedImagesList() {
    chrome.storage.local.get(['savedImages', 'backgroundImage'], function(result) {
      const savedImages = result.savedImages || {};
      const currentImage = result.backgroundImage;
      const listDiv = document.getElementById('savedImagesList');
      const select = document.getElementById('savedBackgroundImageSelect');
      
      // Update select dropdown
      select.innerHTML = '<option value="">-- Select saved image --</option>';
      Object.keys(savedImages).forEach(imageId => {
        const img = savedImages[imageId];
        const option = document.createElement('option');
        option.value = imageId;
        option.textContent = img.fileName + (currentImage && currentImage.id === imageId ? ' (current)' : '');
        if (currentImage && currentImage.id === imageId) {
          option.selected = true;
        }
        select.appendChild(option);
      });
      
      // Update list display
      const imageKeys = Object.keys(savedImages);
      if (imageKeys.length === 0) {
        listDiv.textContent = 'No saved images';
      } else {
        listDiv.innerHTML = imageKeys.map(imageId => {
          const img = savedImages[imageId];
          const isCurrent = currentImage && currentImage.id === imageId;
          return `<div style="display: flex; justify-content: space-between; align-items: center; padding: 5px; margin-bottom: 3px; background: ${isCurrent ? '#e8f4f8' : '#f9f9f9'}; border-radius: 4px;">
            <span>${img.fileName}</span>
            <div>
              <button class="use-image-btn" data-id="${imageId}" style="font-size: 9px; padding: 2px 6px; margin-right: 3px;">Use</button>
              <button class="delete-image-btn" data-id="${imageId}" style="font-size: 9px; padding: 2px 6px; background: #ff4757; color: white; border: none;">Delete</button>
            </div>
          </div>`;
        }).join('');
        
        // Add event listeners
        listDiv.querySelectorAll('.use-image-btn').forEach(btn => {
          btn.addEventListener('click', function() {
            const imageId = this.getAttribute('data-id');
            useSavedImage(imageId);
          });
        });
        
        listDiv.querySelectorAll('.delete-image-btn').forEach(btn => {
          btn.addEventListener('click', function() {
            const imageId = this.getAttribute('data-id');
            deleteSavedImage(imageId);
          });
        });
      }
    });
  }
  
  function useSavedImage(imageId) {
    chrome.storage.local.get(['savedImages'], function(result) {
      const savedImages = result.savedImages || {};
      const image = savedImages[imageId];
      if (image) {
        // Check if the data is too large before saving
        if (image.data && image.data.length > 8 * 1024 * 1024) {
          showStatus('Image file is too large for storage. Please delete and re-upload a smaller file.');
          return;
        }
        
        chrome.storage.local.set({ backgroundImage: image }, function() {
          if (chrome.runtime.lastError) {
            const errorMsg = chrome.runtime.lastError.message || '';
            if (errorMsg.includes('quota') || errorMsg.includes('QUOTA')) {
              showStatus('Storage quota exceeded! Please delete some saved images/music first.');
            } else {
              showStatus('Error applying image: ' + errorMsg);
            }
            console.error('Mod-uli: Error setting background image:', chrome.runtime.lastError);
          } else {
            showStatus('Image applied!');
            updateBackgroundImageInfo();
            updateSavedImagesList();
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {action: 'loadBackgroundImage', imageInfo: image});
              }
            });
          }
        });
      }
    });
  }
  
  function deleteSavedImage(imageId) {
    chrome.storage.local.get(['savedImages', 'backgroundImage'], function(result) {
      const savedImages = result.savedImages || {};
      const currentImage = result.backgroundImage;
      
      delete savedImages[imageId];
      chrome.storage.local.set({ savedImages: savedImages }, function() {
        // If deleted image was current, clear it
        if (currentImage && currentImage.id === imageId) {
          chrome.storage.local.remove('backgroundImage', function() {
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {action: 'removeBackgroundImage'});
              }
            });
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
    chrome.storage.local.remove('directoryImage', function() {
      chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {action: 'removeDirectoryImage'});
        }
      });
      updateDirectoryImageInfo();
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
    
    // Check file size (limit to 3MB for images to avoid quota issues)
    const maxSize = 3 * 1024 * 1024; // 3MB
    if (file.size > maxSize) {
      showStatus('File too large. Please use an image smaller than 3MB to avoid storage quota issues.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const imageData = e.target.result;
      
      // Check data URL size
      const dataUrlSize = imageData.length;
      const estimatedStorageSize = dataUrlSize * 1.5;
      
      if (estimatedStorageSize > 8 * 1024 * 1024) {
        showStatus('File too large after conversion. Please use a smaller file (< 3MB original size).');
        return;
      }
      
      const imageInfo = {
        data: imageData,
        fileName: file.name,
        type: file.type,
        size: file.size,
        dataUrlSize: dataUrlSize,
        dateAdded: Date.now(),
        scale: 100, // Default scale
        x: 20, // Default X position (right side)
        y: 0 // Default Y position (centered)
      };
      
      // Save directory image
      chrome.storage.local.set({ directoryImage: imageInfo }, function() {
        if (chrome.runtime.lastError) {
          if (chrome.runtime.lastError.message && chrome.runtime.lastError.message.includes('quota')) {
            showStatus('Storage quota exceeded! Please delete some saved images first.');
          } else {
            showStatus('Error saving directory image: ' + chrome.runtime.lastError.message);
          }
          console.error('Mod-uli: Error saving directory image:', chrome.runtime.lastError);
        } else {
          showStatus('Directory image uploaded!');
          updateDirectoryImageInfo();
          // Send message to content script to apply the image
          chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
            if (tabs[0]) {
              chrome.tabs.sendMessage(tabs[0].id, {action: 'loadDirectoryImage', imageInfo: imageInfo});
            }
          });
        }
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
      
      if (result.directoryImage) {
        infoDiv.textContent = 'Current: ' + result.directoryImage.fileName;
        removeBtn.style.display = 'block';
        controlsDiv.style.display = 'block';
        
        // Set scale value
        const scale = result.directoryImage.scale !== undefined ? result.directoryImage.scale : 100;
        scaleInput.value = scale;
        scaleValue.textContent = scale + '%';
        
        // Set X position value
        const xPos = result.directoryImage.x !== undefined ? result.directoryImage.x : 20;
        xInput.value = xPos;
        xValue.textContent = xPos + 'px';
        
        // Set Y position value
        const yPos = result.directoryImage.y !== undefined ? result.directoryImage.y : 0;
        yInput.value = yPos;
        yValue.textContent = yPos + 'px';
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
            // Send message to content script to update scale
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {action: 'updateDirectoryImagePosition', scale: scale, x: result.directoryImage.x !== undefined ? result.directoryImage.x : 20, y: result.directoryImage.y !== undefined ? result.directoryImage.y : 0});
              }
            });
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
            // Send message to content script to update position
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {action: 'updateDirectoryImagePosition', scale: result.directoryImage.scale !== undefined ? result.directoryImage.scale : 100, x: xPos, y: result.directoryImage.y !== undefined ? result.directoryImage.y : 0});
              }
            });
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
            // Send message to content script to update position
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {action: 'updateDirectoryImagePosition', scale: result.directoryImage.scale !== undefined ? result.directoryImage.scale : 100, x: result.directoryImage.x !== undefined ? result.directoryImage.x : 20, y: yPos});
              }
            });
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
    
    // Check file size (limit to 5MB for audio to avoid quota issues)
    // Data URLs are ~33% larger than original file
    const maxSize = 5 * 1024 * 1024; // 5MB
    if (file.size > maxSize) {
      showStatus('File too large. Please use an audio file smaller than 5MB to avoid storage quota issues.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const audioData = e.target.result;
      
      // Check data URL size (data URLs are larger than original)
      const dataUrlSize = audioData.length;
      const estimatedStorageSize = dataUrlSize * 1.5; // Rough estimate with JSON overhead
      
      if (estimatedStorageSize > 8 * 1024 * 1024) {
        showStatus('File too large after conversion. Please use a smaller file (< 5MB original size).');
        return;
      }
      
      const audioInfo = {
        data: audioData,
        fileName: file.name,
        type: file.type,
        size: file.size,
        dataUrlSize: dataUrlSize
      };
      
      // Set default volume and enable by default - explicitly set as boolean
      audioInfo.volume = 0.5;
      audioInfo.enabled = true; // Explicitly true, not just truthy
      
      // Save to library
      const musicId = 'music_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      audioInfo.id = musicId;
      audioInfo.dateAdded = Date.now();
      
      chrome.storage.local.get(['savedMusic'], function(result) {
        const savedMusic = result.savedMusic || {};
        
        // Check total storage size before adding
        let totalSize = 0;
        Object.keys(savedMusic).forEach(id => {
          if (savedMusic[id].dataUrlSize) {
            totalSize += savedMusic[id].dataUrlSize;
          } else if (savedMusic[id].data) {
            totalSize += savedMusic[id].data.length;
          }
        });
        totalSize += dataUrlSize;
        
        if (totalSize > 8 * 1024 * 1024) {
          showStatus('Storage quota would be exceeded. Please delete some saved music first.');
          return;
        }
        
        savedMusic[musicId] = audioInfo;
        
        // Save to library first
        chrome.storage.local.set({ savedMusic: savedMusic }, function() {
          if (chrome.runtime.lastError) {
            if (chrome.runtime.lastError.message && chrome.runtime.lastError.message.includes('quota')) {
              showStatus('Storage quota exceeded! Please delete some saved music first.');
              console.error('Mod-uli: Quota exceeded:', chrome.runtime.lastError);
            } else {
              showStatus('Error saving music: ' + chrome.runtime.lastError.message);
              console.error('Mod-uli: Error saving music:', chrome.runtime.lastError);
            }
            return;
          }
          
          // Now set as current music - store reference, not full data to save space
          // The content script will look up the data from savedMusic if needed
          const currentMusicRef = {
            id: musicId,
            fileName: audioInfo.fileName,
            enabled: audioInfo.enabled,
            volume: audioInfo.volume
          };
          
          chrome.storage.local.set({ backgroundMusic: currentMusicRef }, function() {
            if (chrome.runtime.lastError) {
              if (chrome.runtime.lastError.message && chrome.runtime.lastError.message.includes('quota')) {
                showStatus('Storage quota exceeded! Please delete some saved music first.');
              } else {
                showStatus('Error setting current music: ' + chrome.runtime.lastError.message);
              }
              console.error('Mod-uli: Error setting background music:', chrome.runtime.lastError);
            } else {
              console.log('Mod-uli: Music saved to library and set as current');
              showStatus('Background music uploaded and saved!');
              updateMusicInfo();
              updateSavedMusicList();
              // Send message to load music directly
              chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                if (tabs[0]) {
                  chrome.tabs.sendMessage(tabs[0].id, {action: 'loadMusic', musicData: audioInfo.data});
                }
              });
            }
          });
        });
      });
    };
    
    reader.readAsDataURL(file);
  }
  
  function updateMusicInfo() {
    chrome.storage.local.get(['backgroundMusic', 'savedMusic'], function(result) {
      const infoDiv = document.getElementById('musicInfo');
      const volumeInput = document.getElementById('musicVolume');
      const volumeValue = document.getElementById('musicVolumeValue');
      
      console.log('Mod-uli: updateMusicInfo - backgroundMusic exists:', !!result.backgroundMusic, 'savedMusic count:', result.savedMusic ? Object.keys(result.savedMusic).length : 0);
      
      // Get actual music data (might be reference to savedMusic)
      let currentMusic = result.backgroundMusic;
      if (currentMusic && currentMusic.id && !currentMusic.data && result.savedMusic && result.savedMusic[currentMusic.id]) {
        // It's a reference - get full data from savedMusic
        currentMusic = {
          ...result.savedMusic[currentMusic.id],
          enabled: currentMusic.enabled !== undefined ? currentMusic.enabled : result.savedMusic[currentMusic.id].enabled,
          volume: currentMusic.volume !== undefined ? currentMusic.volume : result.savedMusic[currentMusic.id].volume
        };
      }
      
      // Always show controls if music exists
      if (currentMusic && (currentMusic.data || currentMusic.id)) {
        infoDiv.textContent = 'Current: ' + (currentMusic.fileName || 'Unknown');
        if (musicControls) {
          musicControls.style.display = 'block';
        }
        
        // Set toggle state - explicitly check if enabled property exists
        if (musicToggle) {
          // If enabled property doesn't exist, default to true and save it
          if (currentMusic.enabled === undefined || currentMusic.enabled === null) {
            currentMusic.enabled = true;
            // Update storage - if it's a reference, update the reference
            if (result.backgroundMusic && result.backgroundMusic.id) {
              result.backgroundMusic.enabled = true;
              chrome.storage.local.set({ backgroundMusic: result.backgroundMusic });
            } else {
              chrome.storage.local.set({ backgroundMusic: currentMusic });
            }
          }
          musicToggle.checked = currentMusic.enabled === true;
        }
        
        // Set volume slider to stored volume or default 50%
        if (volumeInput && volumeValue) {
          if (currentMusic.volume !== undefined) {
            const volumePercent = Math.round(currentMusic.volume * 100);
            volumeInput.value = volumePercent;
            volumeValue.textContent = volumePercent + '%';
          } else {
            volumeInput.value = 50;
            volumeValue.textContent = '50%';
          }
        }
      } else {
        // No current music - check if we have saved music and suggest using it
        if (result.savedMusic && Object.keys(result.savedMusic).length > 0) {
          infoDiv.textContent = 'No music loaded. Select from saved music above.';
        } else {
          infoDiv.textContent = '';
        }
        // Controls are always visible now (removed display: none from HTML)
        if (musicToggle) {
          musicToggle.checked = false;
        }
        if (volumeInput && volumeValue) {
          volumeInput.value = 50;
          volumeValue.textContent = '50%';
        }
      }
    });
  }
  
  function updateSavedMusicList() {
    chrome.storage.local.get(['savedMusic', 'backgroundMusic'], function(result) {
      const savedMusic = result.savedMusic || {};
      const currentMusic = result.backgroundMusic;
      const listDiv = document.getElementById('savedMusicList');
      const select = document.getElementById('savedMusicSelect');
      
      // Update select dropdown
      if (select) {
        select.innerHTML = '<option value="">-- Select saved music --</option>';
        Object.keys(savedMusic).forEach(musicId => {
          const music = savedMusic[musicId];
          const option = document.createElement('option');
          option.value = musicId;
          option.textContent = music.fileName + (currentMusic && currentMusic.id === musicId ? ' (current)' : '');
          if (currentMusic && currentMusic.id === musicId) {
            option.selected = true;
          }
          select.appendChild(option);
        });
      }
      
      // Update list display
      if (listDiv) {
        const musicKeys = Object.keys(savedMusic);
        if (musicKeys.length === 0) {
          listDiv.textContent = 'No saved music';
        } else {
          listDiv.innerHTML = musicKeys.map(musicId => {
            const music = savedMusic[musicId];
            const isCurrent = currentMusic && currentMusic.id === musicId;
            return `<div style="display: flex; justify-content: space-between; align-items: center; padding: 5px; margin-bottom: 3px; background: ${isCurrent ? '#e8f4f8' : '#f9f9f9'}; border-radius: 4px;">
              <span>${music.fileName}</span>
              <div>
                <button class="use-music-btn" data-id="${musicId}" style="font-size: 9px; padding: 2px 6px; margin-right: 3px;">Use</button>
                <button class="delete-music-btn" data-id="${musicId}" style="font-size: 9px; padding: 2px 6px; background: #ff4757; color: white; border: none;">Delete</button>
              </div>
            </div>`;
          }).join('');
          
          // Add event listeners
          listDiv.querySelectorAll('.use-music-btn').forEach(btn => {
            btn.addEventListener('click', function() {
              const musicId = this.getAttribute('data-id');
              useSavedMusic(musicId);
            });
          });
          
          listDiv.querySelectorAll('.delete-music-btn').forEach(btn => {
            btn.addEventListener('click', function() {
              const musicId = this.getAttribute('data-id');
              deleteSavedMusic(musicId);
            });
          });
        }
      }
    });
  }
  
  function useSavedMusic(musicId) {
    chrome.storage.local.get(['savedMusic'], function(result) {
      const savedMusic = result.savedMusic || {};
      const music = savedMusic[musicId];
      if (music) {
        // Store only a reference to save storage space (data is already in savedMusic)
        const musicRef = {
          id: musicId,
          fileName: music.fileName,
          enabled: music.enabled !== undefined ? (music.enabled === true) : true,
          volume: music.volume !== undefined ? music.volume : 0.5
        };
        
        chrome.storage.local.set({ backgroundMusic: musicRef }, function() {
          if (chrome.runtime.lastError) {
            const errorMsg = chrome.runtime.lastError.message || '';
            if (errorMsg.includes('quota') || errorMsg.includes('QUOTA')) {
              showStatus('Storage quota exceeded! Please delete some saved music/images first.');
              console.error('Mod-uli: Quota exceeded when setting background music:', chrome.runtime.lastError);
            } else {
              console.error('Mod-uli: Error setting background music:', chrome.runtime.lastError);
              showStatus('Error applying music: ' + errorMsg);
            }
          } else {
            console.log('Mod-uli: Background music set in storage, data length:', musicCopy.data ? musicCopy.data.length : 'no data');
            // Verify it was saved
            chrome.storage.local.get(['backgroundMusic'], function(verify) {
              if (verify.backgroundMusic) {
                console.log('Mod-uli: Verified music in storage, fileName:', verify.backgroundMusic.fileName);
              } else {
                console.error('Mod-uli: Music not found in storage after save!');
              }
            });
            
            showStatus('Music applied!');
            updateMusicInfo();
            updateSavedMusicList();
            
            // Also send direct message to ensure it loads
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {action: 'loadMusic', musicData: musicCopy.data}, function(response) {
                  if (chrome.runtime.lastError) {
                    console.log('Error loading music:', chrome.runtime.lastError.message);
                  } else {
                    console.log('Music loaded successfully');
                  }
                });
              }
            });
          }
        });
      }
    });
  }
  
  function deleteSavedMusic(musicId) {
    chrome.storage.local.get(['savedMusic', 'backgroundMusic'], function(result) {
      const savedMusic = result.savedMusic || {};
      const currentMusic = result.backgroundMusic;
      
      delete savedMusic[musicId];
      chrome.storage.local.set({ savedMusic: savedMusic }, function() {
        if (chrome.runtime.lastError) {
          showStatus('Error deleting music: ' + chrome.runtime.lastError.message);
          console.error('Mod-uli: Error deleting music:', chrome.runtime.lastError);
        } else {
          // If deleted music was current, clear it
          if (currentMusic && currentMusic.id === musicId) {
            chrome.storage.local.remove('backgroundMusic', function() {
              chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                if (tabs[0]) {
                  chrome.tabs.sendMessage(tabs[0].id, {action: 'removeMusic'});
                }
              });
              updateMusicInfo();
            });
          }
          showStatus('Music deleted!');
          updateSavedMusicList();
        }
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
            
            // Send direct message to content script
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {
                  action: isEnabled ? 'playMusic' : 'pauseMusic'
                }, function(response) {
                  if (chrome.runtime.lastError) {
                    console.log('Error sending toggle message:', chrome.runtime.lastError.message);
                    // Storage change listener will handle it as backup
                  } else {
                    console.log('Toggle message sent successfully');
                  }
                });
              }
            });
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
      
      // Send volume change to content script immediately
      chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {
            action: 'setVolume',
            volume: volume
          }, function(response) {
            if (chrome.runtime.lastError) {
              console.log('Error setting volume:', chrome.runtime.lastError.message);
            } else {
              console.log('Mod-uli: Volume set to:', volume);
            }
          });
        }
      });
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
      chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {action: 'removeMusic'});
        }
      });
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
    // Check file type
    const validTypes = ['.mp3', '.wav', '.ogg', '.m4a'];
    const fileExt = '.' + file.name.split('.').pop().toLowerCase();
    
    if (!validTypes.includes(fileExt)) {
      showStatus('Invalid file type. Please upload .mp3, .wav, .ogg, or .m4a files.');
      return;
    }
    
    // Check file size (limit to 2MB for click sounds)
    if (file.size > 2 * 1024 * 1024) {
      showStatus('File too large. Please use an audio file smaller than 2MB.');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
      const audioData = e.target.result;
      const audioInfo = {
        data: audioData,
        fileName: file.name,
        type: file.type,
        size: file.size,
        volume: 0.5,
        enabled: true
      };
      
      chrome.storage.local.set({ clickSound: audioInfo }, function() {
        showStatus('Click sound uploaded successfully!');
        updateClickSoundInfo();
      });
    };
    
    reader.readAsDataURL(file);
  }
  
  function updateClickSoundInfo() {
    chrome.storage.local.get(['clickSound'], function(result) {
      const infoDiv = document.getElementById('clickSoundInfo');
      const volumeInput = document.getElementById('clickSoundVolume');
      const volumeValue = document.getElementById('clickSoundVolumeValue');
      
      if (result.clickSound) {
        infoDiv.textContent = 'Current: ' + result.clickSound.fileName;
        clickSoundControls.style.display = 'block';
        
        // Set toggle state
        if (clickSoundToggle) {
          clickSoundToggle.checked = result.clickSound.enabled !== false;
        }
        
        // Set volume slider
        if (result.clickSound.volume !== undefined) {
          volumeInput.value = result.clickSound.volume * 100;
          volumeValue.textContent = Math.round(result.clickSound.volume * 100) + '%';
        } else {
          volumeInput.value = 50;
          volumeValue.textContent = '50%';
        }
      } else {
        infoDiv.textContent = '';
        clickSoundControls.style.display = 'none';
        if (clickSoundToggle) {
          clickSoundToggle.checked = false;
        }
      }
    });
  }
  
  // Click sound toggle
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
  
  // Click sound volume control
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
  
  removeClickSoundBtn.addEventListener('click', function() {
    chrome.storage.local.remove('clickSound', function() {
      showStatus('Click sound removed!');
      updateClickSoundInfo();
      chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {action: 'removeClickSound'});
        }
      });
    });
  });

  // Calculate and display storage usage
  function updateStorageUsage() {
    chrome.storage.local.getBytesInUse(null, function(bytesInUse) {
      const storageUsageDiv = document.getElementById('storageUsage');
      if (storageUsageDiv) {
        const mbUsed = (bytesInUse / (1024 * 1024)).toFixed(2);
        const percentUsed = ((bytesInUse / (10 * 1024 * 1024)) * 100).toFixed(1);
        const color = percentUsed > 80 ? '#ff4757' : percentUsed > 60 ? '#ffa502' : '#888';
        storageUsageDiv.textContent = `${mbUsed}MB (${percentUsed}%)`;
        storageUsageDiv.style.color = color;
        
        storageUsageDiv.addEventListener('click', function() {
          chrome.storage.local.get(null, function(allData) {
            let details = 'Storage Details:\n\n';
            let totalSize = 0;
            
            if (allData.savedImages) {
              let imgSize = 0;
              Object.keys(allData.savedImages).forEach(id => {
                const img = allData.savedImages[id];
                const size = img.data ? img.data.length : 0;
                imgSize += size;
                details += `Image: ${img.fileName} - ${(size / 1024).toFixed(1)}KB\n`;
              });
              totalSize += imgSize;
              details += `Total Images: ${(imgSize / 1024 / 1024).toFixed(2)}MB\n\n`;
            }
            
            if (allData.savedMusic) {
              let musicSize = 0;
              Object.keys(allData.savedMusic).forEach(id => {
                const music = allData.savedMusic[id];
                const size = music.data ? music.data.length : 0;
                musicSize += size;
                details += `Music: ${music.fileName} - ${(size / 1024 / 1024).toFixed(2)}MB\n`;
              });
              totalSize += musicSize;
              details += `Total Music: ${(musicSize / 1024 / 1024).toFixed(2)}MB\n\n`;
            }
            
            details += `Total Used: ${(totalSize / 1024 / 1024).toFixed(2)}MB / 10MB`;
            alert(details);
          });
        });
      }
    });
  }

  // Load custom fonts on page load
  updateCustomFontsList();
  updateFontFamilyDropdown();
  updateBackgroundImageInfo();
  updateClickSoundInfo();
  updateDirectoryImageInfo();
  updateSavedImagesList();
  updateSavedMusicList();
  updateStorageUsage();
  
  // Check if we have saved music but no current music, and set the first one as current
  chrome.storage.local.get(['backgroundMusic', 'savedMusic'], function(result) {
    if (!result.backgroundMusic && result.savedMusic && Object.keys(result.savedMusic).length > 0) {
      // No current music but we have saved music - use the first one
      const firstMusicId = Object.keys(result.savedMusic)[0];
      console.log('Mod-uli: No current music found, using first saved music:', firstMusicId);
      useSavedMusic(firstMusicId);
    } else {
      // Update music info normally
      updateMusicInfo();
    }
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
      // Set current theme index and display
      const themeValue = result.theme || '';
      const index = themes.findIndex(t => t.value === themeValue);
      currentThemeIndex = index >= 0 ? index : 0;
      const theme = themes[currentThemeIndex];
      const themeDisplay = document.getElementById('themeCurrent');
      themeDisplay.textContent = theme.label;
      themeDisplay.dataset.theme = theme.value || 'default';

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
    
    // Notify content script to update
    chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, {action: 'updateStyles'});
      }
    });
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
      // Get background image, music, click sound, and directory image from local storage
      chrome.storage.local.get(['backgroundImage', 'backgroundMusic', 'clickSound', 'directoryImage', 'savedMusic'], function(localResult) {
        // Determine music state - check if it's a reference or has direct data
        let musicEnabled = false;
        let musicVolume = 0.5;
        let musicIsReference = false;
        let musicReferenceId = null;
        
        if (localResult.backgroundMusic) {
          musicEnabled = localResult.backgroundMusic.enabled === true;
          musicVolume = localResult.backgroundMusic.volume !== undefined ? localResult.backgroundMusic.volume : 0.5;
          
          // Check if it's a reference (has id but no data)
          if (localResult.backgroundMusic.id && !localResult.backgroundMusic.data) {
            musicIsReference = true;
            musicReferenceId = localResult.backgroundMusic.id;
          }
        }
        
        // Create preset data WITHOUT large media files (they'll be stored separately)
        const presetData = {
          ...result,
          // Store only metadata/flags, not the actual data URLs
          hasBackgroundImage: !!localResult.backgroundImage,
          hasBackgroundMusic: !!localResult.backgroundMusic,
          hasClickSound: !!localResult.clickSound,
          hasDirectoryImage: !!localResult.directoryImage,
          // Save music state
          musicEnabled: musicEnabled,
          musicVolume: musicVolume,
          musicIsReference: musicIsReference,
          musicReferenceId: musicReferenceId
        };
        
        // Save preset to sync storage (without large media)
        chrome.storage.sync.get(['presets'], function(data) {
          const presets = data.presets || {};
          presets[name] = presetData;
          
          chrome.storage.sync.set({ presets: presets }, function() {
            if (chrome.runtime.lastError) {
              showStatus('Error saving preset: ' + chrome.runtime.lastError.message);
              console.error('Error saving preset:', chrome.runtime.lastError);
            } else {
              // Save media files separately in local storage with preset name as key
              const presetMediaKey = 'presetMedia_' + name;
              const presetMedia = {};
              
              if (localResult.backgroundImage && localResult.backgroundImage.data) {
                presetMedia.backgroundImage = localResult.backgroundImage;
              }
              
              // Handle music: if it's a reference, save the reference info; if it has direct data, save the data
              if (localResult.backgroundMusic) {
                if (musicIsReference && localResult.savedMusic && localResult.savedMusic[musicReferenceId]) {
                  // It's a reference - save the full music data from savedMusic
                  presetMedia.backgroundMusic = {
                    ...localResult.savedMusic[musicReferenceId],
                    enabled: musicEnabled,
                    volume: musicVolume
                  };
                } else if (localResult.backgroundMusic.data) {
                  // It has direct data - save it with enabled/volume state
                  presetMedia.backgroundMusic = {
                    ...localResult.backgroundMusic,
                    enabled: musicEnabled,
                    volume: musicVolume
                  };
                }
              }
              
              if (localResult.clickSound && localResult.clickSound.data) {
                presetMedia.clickSound = localResult.clickSound;
              }
              
              if (localResult.directoryImage && localResult.directoryImage.data) {
                presetMedia.directoryImage = localResult.directoryImage;
              }
              
              // Only save if there's media to save
              if (Object.keys(presetMedia).length > 0) {
                chrome.storage.local.set({ [presetMediaKey]: presetMedia }, function() {
                  document.getElementById('presetName').value = '';
                  loadPresetList();
                  showStatus('Preset "' + name + '" saved!');
                });
              } else {
                // No media, just clear the preset media if it exists
                chrome.storage.local.remove(presetMediaKey, function() {
                  document.getElementById('presetName').value = '';
                  loadPresetList();
                  showStatus('Preset "' + name + '" saved!');
                });
              }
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
        if (preset.theme !== undefined) settingsToApply.theme = preset.theme;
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
          // FIRST: Always clear current music, image, click sound, and directory image to reset state
          chrome.storage.local.remove(['backgroundImage', 'backgroundMusic', 'clickSound', 'directoryImage'], function() {
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {action: 'removeMusic'});
                chrome.tabs.sendMessage(tabs[0].id, {action: 'removeBackgroundImage'});
                chrome.tabs.sendMessage(tabs[0].id, {action: 'removeClickSound'});
              }
            });
            
            // THEN: Load media from preset
            const presetMediaKey = 'presetMedia_' + name;
            chrome.storage.local.get([presetMediaKey], function(mediaResult) {
              const presetMedia = mediaResult[presetMediaKey] || {};
              const localSettings = {};
              
              // Restore background image if preset has one
              if (preset.hasBackgroundImage && presetMedia.backgroundImage && presetMedia.backgroundImage.data) {
                localSettings.backgroundImage = presetMedia.backgroundImage;
              }
              
              // Restore background music if preset has one
              if (preset.hasBackgroundMusic && presetMedia.backgroundMusic && presetMedia.backgroundMusic.data) {
                // Restore music with saved enabled/volume state from preset
                localSettings.backgroundMusic = {
                  ...presetMedia.backgroundMusic,
                  enabled: preset.musicEnabled !== undefined ? preset.musicEnabled : false,
                  volume: preset.musicVolume !== undefined ? preset.musicVolume : 0.5
                };
              } else {
                // Preset doesn't have music - ensure it's cleared
                // (already cleared above, but this ensures enabled state is false)
              }
              
              // Restore click sound if preset has one
              if (preset.hasClickSound && presetMedia.clickSound && presetMedia.clickSound.data) {
                localSettings.clickSound = presetMedia.clickSound;
              }
              
              // Restore directory image if preset has one
              if (preset.hasDirectoryImage && presetMedia.directoryImage && presetMedia.directoryImage.data) {
                localSettings.directoryImage = presetMedia.directoryImage;
              }
              
              // Apply media settings (even if empty, ensures clean state)
              chrome.storage.local.set(localSettings, function() {
                // Wait a bit to ensure storage is committed, then send messages
                setTimeout(function() {
                  chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                    if (tabs[0]) {
                      if (preset.hasBackgroundImage && presetMedia.backgroundImage && presetMedia.backgroundImage.data) {
                        chrome.tabs.sendMessage(tabs[0].id, {action: 'loadBackgroundImage', imageInfo: presetMedia.backgroundImage});
                      } else {
                        chrome.tabs.sendMessage(tabs[0].id, {action: 'removeBackgroundImage'});
                      }
                      if (preset.hasBackgroundMusic && presetMedia.backgroundMusic && presetMedia.backgroundMusic.data) {
                        // Load music with the saved enabled state
                        const musicEnabled = preset.musicEnabled !== undefined ? preset.musicEnabled : false;
                        chrome.tabs.sendMessage(tabs[0].id, {
                          action: 'loadMusic', 
                          musicData: presetMedia.backgroundMusic.data,
                          musicEnabled: musicEnabled,
                          musicVolume: preset.musicVolume !== undefined ? preset.musicVolume : 0.5
                        });
                      } else {
                        // No music in preset - remove it
                        chrome.tabs.sendMessage(tabs[0].id, {action: 'removeMusic'});
                      }
                      if (preset.hasDirectoryImage && presetMedia.directoryImage && presetMedia.directoryImage.data) {
                        chrome.tabs.sendMessage(tabs[0].id, {action: 'loadDirectoryImage', imageInfo: presetMedia.directoryImage});
                      } else {
                        chrome.tabs.sendMessage(tabs[0].id, {action: 'removeDirectoryImage'});
                      }
                    }
                  });
                }, 200);
                updateBackgroundImageInfo();
                updateMusicInfo();
                updateClickSoundInfo();
                updateDirectoryImageInfo();
                
                // Update theme display if theme is in preset
                if (preset.theme !== undefined) {
                  const themeValue = preset.theme || '';
                  const index = themes.findIndex(t => t.value === themeValue);
                  if (index >= 0) {
                    currentThemeIndex = index;
                    const theme = themes[currentThemeIndex];
                    const themeDisplay = document.getElementById('themeCurrent');
                    themeDisplay.textContent = theme.label;
                    themeDisplay.dataset.theme = theme.value || 'default';
                  }
                }
                loadSettings();
                showStatus('Preset "' + name + '" loaded!');
              });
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
        // Also delete the associated media from local storage
        const presetMediaKey = 'presetMedia_' + name;
        chrome.storage.local.remove(presetMediaKey, function() {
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
});
