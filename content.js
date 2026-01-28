// Content script to apply aesthetic modifications to Populi

(function() {
  'use strict';
  
  const MODULI_STORES = { IMAGES: 'images', MUSIC: 'music', CLICK_SOUNDS: 'clickSounds' };
  const CONTEXT_INVALID = 'Extension context invalidated';

  function isContextValid() {
    try {
      return typeof chrome !== 'undefined' && chrome.runtime && !!chrome.runtime.id;
    } catch (_) {
      return false;
    }
  }
  
  function moduliGetMedia(store, id, cb) {
    chrome.runtime.sendMessage({ action: 'moduli_getMedia', store, id }, function(r) {
      if (chrome.runtime.lastError) {
        console.log('Mod-uli: Error getting media from background:', chrome.runtime.lastError.message);
        cb(chrome.runtime.lastError.message, null);
        return;
      }
      if (r && r.error) cb(r.error, null);
      else cb(null, r && r.item);
    });
  }

  // Black loading overlay – covers page until our styles are applied (avoids Populi flash during nav)
  let loadingOverlay = null;
  let loadingOverlayHideTimer = null;
  const LOADING_OVERLAY_MAX_MS = 1000; // Reduced from 3000ms

  function ensureLoadingOverlay() {
    if (loadingOverlay) return loadingOverlay;
    const el = document.createElement('div');
    el.id = 'mod-uli-loading-overlay';
    el.style.cssText = 'position:fixed;inset:0;background:#000;z-index:2147483646;pointer-events:auto;cursor:none;transition:opacity 0.15s ease-out;';
    const root = document.body || document.documentElement;
    if (root) root.appendChild(el);
    loadingOverlay = el;
    return el;
  }

  function showLoadingOverlay() {
    const el = ensureLoadingOverlay();
    el.style.display = '';
    el.style.visibility = 'visible';
    el.style.opacity = '1';
    if (loadingOverlayHideTimer) {
      clearTimeout(loadingOverlayHideTimer);
      loadingOverlayHideTimer = null;
    }
    loadingOverlayHideTimer = setTimeout(function() {
      loadingOverlayHideTimer = null;
      hideLoadingOverlay();
    }, LOADING_OVERLAY_MAX_MS);
  }

  function hideLoadingOverlay() {
    if (loadingOverlayHideTimer) {
      clearTimeout(loadingOverlayHideTimer);
      loadingOverlayHideTimer = null;
    }
    if (!loadingOverlay) return;
    // Fade out quickly
    loadingOverlay.style.opacity = '0';
    setTimeout(function() {
      if (loadingOverlay) {
        loadingOverlay.style.display = 'none';
        loadingOverlay.style.visibility = 'hidden';
      }
    }, 150); // Match transition duration
  }

  if (typeof document !== 'undefined' && document.documentElement) {
    showLoadingOverlay();
  }
  
  // Background music player - declare at top level
  let backgroundAudio = null;
  let audioEnabled = false; // Track if user has interacted (required for autoplay)
  
  // Click sound player
  let clickSoundAudio = null;
  let clickSoundEnabled = false;
  let clickSoundCooldown = 0; // Cooldown in milliseconds
  let lastClickSoundTime = 0; // Timestamp of last click sound play

  // Load saved preferences and apply them. Optional onDone() called when styles are applied.
  function applyStyles(onDone) {
    if (!isContextValid()) { if (typeof onDone === 'function') onDone(); return; }
    try {
      chrome.storage.local.get(['customFonts', 'backgroundImage'], function(localResult) {
        try {
          if (!isContextValid()) { if (typeof onDone === 'function') onDone(); return; }
          const customFonts = (localResult && localResult.customFonts) || {};
          const backgroundImage = localResult && localResult.backgroundImage;
          
          if (document.head && Object.keys(customFonts).length > 0) {
            let fontFaceCSS = '';
            Object.keys(customFonts).forEach(fontName => {
              const font = customFonts[fontName];
              const format = font.format === 'woff' ? 'woff' : font.format === 'woff2' ? 'woff2' : 'truetype';
              fontFaceCSS += `
            @font-face {
              font-family: '${fontName}';
              src: url('${font.data}') format('${format}');
              font-weight: normal;
              font-style: normal;
            }
          `;
            });
            let fontStyleElement = document.getElementById('mod-uli-custom-fonts');
            if (!fontStyleElement) {
              fontStyleElement = document.createElement('style');
              fontStyleElement.id = 'mod-uli-custom-fonts';
              document.head.appendChild(fontStyleElement);
            }
            fontStyleElement.textContent = fontFaceCSS;
          }
          applyStylesInternal(backgroundImage, onDone);
        } catch (e) {
          if (typeof onDone === 'function') onDone();
        }
      });
    } catch (e) {
      if (typeof onDone === 'function') onDone();
    }
  }
  
  function applyStylesInternal(backgroundImage, onDone) {
    chrome.storage.sync.get([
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
      'backgroundImage',
      'fontSize',
      'borderRadius',
      'spacing',
      'theme'
    ], function(result) {
      const styleId = 'mod-uli-styles';
      let styleElement = document.getElementById(styleId);
      
      if (!styleElement) {
        styleElement = document.createElement('style');
        styleElement.id = styleId;
        document.head.appendChild(styleElement);
      }

      let css = '';

      // Apply theme-based styles - override dark mode classes
      if (result.theme === 'dark') {
        css += `
          body, body.theme-dark, body.theme-auto { background-color: #1a1a1a !important; color: #e0e0e0 !important; }
          body #main, body main, body #content, body .singlecol, body #colwrap { background-color: #1a1a1a !important; }
          .header { background-color: #2d2d2d !important; }
          .header h1, .header .nav a, .header .nav a:hover { color: #e0e0e0 !important; }
          .header .nav a::after { background-color: #e0e0e0 !important; }
          .box { background-color: #2d2d2d !important; border-color: #404040 !important; color: #e0e0e0 !important; }
          .remote_nav { color: #a0a0ff !important; }
          .remote_nav:hover { color: #c0c0ff !important; }
          .remote_nav.current { color: #ffffff !important; background-color: #404040 !important; }
          .folder.remote_nav, a.folder.remote_nav { color: #a0a0ff !important; }
          .folder.remote_nav:hover, a.folder.remote_nav:hover { color: #c0c0ff !important; }
          .folder.remote_nav .fa-light, .folder.remote_nav .fa-regular, .folder.remote_nav .fa-solid,
          a.folder.remote_nav .fa-light, a.folder.remote_nav .fa-regular, a.folder.remote_nav .fa-solid,
          .folder.remote_nav span, a.folder.remote_nav span { color: inherit !important; }
          .folder.remote_nav.current, a.folder.remote_nav.current { color: #ffffff !important; background-color: #404040 !important; }
          .folder.remote_nav.current .fa-light, .folder.remote_nav.current .fa-regular, .folder.remote_nav.current .fa-solid,
          a.folder.remote_nav.current .fa-light, a.folder.remote_nav.current .fa-regular, a.folder.remote_nav.current .fa-solid { color: #ffffff !important; }
          .currentControlTab { background-color: #404040 !important; color: #ffffff !important; }
          #controltabs .remote_nav, #controltabs a { color: #a0a0ff !important; font-weight: 600 !important; }
          #controltabs .remote_nav:hover, #controltabs a:hover { color: #c0c0ff !important; }
          #controltabs .currentControlTab { background-color: #404040 !important; color: #ffffff !important; font-weight: 700 !important; }
          .js-name, .bigname, #person_name { color: #e0e0e0 !important; }
          .profile_display_program, .js-person_time, .js-tip, .js-tip span,
          a[href*="send_email"], a[href*="send_text"], a[href*="email_faculty"],
          .uploader-browse, .uploader-drop-area, .uploader-browse span,
          #controltabs .remote_nav, #controltabs a,
          .column_item_details, .column_item_details strong, .column_item_details span.splitter,
          .column_item_details a.remote_nav, .column_item_details a.graylink_lighter,
          .graylink, .graylink_lighter, .txt-clr-subtle, .txt-clr-inherit, .fa-clr-subtle,
          .splitter, .bullet, .social_counter, .timeago, .read_more, .download_file,
          .comment-content, .txt-inline_with_form_elements, .farleftcol_chunk,
          .footer, .footer a, .footer span,
          .graylink .fa-light, .graylink .fa-regular, .graylink .fa-solid,
          .graylink_lighter .fa-light, .graylink_lighter .fa-regular, .graylink_lighter .fa-solid,
          .txt-clr-subtle .fa-light, .txt-clr-subtle .fa-regular, .txt-clr-subtle .fa-solid,
          .fa-clr-subtle, .fa-clr-inherit, .icon-add-hvr, .icon-add-hvr .fa-light,
          .icon-add-hvr .fa-regular, .icon-add-hvr .fa-solid,
          .farleftcol_chunk .fa-light, .farleftcol_chunk .fa-regular, .farleftcol_chunk .fa-solid,
          .uploader-browse .fa-light, .uploader-browse .fa-regular, .uploader-browse .fa-solid,
          .footer .fa-light, .footer .fa-regular, .footer .fa-solid,
          a.graylink .fa-light, a.graylink .fa-regular, a.graylink .fa-solid,
          .download_file .fa-light, .download_file .fa-regular, .download_file .fa-solid,
          .read_more .fa-light, .read_more .fa-regular, .read_more .fa-solid,
          .drop-down-list-link .fa-light, .drop-down-list-link .fa-regular, .drop-down-list-link .fa-solid,
          .post-ancillary .fa-light, .post-ancillary .fa-regular, .post-ancillary .fa-solid,
          .feed-post .fa-light, .feed-post .fa-regular, .feed-post .fa-solid,
          [class*="fa-clr-subtle"], [class*="fa-clr-inherit"],
          .file-meter, .filesok, .txt-sz-s, .txt-sz-l, .no_data_message, .notice,
          .side, .files-side, .filestable, .js-folder_contents_wrapper,
          .file-meter .txt-clr-subtle, .files-side .txt-clr-subtle { color: #e0e0e0 !important; }
          /* Alerts and Errors - dark theme */
          .error, .alert, .warning, .success, .info,
          p.error, div.error, span.error, .error p, .error span,
          .alert p, .alert span, .warning p, .warning span {
            background-color: #4a1a1a !important;
            color: #ff6b6b !important;
            border-color: #ff4444 !important;
          }
          /* Account bar - dark theme */
          #account { background-color: #2d2d2d !important; border-bottom-color: #404040 !important; }
          #account nav a, #account nav a.active_app, #account .account_right a,
          #account .srch a, #account .account-user, #account .account_bar_icon,
          #account .account_help, #account .account_alerts_icon { color: #e0e0e0 !important; }
          #account nav a:hover, #account .account_right a:hover { color: #ffffff !important; }
          #account nav a.active_app { background-color: #404040 !important; color: #ffffff !important; }
          /* Post textarea container - black on dark theme */
          div[style*="var(--black-025)"], div.clear[style*="background-color"] {
            background-color: #1a1a1a !important;
            border-color: #404040 !important;
          }
          textarea#post, textarea[name="post"] {
            background-color: #1a1a1a !important;
            color: #e0e0e0 !important;
          }
          /* Calendar cells - lighter gray, more transparent on dark theme */
          td.cell, td.cell.monthreg, td.cell.monthon, td.cell.monthoff, td.cell.monthsel,
          .monthback, .monthcelldiv, div.monthcelldiv {
            background-color: rgba(180, 180, 180, 0.15) !important;
            background: rgba(180, 180, 180, 0.15) !important;
            color: #e0e0e0 !important;
          }
          td.cell a, td.cell.monthreg a, td.cell.monthon a, td.cell.monthoff a, td.cell.monthsel a {
            color: #e0e0e0 !important;
          }
          /* Calendar event text - dark theme */
          .eventText, .singledayevent, .singledayevent .eventText,
          td.cell .eventText, td.cell .singledayevent {
            color: #e0e0e0 !important;
          }
          /* Calendar month header buttons - darker gray on dark theme */
          .cellmothreg, .cellmothreg a, .cal-month-header, .month-header,
          [class*="cellmothreg"], [class*="month-header"] {
            background-color: #404040 !important;
            color: #e0e0e0 !important;
          }
          .cellmothreg:hover, .cellmothreg a:hover,
          [class*="cellmothreg"]:hover {
            background-color: #505050 !important;
          }
          .cellmothreg.current, .cellmothreg.active, .cellmothreg.selected,
          [class*="cellmothreg"].current, [class*="cellmothreg"].active {
            background-color: #505050 !important;
            color: #ffffff !important;
          }
          /* Buttons and Dropdowns - dark theme */
          button, input[type="button"], input[type="submit"], input[type="reset"],
          .btn, .button, [class*="btn"], [class*="button"],
          select, .select, [class*="select"], .dropdown, [class*="dropdown"],
          input[type="text"], input[type="search"], input[type="email"], input[type="number"],
          .js-search_groups, [class*="search"], [class*="input"], input.text {
            background-color: #404040 !important;
            color: #e0e0e0 !important;
            border-color: #505050 !important;
          }
          button:hover, input[type="button"]:hover, input[type="submit"]:hover,
          .btn:hover, .button:hover, [class*="btn"]:hover {
            background-color: #505050 !important;
            color: #ffffff !important;
          }
          select:hover, .select:hover, [class*="select"]:hover,
          input[type="text"]:hover, input[type="search"]:hover, input[type="email"]:hover, input[type="number"]:hover,
          .js-search_groups:hover, [class*="search"]:hover, [class*="input"]:hover {
            background-color: #505050 !important;
            border-color: #606060 !important;
          }
          input[type="text"]:focus, input[type="search"]:focus, input[type="email"]:focus, input[type="number"]:focus,
          .js-search_groups:focus, [class*="search"]:focus, [class*="input"]:focus {
            background-color: #505050 !important;
            border-color: #606060 !important;
          }
          /* Exempt account bar icons and dropdown links from button coloration */
          .account_bar_icon, .fa-question-circle.account_bar_icon,
          #account .account_bar_icon, #account .fa-question-circle,
          a .account_bar_icon, a .fa-question-circle.account_bar_icon,
          .fa-language, a.fa-language, .localization-dropdown a,
          .localization-dropdown a.fa-language, .localization-dropdown a.show_dropdown,
          .localization-dropdown a.dd-no-label, .localization-dropdown a[aria-haspopup="menu"],
          .dd-wrap.localization-dropdown a, .dd-wrap.localization-dropdown a.fa-language,
          .show_dropdown, a.show_dropdown, .dd-no-label, a.dd-no-label,
          a[aria-haspopup="menu"], a[role="button"].show_dropdown,
          a.fa-light.fa-language, a.fa-clr-inherit.fa-language,
          .footer .fa-language, .footer a.fa-language, .footer .localization-dropdown a,
          .drop-down-list-link, a.drop-down-list-link {
            background-color: transparent !important;
            border-color: transparent !important;
          }
        `;
      } else if (result.theme === 'light') {
        css += `
          body, body.theme-dark, body.theme-auto { background-color: transparent !important; color: #333333 !important; }
          body #main, body main, body #content, body .singlecol, body #colwrap { background-color: transparent !important; }
          .header { background-color: #f5f5f5 !important; }
          .header h1, .header .nav a, .header .nav a:hover { color: #1a1a1a !important; }
          .header .nav a::after { background-color: #1a1a1a !important; }
          .box { background-color: transparent !important; border-color: #e0e0e0 !important; color: #333333 !important; }
          .remote_nav { color: #2563eb !important; }
          .remote_nav:hover { color: #1d4ed8 !important; }
          .remote_nav.current { color: #ffffff !important; background-color: #2563eb !important; }
          .folder.remote_nav, a.folder.remote_nav { color: #2563eb !important; }
          .folder.remote_nav:hover, a.folder.remote_nav:hover { color: #1d4ed8 !important; }
          .folder.remote_nav .fa-light, .folder.remote_nav .fa-regular, .folder.remote_nav .fa-solid,
          a.folder.remote_nav .fa-light, a.folder.remote_nav .fa-regular, a.folder.remote_nav .fa-solid,
          .folder.remote_nav span, a.folder.remote_nav span { color: inherit !important; }
          .folder.remote_nav.current, a.folder.remote_nav.current { color: #ffffff !important; background-color: #2563eb !important; }
          .folder.remote_nav.current .fa-light, .folder.remote_nav.current .fa-regular, .folder.remote_nav.current .fa-solid,
          a.folder.remote_nav.current .fa-light, a.folder.remote_nav.current .fa-regular, a.folder.remote_nav.current .fa-solid { color: #ffffff !important; }
          .currentControlTab { background-color: #2563eb !important; color: #ffffff !important; }
          #controltabs .remote_nav, #controltabs a { color: #2563eb !important; font-weight: 600 !important; }
          #controltabs .remote_nav:hover, #controltabs a:hover { color: #1d4ed8 !important; }
          #controltabs .currentControlTab { background-color: #2563eb !important; color: #ffffff !important; font-weight: 700 !important; }
          .js-name, .bigname, #person_name { color: #333333 !important; }
          .profile_display_program, .js-person_time, .js-tip, .js-tip span,
          a[href*="send_email"], a[href*="send_text"], a[href*="email_faculty"],
          .uploader-browse, .uploader-drop-area, .uploader-browse span,
          #controltabs .remote_nav, #controltabs a,
          .column_item_details, .column_item_details strong, .column_item_details span.splitter,
          .column_item_details a.remote_nav, .column_item_details a.graylink_lighter,
          .graylink, .graylink_lighter, .txt-clr-subtle, .txt-clr-inherit, .fa-clr-subtle,
          .splitter, .bullet, .social_counter, .timeago, .read_more, .download_file,
          .comment-content, .txt-inline_with_form_elements, .farleftcol_chunk,
          .footer, .footer a, .footer span,
          .graylink .fa-light, .graylink .fa-regular, .graylink .fa-solid,
          .graylink_lighter .fa-light, .graylink_lighter .fa-regular, .graylink_lighter .fa-solid,
          .txt-clr-subtle .fa-light, .txt-clr-subtle .fa-regular, .txt-clr-subtle .fa-solid,
          .fa-clr-subtle, .fa-clr-inherit, .icon-add-hvr, .icon-add-hvr .fa-light,
          .icon-add-hvr .fa-regular, .icon-add-hvr .fa-solid,
          .farleftcol_chunk .fa-light, .farleftcol_chunk .fa-regular, .farleftcol_chunk .fa-solid,
          .uploader-browse .fa-light, .uploader-browse .fa-regular, .uploader-browse .fa-solid,
          .footer .fa-light, .footer .fa-regular, .footer .fa-solid,
          a.graylink .fa-light, a.graylink .fa-regular, a.graylink .fa-solid,
          .download_file .fa-light, .download_file .fa-regular, .download_file .fa-solid,
          .read_more .fa-light, .read_more .fa-regular, .read_more .fa-solid,
          .drop-down-list-link .fa-light, .drop-down-list-link .fa-regular, .drop-down-list-link .fa-solid,
          .post-ancillary .fa-light, .post-ancillary .fa-regular, .post-ancillary .fa-solid,
          .feed-post .fa-light, .feed-post .fa-regular, .feed-post .fa-solid,
          [class*="fa-clr-subtle"], [class*="fa-clr-inherit"],
          .file-meter, .filesok, .txt-sz-s, .txt-sz-l, .no_data_message, .notice,
          .side, .files-side, .filestable, .js-folder_contents_wrapper,
          .file-meter .txt-clr-subtle, .files-side .txt-clr-subtle { color: #333333 !important; }
          /* Alerts and Errors - light theme */
          .error, .alert, .warning, .success, .info,
          p.error, div.error, span.error, .error p, .error span,
          .alert p, .alert span, .warning p, .warning span {
            background-color: #ffe6e6 !important;
            color: #cc0000 !important;
            border-color: #ff9999 !important;
          }
          /* Account bar - light theme */
          #account { background-color: #f5f5f5 !important; border-bottom-color: #e0e0e0 !important; }
          #account nav a, #account nav a.active_app, #account .account_right a,
          #account .srch a, #account .account-user, #account .account_bar_icon,
          #account .account_help, #account .account_alerts_icon { color: #1a1a1a !important; }
          #account nav a:hover, #account .account_right a:hover { color: #2563eb !important; }
          #account nav a.active_app { background-color: #2563eb !important; color: #ffffff !important; }
          /* Post textarea container - transparent on light theme */
          div[style*="var(--black-025)"], div.clear[style*="background-color"] {
            background-color: transparent !important;
            background: transparent !important;
            border-color: #e0e0e0 !important;
          }
          textarea#post, textarea[name="post"] {
            background-color: transparent !important;
            background: transparent !important;
            color: #333333 !important;
          }
          /* Calendar cells - lighter gray, more transparent background with light theme text */
          td.cell, td.cell.monthreg, td.cell.monthon, td.cell.monthoff, td.cell.monthsel,
          .monthback, .monthcelldiv, div.monthcelldiv {
            background-color: rgba(220, 220, 220, 0.15) !important;
            background: rgba(220, 220, 220, 0.15) !important;
            color: #333333 !important;
          }
          td.cell a, td.cell.monthreg a, td.cell.monthon a, td.cell.monthoff a, td.cell.monthsel a {
            color: #333333 !important;
          }
          /* Buttons and Dropdowns - light theme */
          button, input[type="button"], input[type="submit"], input[type="reset"],
          .btn, .button, [class*="btn"], [class*="button"],
          select, .select, [class*="select"], .dropdown, [class*="dropdown"],
          input[type="text"], input[type="search"], input[type="email"], input[type="number"],
          .js-search_groups, [class*="search"], [class*="input"], input.text {
            background-color: #e0e0e0 !important;
            color: #333333 !important;
            border-color: #cccccc !important;
          }
          button:hover, input[type="button"]:hover, input[type="submit"]:hover,
          .btn:hover, .button:hover, [class*="btn"]:hover {
            background-color: #d0d0d0 !important;
            color: #000000 !important;
          }
          select:hover, .select:hover, [class*="select"]:hover,
          input[type="text"]:hover, input[type="search"]:hover, input[type="email"]:hover, input[type="number"]:hover,
          .js-search_groups:hover, [class*="search"]:hover, [class*="input"]:hover {
            background-color: #d0d0d0 !important;
            border-color: #bbbbbb !important;
          }
          input[type="text"]:focus, input[type="search"]:focus, input[type="email"]:focus, input[type="number"]:focus,
          .js-search_groups:focus, [class*="search"]:focus, [class*="input"]:focus {
            background-color: #d0d0d0 !important;
            border-color: #bbbbbb !important;
          }
          /* Exempt account bar icons and dropdown links from button coloration */
          .account_bar_icon, .fa-question-circle.account_bar_icon,
          #account .account_bar_icon, #account .fa-question-circle,
          a .account_bar_icon, a .fa-question-circle.account_bar_icon,
          .fa-language, a.fa-language, .localization-dropdown a,
          .localization-dropdown a.fa-language, .localization-dropdown a.show_dropdown,
          .localization-dropdown a.dd-no-label, .localization-dropdown a[aria-haspopup="menu"],
          .dd-wrap.localization-dropdown a, .dd-wrap.localization-dropdown a.fa-language,
          .show_dropdown, a.show_dropdown, .dd-no-label, a.dd-no-label,
          a[aria-haspopup="menu"], a[role="button"].show_dropdown,
          a.fa-light.fa-language, a.fa-clr-inherit.fa-language,
          .footer .fa-language, .footer a.fa-language, .footer .localization-dropdown a,
          .drop-down-list-link, a.drop-down-list-link {
            background-color: transparent !important;
            border-color: transparent !important;
          }
        `;
      } else if (result.theme === 'blue') {
        css += `
          body, body.theme-dark, body.theme-auto { background-color: #f0f4f8 !important; color: #1a365d !important; }
          body #main, body main, body #content, body .singlecol, body #colwrap { background-color: #f0f4f8 !important; }
          .header { background-color: #2c5282 !important; }
          .header h1, .header .nav a, .header .nav a:hover { color: #ffffff !important; }
          .header .nav a::after { background-color: #ffffff !important; }
          .box { background-color: transparent !important; border-color: #cbd5e0 !important; color: #1a365d !important; }
          .remote_nav { color: #2c5282 !important; }
          .remote_nav:hover { color: #1e3a5f !important; }
          .remote_nav.current { color: #ffffff !important; background-color: #2c5282 !important; }
          .folder.remote_nav, a.folder.remote_nav { color: #2c5282 !important; }
          .folder.remote_nav:hover, a.folder.remote_nav:hover { color: #1e3a5f !important; }
          .folder.remote_nav .fa-light, .folder.remote_nav .fa-regular, .folder.remote_nav .fa-solid,
          a.folder.remote_nav .fa-light, a.folder.remote_nav .fa-regular, a.folder.remote_nav .fa-solid,
          .folder.remote_nav span, a.folder.remote_nav span { color: inherit !important; }
          .folder.remote_nav.current, a.folder.remote_nav.current { color: #ffffff !important; background-color: #2c5282 !important; }
          .folder.remote_nav.current .fa-light, .folder.remote_nav.current .fa-regular, .folder.remote_nav.current .fa-solid,
          a.folder.remote_nav.current .fa-light, a.folder.remote_nav.current .fa-regular, a.folder.remote_nav.current .fa-solid { color: #ffffff !important; }
          .currentControlTab { background-color: #2c5282 !important; color: #ffffff !important; }
          #controltabs .remote_nav, #controltabs a { color: #2c5282 !important; font-weight: 600 !important; }
          #controltabs .remote_nav:hover, #controltabs a:hover { color: #1e3a5f !important; }
          #controltabs .currentControlTab { background-color: #2c5282 !important; color: #ffffff !important; font-weight: 700 !important; }
          .js-name, .bigname, #person_name { color: #1a365d !important; }
          .profile_display_program, .js-person_time, .js-tip, .js-tip span,
          a[href*="send_email"], a[href*="send_text"], a[href*="email_faculty"],
          .uploader-browse, .uploader-drop-area, .uploader-browse span,
          #controltabs .remote_nav, #controltabs a,
          .column_item_details, .column_item_details strong, .column_item_details span.splitter,
          .column_item_details a.remote_nav, .column_item_details a.graylink_lighter,
          .graylink, .graylink_lighter, .txt-clr-subtle, .txt-clr-inherit, .fa-clr-subtle,
          .splitter, .bullet, .social_counter, .timeago, .read_more, .download_file,
          .comment-content, .txt-inline_with_form_elements, .farleftcol_chunk,
          .footer, .footer a, .footer span,
          .graylink .fa-light, .graylink .fa-regular, .graylink .fa-solid,
          .graylink_lighter .fa-light, .graylink_lighter .fa-regular, .graylink_lighter .fa-solid,
          .txt-clr-subtle .fa-light, .txt-clr-subtle .fa-regular, .txt-clr-subtle .fa-solid,
          .fa-clr-subtle, .fa-clr-inherit, .icon-add-hvr, .icon-add-hvr .fa-light,
          .icon-add-hvr .fa-regular, .icon-add-hvr .fa-solid,
          .farleftcol_chunk .fa-light, .farleftcol_chunk .fa-regular, .farleftcol_chunk .fa-solid,
          .uploader-browse .fa-light, .uploader-browse .fa-regular, .uploader-browse .fa-solid,
          .footer .fa-light, .footer .fa-regular, .footer .fa-solid,
          a.graylink .fa-light, a.graylink .fa-regular, a.graylink .fa-solid,
          .download_file .fa-light, .download_file .fa-regular, .download_file .fa-solid,
          .read_more .fa-light, .read_more .fa-regular, .read_more .fa-solid,
          .drop-down-list-link .fa-light, .drop-down-list-link .fa-regular, .drop-down-list-link .fa-solid,
          .post-ancillary .fa-light, .post-ancillary .fa-regular, .post-ancillary .fa-solid,
          .feed-post .fa-light, .feed-post .fa-regular, .feed-post .fa-solid,
          [class*="fa-clr-subtle"], [class*="fa-clr-inherit"],
          .file-meter, .filesok, .txt-sz-s, .txt-sz-l, .no_data_message, .notice,
          .side, .files-side, .filestable, .js-folder_contents_wrapper,
          .file-meter .txt-clr-subtle, .files-side .txt-clr-subtle { color: #1a365d !important; }
          /* Alerts and Errors - blue theme */
          .error, .alert, .warning, .success, .info,
          p.error, div.error, span.error, .error p, .error span,
          .alert p, .alert span, .warning p, .warning span {
            background-color: #ffe6e6 !important;
            color: #cc0000 !important;
            border-color: #ff9999 !important;
          }
          /* Account bar - blue theme */
          #account { background-color: #2c5282 !important; border-bottom-color: #1e3a5f !important; }
          #account nav a, #account nav a.active_app, #account .account_right a,
          #account .srch a, #account .account-user, #account .account_bar_icon,
          #account .account_help, #account .account_alerts_icon { color: #ffffff !important; }
          #account nav a:hover, #account .account_right a:hover { color: #cbd5e0 !important; }
          #account nav a.active_app { background-color: #1e3a5f !important; color: #ffffff !important; }
          /* Post textarea container - transparent on blue theme */
          div[style*="var(--black-025)"], div.clear[style*="background-color"] {
            background-color: transparent !important;
            background: transparent !important;
            border-color: #cbd5e0 !important;
          }
          textarea#post, textarea[name="post"] {
            background-color: transparent !important;
            background: transparent !important;
            color: #1a365d !important;
          }
          /* Calendar cells - bright white, transparent background with blue theme text */
          td.cell, td.cell.monthreg, td.cell.monthon, td.cell.monthoff, td.cell.monthsel,
          .monthback, .monthcelldiv, div.monthcelldiv {
            background-color: rgba(255, 255, 255, 0.3) !important;
            background: rgba(255, 255, 255, 0.3) !important;
            color: #1a365d !important;
          }
          td.cell a, td.cell.monthreg a, td.cell.monthon a, td.cell.monthoff a, td.cell.monthsel a {
            color: #1a365d !important;
          }
          /* Calendar event text - blue theme */
          .eventText, .singledayevent, .singledayevent .eventText,
          td.cell .eventText, td.cell .singledayevent {
            color: #1a365d !important;
          }
          /* Buttons and Dropdowns - blue theme */
          button, input[type="button"], input[type="submit"], input[type="reset"],
          .btn, .button, [class*="btn"], [class*="button"],
          select, .select, [class*="select"], .dropdown, [class*="dropdown"],
          input[type="text"], input[type="search"], input[type="email"], input[type="number"],
          .js-search_groups, [class*="search"], [class*="input"], input.text {
            background-color: #2c5282 !important;
            color: #ffffff !important;
            border-color: #1e3a5f !important;
          }
          button:hover, input[type="button"]:hover, input[type="submit"]:hover,
          .btn:hover, .button:hover, [class*="btn"]:hover {
            background-color: #1e3a5f !important;
            color: #ffffff !important;
          }
          select:hover, .select:hover, [class*="select"]:hover,
          input[type="text"]:hover, input[type="search"]:hover, input[type="email"]:hover, input[type="number"]:hover,
          .js-search_groups:hover, [class*="search"]:hover, [class*="input"]:hover {
            background-color: #1e3a5f !important;
            border-color: #15304a !important;
          }
          input[type="text"]:focus, input[type="search"]:focus, input[type="email"]:focus, input[type="number"]:focus,
          .js-search_groups:focus, [class*="search"]:focus, [class*="input"]:focus {
            background-color: #1e3a5f !important;
            border-color: #15304a !important;
          }
          /* Exempt account bar icons and dropdown links from button coloration */
          .account_bar_icon, .fa-question-circle.account_bar_icon,
          #account .account_bar_icon, #account .fa-question-circle,
          a .account_bar_icon, a .fa-question-circle.account_bar_icon,
          .fa-language, a.fa-language, .localization-dropdown a,
          .localization-dropdown a.fa-language, .localization-dropdown a.show_dropdown,
          .localization-dropdown a.dd-no-label, .localization-dropdown a[aria-haspopup="menu"],
          .dd-wrap.localization-dropdown a, .dd-wrap.localization-dropdown a.fa-language,
          .show_dropdown, a.show_dropdown, .dd-no-label, a.dd-no-label,
          a[aria-haspopup="menu"], a[role="button"].show_dropdown,
          a.fa-light.fa-language, a.fa-clr-inherit.fa-language,
          .footer .fa-language, .footer a.fa-language, .footer .localization-dropdown a,
          .drop-down-list-link, a.drop-down-list-link {
            background-color: transparent !important;
            border-color: transparent !important;
          }
        `;
      } else if (result.theme === 'green') {
        css += `
          body, body.theme-dark, body.theme-auto { background-color: #f0f9f4 !important; color: #1a4332 !important; }
          body #main, body main, body #content, body .singlecol, body #colwrap { background-color: #f0f9f4 !important; }
          .header { background-color: #2d5016 !important; }
          .header h1, .header .nav a, .header .nav a:hover { color: #ffffff !important; }
          .header .nav a::after { background-color: #ffffff !important; }
          .box { background-color: transparent !important; border-color: #c6f6d5 !important; color: #1a4332 !important; }
          .remote_nav { color: #2d5016 !important; }
          .remote_nav:hover { color: #1e350f !important; }
          .remote_nav.current { color: #ffffff !important; background-color: #2d5016 !important; }
          .folder.remote_nav, a.folder.remote_nav { color: #2d5016 !important; }
          .folder.remote_nav:hover, a.folder.remote_nav:hover { color: #1e350f !important; }
          .folder.remote_nav .fa-light, .folder.remote_nav .fa-regular, .folder.remote_nav .fa-solid,
          a.folder.remote_nav .fa-light, a.folder.remote_nav .fa-regular, a.folder.remote_nav .fa-solid,
          .folder.remote_nav span, a.folder.remote_nav span { color: inherit !important; }
          .folder.remote_nav.current, a.folder.remote_nav.current { color: #ffffff !important; background-color: #2d5016 !important; }
          .folder.remote_nav.current .fa-light, .folder.remote_nav.current .fa-regular, .folder.remote_nav.current .fa-solid,
          a.folder.remote_nav.current .fa-light, a.folder.remote_nav.current .fa-regular, a.folder.remote_nav.current .fa-solid { color: #ffffff !important; }
          .currentControlTab { background-color: #2d5016 !important; color: #ffffff !important; }
          #controltabs .remote_nav, #controltabs a { color: #2d5016 !important; font-weight: 600 !important; }
          #controltabs .remote_nav:hover, #controltabs a:hover { color: #1e350f !important; }
          #controltabs .currentControlTab { background-color: #2d5016 !important; color: #ffffff !important; font-weight: 700 !important; }
          .js-name, .bigname, #person_name { color: #1a4332 !important; }
          .profile_display_program, .js-person_time, .js-tip, .js-tip span,
          a[href*="send_email"], a[href*="send_text"], a[href*="email_faculty"],
          .uploader-browse, .uploader-drop-area, .uploader-browse span,
          #controltabs .remote_nav, #controltabs a,
          .column_item_details, .column_item_details strong, .column_item_details span.splitter,
          .column_item_details a.remote_nav, .column_item_details a.graylink_lighter,
          .graylink, .graylink_lighter, .txt-clr-subtle, .txt-clr-inherit, .fa-clr-subtle,
          .splitter, .bullet, .social_counter, .timeago, .read_more, .download_file,
          .comment-content, .txt-inline_with_form_elements, .farleftcol_chunk,
          .footer, .footer a, .footer span,
          .graylink .fa-light, .graylink .fa-regular, .graylink .fa-solid,
          .graylink_lighter .fa-light, .graylink_lighter .fa-regular, .graylink_lighter .fa-solid,
          .txt-clr-subtle .fa-light, .txt-clr-subtle .fa-regular, .txt-clr-subtle .fa-solid,
          .fa-clr-subtle, .fa-clr-inherit, .icon-add-hvr, .icon-add-hvr .fa-light,
          .icon-add-hvr .fa-regular, .icon-add-hvr .fa-solid,
          .farleftcol_chunk .fa-light, .farleftcol_chunk .fa-regular, .farleftcol_chunk .fa-solid,
          .uploader-browse .fa-light, .uploader-browse .fa-regular, .uploader-browse .fa-solid,
          .footer .fa-light, .footer .fa-regular, .footer .fa-solid,
          a.graylink .fa-light, a.graylink .fa-regular, a.graylink .fa-solid,
          .download_file .fa-light, .download_file .fa-regular, .download_file .fa-solid,
          .read_more .fa-light, .read_more .fa-regular, .read_more .fa-solid,
          .drop-down-list-link .fa-light, .drop-down-list-link .fa-regular, .drop-down-list-link .fa-solid,
          .post-ancillary .fa-light, .post-ancillary .fa-regular, .post-ancillary .fa-solid,
          .feed-post .fa-light, .feed-post .fa-regular, .feed-post .fa-solid,
          [class*="fa-clr-subtle"], [class*="fa-clr-inherit"],
          .file-meter, .filesok, .txt-sz-s, .txt-sz-l, .no_data_message, .notice,
          .side, .files-side, .filestable, .js-folder_contents_wrapper,
          .file-meter .txt-clr-subtle, .files-side .txt-clr-subtle { color: #1a4332 !important; }
          /* Alerts and Errors - green theme */
          .error, .alert, .warning, .success, .info,
          p.error, div.error, span.error, .error p, .error span,
          .alert p, .alert span, .warning p, .warning span {
            background-color: #ffe6e6 !important;
            color: #cc0000 !important;
            border-color: #ff9999 !important;
          }
          /* Account bar - green theme */
          #account { background-color: #2d5016 !important; border-bottom-color: #1e350f !important; }
          #account nav a, #account nav a.active_app, #account .account_right a,
          #account .srch a, #account .account-user, #account .account_bar_icon,
          #account .account_help, #account .account_alerts_icon { color: #ffffff !important; }
          #account nav a:hover, #account .account_right a:hover { color: #c6f6d5 !important; }
          #account nav a.active_app { background-color: #1e350f !important; color: #ffffff !important; }
          /* Post textarea container - transparent on green theme */
          div[style*="var(--black-025)"], div.clear[style*="background-color"] {
            background-color: transparent !important;
            background: transparent !important;
            border-color: #c6f6d5 !important;
          }
          textarea#post, textarea[name="post"] {
            background-color: transparent !important;
            background: transparent !important;
            color: #1a4332 !important;
          }
          /* Calendar cells - bright white, transparent background with green theme text */
          td.cell, td.cell.monthreg, td.cell.monthon, td.cell.monthoff, td.cell.monthsel,
          .monthback, .monthcelldiv, div.monthcelldiv {
            background-color: rgba(255, 255, 255, 0.3) !important;
            background: rgba(255, 255, 255, 0.3) !important;
            color: #1a4332 !important;
          }
          td.cell a, td.cell.monthreg a, td.cell.monthon a, td.cell.monthoff a, td.cell.monthsel a {
            color: #1a4332 !important;
          }
          /* Calendar event text - green theme */
          .eventText, .singledayevent, .singledayevent .eventText,
          td.cell .eventText, td.cell .singledayevent {
            color: #1a4332 !important;
          }
          /* Buttons and Dropdowns - green theme */
          button, input[type="button"], input[type="submit"], input[type="reset"],
          .btn, .button, [class*="btn"], [class*="button"],
          select, .select, [class*="select"], .dropdown, [class*="dropdown"],
          input[type="text"], input[type="search"], input[type="email"], input[type="number"],
          .js-search_groups, [class*="search"], [class*="input"], input.text {
            background-color: #2d5016 !important;
            color: #ffffff !important;
            border-color: #1e350f !important;
          }
          button:hover, input[type="button"]:hover, input[type="submit"]:hover,
          .btn:hover, .button:hover, [class*="btn"]:hover {
            background-color: #1e350f !important;
            color: #ffffff !important;
          }
          select:hover, .select:hover, [class*="select"]:hover,
          input[type="text"]:hover, input[type="search"]:hover, input[type="email"]:hover, input[type="number"]:hover,
          .js-search_groups:hover, [class*="search"]:hover, [class*="input"]:hover {
            background-color: #1e350f !important;
            border-color: #0f1f08 !important;
          }
          input[type="text"]:focus, input[type="search"]:focus, input[type="email"]:focus, input[type="number"]:focus,
          .js-search_groups:focus, [class*="search"]:focus, [class*="input"]:focus {
            background-color: #1e350f !important;
            border-color: #0f1f08 !important;
          }
          /* Exempt account bar icons and dropdown links from button coloration */
          .account_bar_icon, .fa-question-circle.account_bar_icon,
          #account .account_bar_icon, #account .fa-question-circle,
          a .account_bar_icon, a .fa-question-circle.account_bar_icon,
          .fa-language, a.fa-language, .localization-dropdown a,
          .localization-dropdown a.fa-language, .localization-dropdown a.show_dropdown,
          .localization-dropdown a.dd-no-label, .localization-dropdown a[aria-haspopup="menu"],
          .dd-wrap.localization-dropdown a, .dd-wrap.localization-dropdown a.fa-language,
          .show_dropdown, a.show_dropdown, .dd-no-label, a.dd-no-label,
          a[aria-haspopup="menu"], a[role="button"].show_dropdown,
          a.fa-light.fa-language, a.fa-clr-inherit.fa-language,
          .footer .fa-language, .footer a.fa-language, .footer .localization-dropdown a,
          .drop-down-list-link, a.drop-down-list-link {
            background-color: transparent !important;
            border-color: transparent !important;
          }
        `;
      } else if (result.theme === 'light' || !result.theme || result.theme === 'default') {
        // Light theme - override dark mode to light (only if no custom background/text colors set)
        if (!result.backgroundColor && !result.textColor) {
          css += `
            body.theme-dark, body.theme-auto.theme-dark { background-color: transparent !important; color: #333333 !important; }
            body.theme-dark #main, body.theme-dark main, body.theme-dark #content, body.theme-dark .singlecol, body.theme-dark #colwrap { background-color: transparent !important; }
            body.theme-dark .box { background-color: transparent !important; color: #333333 !important; border-color: #e0e0e0 !important; }
            body.theme-dark .remote_nav { color: #0F111A !important; }
            body.theme-dark .remote_nav.current { color: #ffffff !important; background-color: #0F111A !important; }
            .folder.remote_nav, a.folder.remote_nav, body.theme-dark .folder.remote_nav, body.theme-dark a.folder.remote_nav { color: #0F111A !important; }
            .folder.remote_nav:hover, a.folder.remote_nav:hover, body.theme-dark .folder.remote_nav:hover, body.theme-dark a.folder.remote_nav:hover { color: #2563eb !important; }
            .folder.remote_nav .fa-light, .folder.remote_nav .fa-regular, .folder.remote_nav .fa-solid,
            a.folder.remote_nav .fa-light, a.folder.remote_nav .fa-regular, a.folder.remote_nav .fa-solid,
            .folder.remote_nav span, a.folder.remote_nav span,
            body.theme-dark .folder.remote_nav .fa-light, body.theme-dark .folder.remote_nav .fa-regular, body.theme-dark .folder.remote_nav .fa-solid,
            body.theme-dark a.folder.remote_nav .fa-light, body.theme-dark a.folder.remote_nav .fa-regular, body.theme-dark a.folder.remote_nav .fa-solid,
            body.theme-dark .folder.remote_nav span, body.theme-dark a.folder.remote_nav span { color: inherit !important; }
            .folder.remote_nav.current, a.folder.remote_nav.current, body.theme-dark .folder.remote_nav.current, body.theme-dark a.folder.remote_nav.current { color: #ffffff !important; background-color: #0F111A !important; }
            .folder.remote_nav.current .fa-light, .folder.remote_nav.current .fa-regular, .folder.remote_nav.current .fa-solid,
            a.folder.remote_nav.current .fa-light, a.folder.remote_nav.current .fa-regular, a.folder.remote_nav.current .fa-solid,
            body.theme-dark .folder.remote_nav.current .fa-light, body.theme-dark .folder.remote_nav.current .fa-regular, body.theme-dark .folder.remote_nav.current .fa-solid,
            body.theme-dark a.folder.remote_nav.current .fa-light, body.theme-dark a.folder.remote_nav.current .fa-regular, body.theme-dark a.folder.remote_nav.current .fa-solid { color: #ffffff !important; }
            body.theme-dark .currentControlTab { background-color: #0F111A !important; color: #ffffff !important; }
            #controltabs .remote_nav, #controltabs a { color: #0F111A !important; font-weight: 600 !important; }
            #controltabs .remote_nav:hover, #controltabs a:hover { color: #2563eb !important; }
            #controltabs .currentControlTab { background-color: #0F111A !important; color: #ffffff !important; font-weight: 700 !important; }
            body.theme-dark #controltabs .remote_nav, body.theme-dark #controltabs a { color: #0F111A !important; font-weight: 600 !important; }
            body.theme-dark #controltabs .remote_nav:hover, body.theme-dark #controltabs a:hover { color: #2563eb !important; }
            body.theme-dark #controltabs .currentControlTab { background-color: #0F111A !important; color: #ffffff !important; font-weight: 700 !important; }
            .js-name, .bigname, #person_name { color: #333333 !important; }
            body.theme-dark .js-name, body.theme-dark .bigname, body.theme-dark #person_name { color: #333333 !important; }
            .profile_display_program, .js-person_time, .js-tip, .js-tip span,
            a[href*="send_email"], a[href*="send_text"], a[href*="email_faculty"],
            .uploader-browse, .uploader-drop-area, .uploader-browse span,
            #controltabs .remote_nav, #controltabs a,
            .column_item_details, .column_item_details strong, .column_item_details span.splitter,
            .column_item_details a.remote_nav, .column_item_details a.graylink_lighter,
            .graylink, .graylink_lighter, .txt-clr-subtle, .txt-clr-inherit, .fa-clr-subtle,
            .splitter, .bullet, .social_counter, .timeago, .read_more, .download_file,
            .comment-content, .txt-inline_with_form_elements, .farleftcol_chunk,
            .footer, .footer a, .footer span,
            .file-meter, .filesok, .txt-sz-s, .txt-sz-l, .no_data_message, .notice,
            .side, .files-side, .filestable, .js-folder_contents_wrapper,
            .file-meter .txt-clr-subtle, .files-side .txt-clr-subtle { color: #333333 !important; }
            body.theme-dark .profile_display_program, body.theme-dark .js-person_time, body.theme-dark .js-tip, body.theme-dark .js-tip span,
            body.theme-dark a[href*="send_email"], body.theme-dark a[href*="send_text"], body.theme-dark a[href*="email_faculty"],
            body.theme-dark .uploader-browse, body.theme-dark .uploader-drop-area, body.theme-dark .uploader-browse span,
            body.theme-dark #controltabs .remote_nav, body.theme-dark #controltabs a,
            body.theme-dark .column_item_details, body.theme-dark .column_item_details strong, body.theme-dark .column_item_details span.splitter,
            body.theme-dark .column_item_details a.remote_nav, body.theme-dark .column_item_details a.graylink_lighter,
            body.theme-dark .graylink, body.theme-dark .graylink_lighter, body.theme-dark .txt-clr-subtle, body.theme-dark .txt-clr-inherit, body.theme-dark .fa-clr-subtle,
            body.theme-dark .splitter, body.theme-dark .bullet, body.theme-dark .social_counter, body.theme-dark .timeago, body.theme-dark .read_more, body.theme-dark .download_file,
            body.theme-dark .comment-content, body.theme-dark .txt-inline_with_form_elements, body.theme-dark .farleftcol_chunk,
            body.theme-dark .footer, body.theme-dark .footer a, body.theme-dark .footer span,
            body.theme-dark .file-meter, body.theme-dark .filesok, body.theme-dark .txt-sz-s, body.theme-dark .txt-sz-l, body.theme-dark .no_data_message, body.theme-dark .notice,
            body.theme-dark .side, body.theme-dark .files-side, body.theme-dark .filestable, body.theme-dark .js-folder_contents_wrapper,
            body.theme-dark .file-meter .txt-clr-subtle, body.theme-dark .files-side .txt-clr-subtle { color: #333333 !important; }
            /* Alerts and Errors - default theme */
            .error, .alert, .warning, .success, .info,
            p.error, div.error, span.error, .error p, .error span,
            .alert p, .alert span, .warning p, .warning span,
            body.theme-dark .error, body.theme-dark .alert, body.theme-dark .warning, body.theme-dark .success, body.theme-dark .info,
            body.theme-dark p.error, body.theme-dark div.error, body.theme-dark span.error, body.theme-dark .error p, body.theme-dark .error span,
            body.theme-dark .alert p, body.theme-dark .alert span, body.theme-dark .warning p, body.theme-dark .warning span {
              background-color: #ffe6e6 !important;
              color: #cc0000 !important;
              border-color: #ff9999 !important;
            }
            body.theme-dark .file-meter, body.theme-dark .filesok, body.theme-dark .txt-sz-s, body.theme-dark .txt-sz-l, body.theme-dark .no_data_message, body.theme-dark .notice,
            body.theme-dark .side, body.theme-dark .files-side, body.theme-dark .filestable, body.theme-dark .js-folder_contents_wrapper,
            body.theme-dark .file-meter .txt-clr-subtle, body.theme-dark .files-side .txt-clr-subtle,
            body.theme-dark .graylink .fa-light, body.theme-dark .graylink .fa-regular, body.theme-dark .graylink .fa-solid,
            body.theme-dark .graylink_lighter .fa-light, body.theme-dark .graylink_lighter .fa-regular, body.theme-dark .graylink_lighter .fa-solid,
            body.theme-dark .txt-clr-subtle .fa-light, body.theme-dark .txt-clr-subtle .fa-regular, body.theme-dark .txt-clr-subtle .fa-solid,
            body.theme-dark .fa-clr-subtle, body.theme-dark .fa-clr-inherit, body.theme-dark .icon-add-hvr, body.theme-dark .icon-add-hvr .fa-light,
            body.theme-dark .icon-add-hvr .fa-regular, body.theme-dark .icon-add-hvr .fa-solid,
            body.theme-dark .farleftcol_chunk .fa-light, body.theme-dark .farleftcol_chunk .fa-regular, body.theme-dark .farleftcol_chunk .fa-solid,
            body.theme-dark .uploader-browse .fa-light, body.theme-dark .uploader-browse .fa-regular, body.theme-dark .uploader-browse .fa-solid,
            body.theme-dark .footer .fa-light, body.theme-dark .footer .fa-regular, body.theme-dark .footer .fa-solid,
            body.theme-dark a.graylink .fa-light, body.theme-dark a.graylink .fa-regular, body.theme-dark a.graylink .fa-solid,
            body.theme-dark .download_file .fa-light, body.theme-dark .download_file .fa-regular, body.theme-dark .download_file .fa-solid,
            body.theme-dark .read_more .fa-light, body.theme-dark .read_more .fa-regular, body.theme-dark .read_more .fa-solid,
            body.theme-dark .drop-down-list-link .fa-light, body.theme-dark .drop-down-list-link .fa-regular, body.theme-dark .drop-down-list-link .fa-solid,
            body.theme-dark .post-ancillary .fa-light, body.theme-dark .post-ancillary .fa-regular, body.theme-dark .post-ancillary .fa-solid,
            body.theme-dark .feed-post .fa-light, body.theme-dark .feed-post .fa-regular, body.theme-dark .feed-post .fa-solid,
            body.theme-dark [class*="fa-clr-subtle"], body.theme-dark [class*="fa-clr-inherit"] { color: #333333 !important; }
            /* Account bar - default theme */
            #account { background-color: #F4F4F4 !important; border-bottom-color: #e0e0e0 !important; }
            #account nav a, #account nav a.active_app, #account .account_right a,
            #account .srch a, #account .account-user, #account .account_bar_icon,
            #account .account_help, #account .account_alerts_icon { color: #0F111A !important; }
            #account nav a:hover, #account .account_right a:hover { color: #2563eb !important; }
            #account nav a.active_app { background-color: #0F111A !important; color: #ffffff !important; }
            body.theme-dark #account { background-color: #F4F4F4 !important; border-bottom-color: #e0e0e0 !important; }
            body.theme-dark #account nav a, body.theme-dark #account nav a.active_app, body.theme-dark #account .account_right a,
            body.theme-dark #account .srch a, body.theme-dark #account .account-user, body.theme-dark #account .account_bar_icon,
            body.theme-dark #account .account_help, body.theme-dark #account .account_alerts_icon { color: #0F111A !important; }
            body.theme-dark #account nav a:hover, body.theme-dark #account .account_right a:hover { color: #2563eb !important; }
            body.theme-dark #account nav a.active_app { background-color: #0F111A !important; color: #ffffff !important; }
          `;
        }
        // Always set header text to white for default theme if no custom header text color
        if (!result.headerTextColor) {
          css += `
            .header h1, .header .nav a, .header .nav a:hover { color: #ffffff !important; }
            .header .nav a::after { background-color: #ffffff !important; }
            body.theme-dark .header h1, body.theme-dark .header .nav a, body.theme-dark .header .nav a:hover { color: #ffffff !important; }
            body.theme-dark .header .nav a::after { background-color: #ffffff !important; }
          `;
        }
        // Calendar day backgrounds - make white for default theme with theme-appropriate text
        css += `
          /* Calendar cells - target actual Populi calendar classes */
          td.cell, td.cell.monthreg, td.cell.monthon, td.cell.monthoff, td.cell.monthsel,
          .monthback, .monthcelldiv, div.monthcelldiv,
          body.theme-dark td.cell, body.theme-dark td.cell.monthreg, body.theme-dark td.cell.monthon, 
          body.theme-dark td.cell.monthoff, body.theme-dark td.cell.monthsel,
          body.theme-dark .monthback, body.theme-dark .monthcelldiv, body.theme-dark div.monthcelldiv { 
            background-color: rgba(255, 255, 255, 0.3) !important; 
            background: rgba(255, 255, 255, 0.3) !important;
            color: #333333 !important; 
          }
          /* Calendar cell links and text */
          td.cell a, td.cell.monthreg a, td.cell.monthon a, td.cell.monthoff a, td.cell.monthsel a,
          body.theme-dark td.cell a, body.theme-dark td.cell.monthreg a, body.theme-dark td.cell.monthon a,
          body.theme-dark td.cell.monthoff a, body.theme-dark td.cell.monthsel a {
            color: #333333 !important;
          }
          /* Calendar event text - default theme */
          .eventText, .singledayevent, .singledayevent .eventText,
          td.cell .eventText, td.cell .singledayevent,
          body.theme-dark .eventText, body.theme-dark .singledayevent,
          body.theme-dark td.cell .eventText, body.theme-dark td.cell .singledayevent {
            color: #333333 !important;
          }
          /* Also target calendar cells with other selectors - bright white, transparent */
          td[class*="calendar"], td.calendar, .calendar td, .cal-day, .day, .calendar-day,
          table.calendar td, .calendar table td, .calendar-cell,
          td[style*="background"], td[style*="var(--"],
          body.theme-dark td[class*="calendar"], body.theme-dark td.calendar, 
          body.theme-dark .calendar td, body.theme-dark .cal-day, body.theme-dark .day, 
          body.theme-dark .calendar-day, body.theme-dark table.calendar td,
          body.theme-dark .calendar table td, body.theme-dark .calendar-cell,
          body.theme-dark td[style*="background"], body.theme-dark td[style*="var(--"] { 
            background-color: rgba(255, 255, 255, 0.3) !important; 
            background: rgba(255, 255, 255, 0.3) !important;
            color: #333333 !important; 
          }
          /* Calendar month header button - make lighter gray (closer to white) */
          .cellmothreg, .cellmothreg a, .cal-month-header, .month-header,
          [class*="cellmothreg"], [class*="month-header"],
          body.theme-dark .cellmothreg, body.theme-dark .cellmothreg a, 
          body.theme-dark .cal-month-header, body.theme-dark .month-header,
          body.theme-dark [class*="cellmothreg"], body.theme-dark [class*="month-header"] {
            background-color: #f5f5f5 !important;
            color: #333333 !important;
          }
          .cellmothreg:hover, .cellmothreg a:hover,
          [class*="cellmothreg"]:hover,
          body.theme-dark .cellmothreg:hover, body.theme-dark .cellmothreg a:hover,
          body.theme-dark [class*="cellmothreg"]:hover {
            background-color: #e8e8e8 !important;
          }
          /* Active/highlighted calendar month button - very light gray */
          .cellmothreg.current, .cellmothreg.active, .cellmothreg.selected,
          [class*="cellmothreg"].current, [class*="cellmothreg"].active,
          body.theme-dark .cellmothreg.current, body.theme-dark .cellmothreg.active, 
          body.theme-dark .cellmothreg.selected,
          body.theme-dark [class*="cellmothreg"].current, body.theme-dark [class*="cellmothreg"].active {
            background-color: #e0e0e0 !important;
            color: #333333 !important;
          }
          /* Post textarea container - transparent on default */
          div[style*="var(--black-025)"], div.clear[style*="background-color"],
          div[style*="var(--black-025)"] div,
          body.theme-dark div[style*="var(--black-025)"], body.theme-dark div.clear[style*="background-color"],
          body.theme-dark div[style*="var(--black-025)"] div {
            background-color: transparent !important;
            background: transparent !important;
            border-color: #e0e0e0 !important;
          }
          textarea#post, textarea[name="post"], 
          body.theme-dark textarea#post, body.theme-dark textarea[name="post"] {
            background-color: transparent !important;
            background: transparent !important;
            color: #333333 !important;
          }
          /* Buttons and Dropdowns - default theme */
          button, input[type="button"], input[type="submit"], input[type="reset"],
          .btn, .button, [class*="btn"], [class*="button"],
          select, .select, [class*="select"], .dropdown, [class*="dropdown"],
          input[type="text"], input[type="search"], input[type="email"], input[type="number"],
          .js-search_groups, [class*="search"], [class*="input"], input.text,
          body.theme-dark button, body.theme-dark input[type="button"], body.theme-dark input[type="submit"], body.theme-dark input[type="reset"],
          body.theme-dark .btn, body.theme-dark .button, body.theme-dark [class*="btn"], body.theme-dark [class*="button"],
          body.theme-dark select, body.theme-dark .select, body.theme-dark [class*="select"], body.theme-dark .dropdown, body.theme-dark [class*="dropdown"],
          body.theme-dark input[type="text"], body.theme-dark input[type="search"], body.theme-dark input[type="email"], body.theme-dark input[type="number"],
          body.theme-dark .js-search_groups, body.theme-dark [class*="search"], body.theme-dark [class*="input"], body.theme-dark input.text {
            background-color: #e0e0e0 !important;
            color: #333333 !important;
            border-color: #cccccc !important;
          }
          button:hover, input[type="button"]:hover, input[type="submit"]:hover,
          .btn:hover, .button:hover, [class*="btn"]:hover,
          body.theme-dark button:hover, body.theme-dark input[type="button"]:hover, body.theme-dark input[type="submit"]:hover,
          body.theme-dark .btn:hover, body.theme-dark .button:hover, body.theme-dark [class*="btn"]:hover {
            background-color: #d0d0d0 !important;
            color: #000000 !important;
          }
          select:hover, .select:hover, [class*="select"]:hover,
          input[type="text"]:hover, input[type="search"]:hover, input[type="email"]:hover, input[type="number"]:hover,
          .js-search_groups:hover, [class*="search"]:hover, [class*="input"]:hover,
          body.theme-dark select:hover, body.theme-dark .select:hover, body.theme-dark [class*="select"]:hover,
          body.theme-dark input[type="text"]:hover, body.theme-dark input[type="search"]:hover, body.theme-dark input[type="email"]:hover, body.theme-dark input[type="number"]:hover,
          body.theme-dark .js-search_groups:hover, body.theme-dark [class*="search"]:hover, body.theme-dark [class*="input"]:hover {
            background-color: #d0d0d0 !important;
            border-color: #bbbbbb !important;
          }
          input[type="text"]:focus, input[type="search"]:focus, input[type="email"]:focus, input[type="number"]:focus,
          .js-search_groups:focus, [class*="search"]:focus, [class*="input"]:focus,
          body.theme-dark input[type="text"]:focus, body.theme-dark input[type="search"]:focus, body.theme-dark input[type="email"]:focus, body.theme-dark input[type="number"]:focus,
          body.theme-dark .js-search_groups:focus, body.theme-dark [class*="search"]:focus, body.theme-dark [class*="input"]:focus {
            background-color: #d0d0d0 !important;
            border-color: #bbbbbb !important;
          }
          /* Exempt account bar icons from button coloration */
          .account_bar_icon, .fa-question-circle.account_bar_icon,
          #account .account_bar_icon, #account .fa-question-circle,
          a .account_bar_icon, a .fa-question-circle.account_bar_icon,
          body.theme-dark .account_bar_icon, body.theme-dark .fa-question-circle.account_bar_icon,
          body.theme-dark #account .account_bar_icon, body.theme-dark #account .fa-question-circle,
          body.theme-dark a .account_bar_icon, body.theme-dark a .fa-question-circle.account_bar_icon {
            background-color: transparent !important;
            border-color: transparent !important;
          }
        `;
      }

      // Custom header color
      if (result.headerColor) {
        css += `
          .header { background-color: ${result.headerColor} !important; }
          .file-viewer-controls { background-color: ${result.headerColor} !important; }
          .document_viewer_controls { background-color: ${result.headerColor} !important; }
        `;
      }

      // Custom header text color
      if (result.headerTextColor) {
        css += `
          .header h1, .header .nav a, .header .nav a:hover { color: ${result.headerTextColor} !important; }
          .header .nav a::after { background-color: ${result.headerTextColor} !important; }
        `;
      }

      // Custom background color - override dark mode aggressively
      if (result.backgroundColor) {
        css += `
          body, body.theme-dark, body.theme-auto { background-color: ${result.backgroundColor} !important; }
          body #main, body main, body #content, body .singlecol, body #colwrap,
          body.theme-dark #main, body.theme-dark main, body.theme-dark #content, body.theme-dark .singlecol, body.theme-dark #colwrap,
          body.theme-auto #main, body.theme-auto main, body.theme-auto #content, body.theme-auto .singlecol, body.theme-auto #colwrap { background-color: ${result.backgroundColor} !important; }
        `;
      }

      // Custom text color - override dark mode
      if (result.textColor) {
        css += `
          body, body.theme-dark, body.theme-auto { color: ${result.textColor} !important; }
          body .box, body.theme-dark .box, body.theme-auto .box { color: ${result.textColor} !important; }
          body #main, body main, body #content,
          body.theme-dark #main, body.theme-dark main, body.theme-dark #content,
          body.theme-auto #main, body.theme-auto main, body.theme-auto #content { color: ${result.textColor} !important; }
          .js-name, .bigname, #person_name { color: ${result.textColor} !important; }
        `;
      }

      // Custom header tab color - apply AFTER other colors so it takes precedence
      if (result.headerTabColor) {
        css += `
          /* Header navigation tabs - override all existing styles including header text color */
          .header .nav a.js-header-tab, 
          .header .nav .js-header-tab, 
          .header .nav .js-header-tab.remote_nav,
          .header .nav #tab_home,
          .header .nav #tab_profile,
          .header .nav #tab_my_courses,
          .header .nav #tab_contacts,
          #tab_home, #tab_profile, #tab_my_courses, #tab_contacts,
          .js-header-tab, 
          .js-header-tab.remote_nav,
          body.theme-dark .header .nav a.js-header-tab,
          body.theme-dark .header .nav .js-header-tab, 
          body.theme-dark .header .nav .js-header-tab.remote_nav,
          body.theme-dark .header .nav #tab_home,
          body.theme-dark .header .nav #tab_profile,
          body.theme-dark .header .nav #tab_my_courses,
          body.theme-dark .header .nav #tab_contacts,
          body.theme-dark #tab_home, body.theme-dark #tab_profile, 
          body.theme-dark #tab_my_courses, body.theme-dark #tab_contacts,
          body.theme-dark .js-header-tab, 
          body.theme-dark .js-header-tab.remote_nav { 
            color: ${result.headerTabColor} !important; 
          }
          .header .nav a.js-header-tab:hover,
          .header .nav .js-header-tab:hover,
          #tab_home:hover, #tab_profile:hover, #tab_my_courses:hover, #tab_contacts:hover,
          .js-header-tab:hover, 
          body.theme-dark .header .nav a.js-header-tab:hover,
          body.theme-dark .header .nav .js-header-tab:hover,
          body.theme-dark #tab_home:hover, body.theme-dark #tab_profile:hover,
          body.theme-dark #tab_my_courses:hover, body.theme-dark #tab_contacts:hover,
          body.theme-dark .js-header-tab:hover { 
            color: ${result.headerTabColor} !important; 
            opacity: 0.8;
          }
          .header .nav a.js-header-tab.current,
          .header .nav .js-header-tab.current,
          #tab_home.current, #tab_profile.current, #tab_my_courses.current, #tab_contacts.current,
          .js-header-tab.current, 
          body.theme-dark .header .nav a.js-header-tab.current,
          body.theme-dark .header .nav .js-header-tab.current,
          body.theme-dark #tab_home.current, body.theme-dark #tab_profile.current,
          body.theme-dark #tab_my_courses.current, body.theme-dark #tab_contacts.current,
          body.theme-dark .js-header-tab.current { 
            color: ${result.headerTabColor} !important; 
          }
          .header .nav a.js-header-tab::after,
          .header .nav .js-header-tab::after,
          #tab_home::after, #tab_profile::after, #tab_my_courses::after, #tab_contacts::after,
          .js-header-tab::after, 
          body.theme-dark .header .nav a.js-header-tab::after,
          body.theme-dark .header .nav .js-header-tab::after,
          body.theme-dark #tab_home::after, body.theme-dark #tab_profile::after,
          body.theme-dark #tab_my_courses::after, body.theme-dark #tab_contacts::after,
          body.theme-dark .js-header-tab::after { 
            background-color: ${result.headerTabColor} !important; 
          }
        `;
      }

      // Custom accent color - apply to remote nav buttons and links
      if (result.accentColor) {
        css += `
          a { color: ${result.accentColor} !important; }
          .remote_nav { color: ${result.accentColor} !important; }
          .remote_nav:hover { 
            color: ${result.accentColor} !important; 
            opacity: 0.8;
          }
          .remote_nav.current { 
            background-color: ${result.accentColor} !important; 
            color: #ffffff !important; 
          }
          .folder.remote_nav, a.folder.remote_nav { color: ${result.accentColor} !important; }
          .folder.remote_nav:hover, a.folder.remote_nav:hover { 
            color: ${result.accentColor} !important; 
            opacity: 0.8;
          }
          .folder.remote_nav .fa-light, .folder.remote_nav .fa-regular, .folder.remote_nav .fa-solid,
          a.folder.remote_nav .fa-light, a.folder.remote_nav .fa-regular, a.folder.remote_nav .fa-solid,
          .folder.remote_nav span, a.folder.remote_nav span { color: inherit !important; }
          .folder.remote_nav.current, a.folder.remote_nav.current { 
            background-color: ${result.accentColor} !important; 
            color: #ffffff !important; 
          }
          .folder.remote_nav.current .fa-light, .folder.remote_nav.current .fa-regular, .folder.remote_nav.current .fa-solid,
          a.folder.remote_nav.current .fa-light, a.folder.remote_nav.current .fa-regular, a.folder.remote_nav.current .fa-solid { color: #ffffff !important; }
          .currentControlTab { 
            background-color: ${result.accentColor} !important; 
            color: #ffffff !important; 
          }
          #controltabs .remote_nav, #controltabs a { 
            color: ${result.accentColor} !important; 
            font-weight: 600 !important; 
          }
          #controltabs .remote_nav:hover, #controltabs a:hover { 
            color: ${result.accentColor} !important; 
            opacity: 0.8;
          }
          #controltabs .currentControlTab { 
            background-color: ${result.accentColor} !important; 
            color: #ffffff !important; 
            font-weight: 700 !important; 
          }
        `;
      }

      // Custom course link color - apply specifically to course offering links
      // This comes after accent color to override it for course links
      if (result.courseLinkColor) {
        css += `
          a.remote_nav[href*="courseofferings"],
          a.remote_nav[href*="/courseofferings/"],
          a.remote_nav[href*="router/courseofferings"],
          .remote_nav[href*="courseofferings"],
          .remote_nav[href*="/courseofferings/"],
          .remote_nav[href*="router/courseofferings"] {
            color: ${result.courseLinkColor} !important;
          }
          a.remote_nav[href*="courseofferings"]:hover,
          a.remote_nav[href*="/courseofferings/"]:hover,
          a.remote_nav[href*="router/courseofferings"]:hover,
          .remote_nav[href*="courseofferings"]:hover,
          .remote_nav[href*="/courseofferings/"]:hover,
          .remote_nav[href*="router/courseofferings"]:hover {
            color: ${result.courseLinkColor} !important;
            opacity: 0.8;
          }
        `;
      }

      // Custom link color (general links)
      if (result.linkColor) {
        css += `
          /* General links - exclude header tabs, course links, and account bar elements */
          a:not(.js-header-tab):not(.js-header-tab *):not([href*="courseofferings"].remote_nav):not(.remote_nav[href*="courseofferings"]):not(.account_bar_icon):not(.fa-language):not(.show_dropdown):not(.dd-wrap *):not(#account *) {
            color: ${result.linkColor} !important;
          }
          a:not(.js-header-tab):not(.js-header-tab *):not([href*="courseofferings"].remote_nav):not(.remote_nav[href*="courseofferings"]):not(.account_bar_icon):not(.fa-language):not(.show_dropdown):not(.dd-wrap *):not(#account *):hover {
            color: ${result.linkColor} !important;
            opacity: 0.8;
          }
          /* Dialog links specifically */
          a.dialog, a[class*="dialog"] {
            color: ${result.linkColor} !important;
          }
          a.dialog:hover, a[class*="dialog"]:hover {
            color: ${result.linkColor} !important;
            opacity: 0.8;
          }
          /* Calendar event links */
          a[href*="eventmanager"], a[href*="calendar"]:not(.js-header-tab) {
            color: ${result.linkColor} !important;
          }
          a[href*="eventmanager"]:hover, a[href*="calendar"]:not(.js-header-tab):hover {
            color: ${result.linkColor} !important;
            opacity: 0.8;
          }
        `;
      }

      // Custom account bar colors
      if (result.accountBarBackgroundColor) {
        css += `
          #account { background-color: ${result.accountBarBackgroundColor} !important; }
        `;
      }
      if (result.accountBarTextColor) {
        css += `
          #account nav a, #account nav a.active_app, #account .account_right a,
          #account .srch a, #account .account-user, #account .account_bar_icon,
          #account .account_help, #account .account_alerts_icon,
          #account .srch-placeholder, #account .srch-search-input {
            color: ${result.accountBarTextColor} !important;
          }
          #account nav a:hover, #account .account_right a:hover {
            color: ${result.accountBarTextColor} !important;
            opacity: 0.8;
          }
          #account nav a.active_app {
            background-color: ${result.accountBarTextColor} !important;
            color: ${result.accountBarBackgroundColor || '#ffffff'} !important;
          }
        `;
      }

      // Custom secondary text color - applies to profile info, contact buttons, control tabs, uploader, gray links, etc.
      if (result.secondaryTextColor) {
        css += `
          .profile_display_program, .js-person_time, .js-tip, .js-tip span,
          a[href*="send_email"], a[href*="send_text"], a[href*="email_faculty"],
          .uploader-browse, .uploader-drop-area, .uploader-browse span,
          #controltabs .remote_nav, #controltabs a,
          .column_item_details, .column_item_details strong, .column_item_details span.splitter,
          .column_item_details a.remote_nav, .column_item_details a.graylink_lighter,
          .graylink, .graylink_lighter, .txt-clr-subtle, .txt-clr-inherit, .fa-clr-subtle,
          .splitter, .bullet, .social_counter, .timeago, .read_more, .download_file,
          .comment-content, .txt-inline_with_form_elements, .farleftcol_chunk,
          .footer, .footer a, .footer span,
          .graylink .fa-light, .graylink .fa-regular, .graylink .fa-solid,
          .graylink_lighter .fa-light, .graylink_lighter .fa-regular, .graylink_lighter .fa-solid,
          .txt-clr-subtle .fa-light, .txt-clr-subtle .fa-regular, .txt-clr-subtle .fa-solid,
          .fa-clr-subtle, .fa-clr-inherit, .icon-add-hvr, .icon-add-hvr .fa-light,
          .icon-add-hvr .fa-regular, .icon-add-hvr .fa-solid,
          .farleftcol_chunk .fa-light, .farleftcol_chunk .fa-regular, .farleftcol_chunk .fa-solid,
          .uploader-browse .fa-light, .uploader-browse .fa-regular, .uploader-browse .fa-solid,
          .footer .fa-light, .footer .fa-regular, .footer .fa-solid,
          a.graylink .fa-light, a.graylink .fa-regular, a.graylink .fa-solid,
          .download_file .fa-light, .download_file .fa-regular, .download_file .fa-solid,
          .read_more .fa-light, .read_more .fa-regular, .read_more .fa-solid,
          .drop-down-list-link .fa-light, .drop-down-list-link .fa-regular, .drop-down-list-link .fa-solid,
          .post-ancillary .fa-light, .post-ancillary .fa-regular, .post-ancillary .fa-solid,
          .feed-post .fa-light, .feed-post .fa-regular, .feed-post .fa-solid,
          [class*="fa-clr-subtle"], [class*="fa-clr-inherit"],
          .file-meter, .filesok, .txt-sz-s, .txt-sz-l, .no_data_message, .notice,
          .side, .files-side, .filestable, .js-folder_contents_wrapper,
          .file-meter .txt-clr-subtle, .files-side .txt-clr-subtle {
            color: ${result.secondaryTextColor} !important;
          }
        `;
      }

      // Calendar event list items - transparent background
      css += `
        li.clear[style*="clear:left"],
        li.clear[style*="clear: left"],
        li.clear {
          background-color: transparent !important;
          background: transparent !important;
        }
        li.clear ul,
        li.clear ul li {
          background-color: transparent !important;
          background: transparent !important;
        }
      `;

      // Library catalog: controltabs nav + searchbox – transparent backgrounds
      css += `
        #controltabs,
        #searchbox,
        #searchbox .select,
        #searchbox form,
        #searchbox form label,
        #searchbox .go-button {
          background-color: transparent !important;
          background: transparent !important;
        }
      `;

      // Custom fill ins color for table rows (default 5% opacity)
      if (result.fillInsColor) {
        // Convert hex to RGB for rgba
        let hex = result.fillInsColor.replace('#', '');
        // Handle 3-digit hex codes
        if (hex.length === 3) {
          hex = hex.split('').map(char => char + char).join('');
        }
        const r = parseInt(hex.substr(0, 2), 16);
        const g = parseInt(hex.substr(2, 2), 16);
        const b = parseInt(hex.substr(4, 2), 16);
        
        css += `
          tr.altrow, tbody tr.altrow, table tr.altrow,
          tbody tr.altrow td, table tr.altrow td {
            background-color: rgba(${r}, ${g}, ${b}, 0.05) !important;
            background: rgba(${r}, ${g}, ${b}, 0.05) !important;
          }
          /* Also apply to regular rows if they have alternating pattern */
          tbody tr:nth-child(even), table tbody tr:nth-child(even),
          tbody tr:nth-child(even) td, table tbody tr:nth-child(even) td {
            background-color: rgba(${r}, ${g}, ${b}, 0.05) !important;
            background: rgba(${r}, ${g}, ${b}, 0.05) !important;
          }
          /* Hover states - increase opacity to 15% */
          tr.altrow:hover, tbody tr.altrow:hover, table tr.altrow:hover,
          tbody tr.altrow:hover td, table tr.altrow:hover td,
          tbody tr:nth-child(even):hover, table tbody tr:nth-child(even):hover,
          tbody tr:nth-child(even):hover td, table tbody tr:nth-child(even):hover td,
          tbody tr:hover, table tbody tr:hover,
          tbody tr:hover td, table tbody tr:hover td {
            background-color: rgba(${r}, ${g}, ${b}, 0.15) !important;
            background: rgba(${r}, ${g}, ${b}, 0.15) !important;
          }
        `;
      } else {
        // Default: black at 5% opacity if no custom color set
        css += `
          tr.altrow, tbody tr.altrow, table tr.altrow,
          tbody tr.altrow td, table tr.altrow td {
            background-color: rgba(0, 0, 0, 0.05) !important;
            background: rgba(0, 0, 0, 0.05) !important;
          }
          tbody tr:nth-child(even), table tbody tr:nth-child(even),
          tbody tr:nth-child(even) td, table tbody tr:nth-child(even) td {
            background-color: rgba(0, 0, 0, 0.05) !important;
            background: rgba(0, 0, 0, 0.05) !important;
          }
          /* Hover states - increase opacity to 15% */
          tr.altrow:hover, tbody tr.altrow:hover, table tr.altrow:hover,
          tbody tr.altrow:hover td, table tr.altrow:hover td,
          tbody tr:nth-child(even):hover, table tbody tr:nth-child(even):hover,
          tbody tr:nth-child(even):hover td, table tbody tr:nth-child(even):hover td,
          tbody tr:hover, table tbody tr:hover,
          tbody tr:hover td, table tbody tr:hover td {
            background-color: rgba(0, 0, 0, 0.15) !important;
            background: rgba(0, 0, 0, 0.15) !important;
          }
        `;
      }

      // Custom button and dropdown color
      if (result.buttonDropdownColor) {
        // Convert hex to RGB for rgba with opacity
        let hex = result.buttonDropdownColor.replace('#', '');
        // Handle 3-digit hex codes
        if (hex.length === 3) {
          hex = hex.split('').map(char => char + char).join('');
        }
        const r = parseInt(hex.substr(0, 2), 16);
        const g = parseInt(hex.substr(2, 2), 16);
        const b = parseInt(hex.substr(4, 2), 16);
        
        css += `
          button, input[type="button"], input[type="submit"], input[type="reset"],
          .btn, .button, [class*="btn"], [class*="button"],
          select, .select, [class*="select"], .dropdown, [class*="dropdown"],
          input[type="text"], input[type="search"], input[type="email"], input[type="number"],
          .js-search_groups, [class*="search"], [class*="input"], input.text {
            background-color: ${result.buttonDropdownColor} !important;
            border-color: ${result.buttonDropdownColor} !important;
          }
          button:hover, input[type="button"]:hover, input[type="submit"]:hover,
          .btn:hover, .button:hover, [class*="btn"]:hover {
            background-color: rgba(${r}, ${g}, ${b}, 0.85) !important;
            border-color: rgba(${r}, ${g}, ${b}, 0.85) !important;
          }
          select:hover, .select:hover, [class*="select"]:hover,
          input[type="text"]:hover, input[type="search"]:hover, input[type="email"]:hover, input[type="number"]:hover,
          .js-search_groups:hover, [class*="search"]:hover, [class*="input"]:hover {
            background-color: rgba(${r}, ${g}, ${b}, 0.9) !important;
            border-color: rgba(${r}, ${g}, ${b}, 0.9) !important;
          }
          input[type="text"]:focus, input[type="search"]:focus, input[type="email"]:focus, input[type="number"]:focus,
          .js-search_groups:focus, [class*="search"]:focus, [class*="input"]:focus {
            background-color: rgba(${r}, ${g}, ${b}, 0.9) !important;
            border-color: rgba(${r}, ${g}, ${b}, 0.9) !important;
          }
          /* Exempt account bar icons and dropdown links from button coloration */
          .account_bar_icon, .fa-question-circle.account_bar_icon,
          #account .account_bar_icon, #account .fa-question-circle,
          a .account_bar_icon, a .fa-question-circle.account_bar_icon,
          .fa-language, a.fa-language, .localization-dropdown a,
          .localization-dropdown a.fa-language, .localization-dropdown a.show_dropdown,
          .localization-dropdown a.dd-no-label, .localization-dropdown a[aria-haspopup="menu"],
          .dd-wrap.localization-dropdown a, .dd-wrap.localization-dropdown a.fa-language,
          .show_dropdown, a.show_dropdown, .dd-no-label, a.dd-no-label,
          a[aria-haspopup="menu"], a[role="button"].show_dropdown,
          a.fa-light.fa-language, a.fa-clr-inherit.fa-language,
          .footer .fa-language, .footer a.fa-language, .footer .localization-dropdown a,
          .drop-down-list-link, a.drop-down-list-link {
            background-color: transparent !important;
            border-color: transparent !important;
          }
        `;
      }

      // Custom alert and error color
      if (result.alertErrorColor) {
        css += `
          .error, .alert, .warning, .success, .info,
          p.error, div.error, span.error, .error p, .error span,
          .alert p, .alert span, .warning p, .warning span {
            background-color: ${result.alertErrorColor} !important;
            color: ${result.alertErrorColor} !important;
            border-color: ${result.alertErrorColor} !important;
          }
        `;
      } else {
        // Default: black at 5% opacity if no custom color set
        css += `
          tr.altrow, tbody tr.altrow, table tr.altrow,
          tbody tr.altrow td, table tr.altrow td {
            background-color: rgba(0, 0, 0, 0.05) !important;
            background: rgba(0, 0, 0, 0.05) !important;
          }
          tbody tr:nth-child(even), table tbody tr:nth-child(even),
          tbody tr:nth-child(even) td, table tbody tr:nth-child(even) td {
            background-color: rgba(0, 0, 0, 0.05) !important;
            background: rgba(0, 0, 0, 0.05) !important;
          }
          /* Hover states - increase opacity to 15% */
          tr.altrow:hover, tbody tr.altrow:hover, table tr.altrow:hover,
          tbody tr.altrow:hover td, table tr.altrow:hover td,
          tbody tr:nth-child(even):hover, table tbody tr:nth-child(even):hover,
          tbody tr:nth-child(even):hover td, table tbody tr:nth-child(even):hover td,
          tbody tr:hover, table tbody tr:hover,
          tbody tr:hover td, table tbody tr:hover td {
            background-color: rgba(0, 0, 0, 0.15) !important;
            background: rgba(0, 0, 0, 0.15) !important;
          }
        `;
      }


      // Calendar styling - ensure calendar days are white and month header buttons are light gray
      // Apply to default theme only (other themes handle their own calendar styling)
      if (result.theme === 'light' || !result.theme || result.theme === 'default') {
        css += `
          /* Calendar month header buttons - very light gray (closer to white) */
          .cellmothreg, .cellmothreg a, .cal-month-header, .month-header,
          [class*="cellmothreg"], [class*="month-header"],
          body.theme-dark .cellmothreg, body.theme-dark .cellmothreg a, 
          body.theme-dark .cal-month-header, body.theme-dark .month-header,
          body.theme-dark [class*="cellmothreg"], body.theme-dark [class*="month-header"] {
            background-color: #f5f5f5 !important;
            color: #333333 !important;
          }
          .cellmothreg:hover, .cellmothreg a:hover,
          [class*="cellmothreg"]:hover,
          body.theme-dark .cellmothreg:hover, body.theme-dark .cellmothreg a:hover,
          body.theme-dark [class*="cellmothreg"]:hover {
            background-color: #e8e8e8 !important;
          }
          /* Active/highlighted calendar month button - very light gray */
          .cellmothreg.current, .cellmothreg.active, .cellmothreg.selected,
          [class*="cellmothreg"].current, [class*="cellmothreg"].active,
          body.theme-dark .cellmothreg.current, body.theme-dark .cellmothreg.active, 
          body.theme-dark .cellmothreg.selected,
          body.theme-dark [class*="cellmothreg"].current, body.theme-dark [class*="cellmothreg"].active {
            background-color: #e0e0e0 !important;
            color: #333333 !important;
          }
        `;
      }

      // Custom font family - load Google Fonts if needed
      if (result.fontFamily) {
        // Map of fonts to their Google Fonts names
        const fontMap = {
          "'Inter', sans-serif": 'Inter',
          "'Roboto', sans-serif": 'Roboto',
          "'Open Sans', sans-serif": 'Open+Sans',
          "'Montserrat', sans-serif": 'Montserrat',
          "'Poppins', sans-serif": 'Poppins',
          "'Lato', sans-serif": 'Lato',
          "'Nunito', sans-serif": 'Nunito',
          "'Raleway', sans-serif": 'Raleway',
          "'Source Sans Pro', sans-serif": 'Source+Sans+Pro',
          "'Ubuntu', sans-serif": 'Ubuntu',
          "'Work Sans', sans-serif": 'Work+Sans',
          "'Comfortaa', sans-serif": 'Comfortaa',
          "'Quicksand', sans-serif": 'Quicksand',
          "'Rubik', sans-serif": 'Rubik',
          "'Fira Sans', sans-serif": 'Fira+Sans',
          "'Merriweather', serif": 'Merriweather',
          "'Lora', serif": 'Lora',
          "'Playfair Display', serif": 'Playfair+Display',
          "'Crimson Text', serif": 'Crimson+Text',
          "'Libre Baskerville', serif": 'Libre+Baskerville',
          "'PT Serif', serif": 'PT+Serif',
          "'Fira Code', monospace": 'Fira+Code',
          "'Source Code Pro', monospace": 'Source+Code+Pro',
          "'Roboto Mono', monospace": 'Roboto+Mono',
          "'Oswald', sans-serif": 'Oswald',
          "'Bebas Neue', sans-serif": 'Bebas+Neue',
          "'Righteous', sans-serif": 'Righteous',
          "'Bangers', sans-serif": 'Bangers'
        };
        
        const fontName = fontMap[result.fontFamily];
        if (fontName && !document.getElementById('google-font-' + fontName)) {
          const link = document.createElement('link');
          link.id = 'google-font-' + fontName;
          link.rel = 'stylesheet';
          link.href = `https://fonts.googleapis.com/css2?family=${fontName}:wght@400;500;600;700&display=swap`;
          document.head.appendChild(link);
        }
        
        css += `body, .header, .box, #main, main, #content { font-family: ${result.fontFamily} !important; }`;
      }

      // Custom header text font - separate font for university name
      if (result.headerTextFont) {
        // Map of fonts to their Google Fonts names
        const fontMap = {
          "'Inter', sans-serif": 'Inter',
          "'Roboto', sans-serif": 'Roboto',
          "'Open Sans', sans-serif": 'Open+Sans',
          "'Montserrat', sans-serif": 'Montserrat',
          "'Poppins', sans-serif": 'Poppins',
          "'Lato', sans-serif": 'Lato',
          "'Nunito', sans-serif": 'Nunito',
          "'Raleway', sans-serif": 'Raleway',
          "'Source Sans Pro', sans-serif": 'Source+Sans+Pro',
          "'Ubuntu', sans-serif": 'Ubuntu',
          "'Work Sans', sans-serif": 'Work+Sans',
          "'Comfortaa', sans-serif": 'Comfortaa',
          "'Quicksand', sans-serif": 'Quicksand',
          "'Rubik', sans-serif": 'Rubik',
          "'Fira Sans', sans-serif": 'Fira+Sans',
          "'Merriweather', serif": 'Merriweather',
          "'Lora', serif": 'Lora',
          "'Playfair Display', serif": 'Playfair+Display',
          "'Crimson Text', serif": 'Crimson+Text',
          "'Libre Baskerville', serif": 'Libre+Baskerville',
          "'PT Serif', serif": 'PT+Serif',
          "'Fira Code', monospace": 'Fira+Code',
          "'Source Code Pro', monospace": 'Source+Code+Pro',
          "'Roboto Mono', monospace": 'Roboto+Mono',
          "'Oswald', sans-serif": 'Oswald',
          "'Bebas Neue', sans-serif": 'Bebas+Neue',
          "'Righteous', sans-serif": 'Righteous',
          "'Bangers', sans-serif": 'Bangers'
        };
        
        const fontName = fontMap[result.headerTextFont];
        if (fontName && !document.getElementById('google-font-header-' + fontName)) {
          const link = document.createElement('link');
          link.id = 'google-font-header-' + fontName;
          link.rel = 'stylesheet';
          link.href = `https://fonts.googleapis.com/css2?family=${fontName}:wght@400;500;600;700&display=swap`;
          document.head.appendChild(link);
        }
        
        css += `.js-header-text, .header .js-header-text, h1 .js-header-text, .header-heading-wrap .js-header-text { font-family: ${result.headerTextFont} !important; }`;
      }

      // Custom font size
      if (result.fontSize) {
        const size = result.fontSize + 'px';
        css += `body { font-size: ${size} !important; }`;
      }

      // Custom border radius
      if (result.borderRadius !== undefined) {
        const radius = result.borderRadius + 'px';
        css += `
          .box { border-radius: ${radius} !important; }
          .header { border-radius: 0 0 ${radius} ${radius} !important; }
        `;
      }

      // Custom spacing
      if (result.spacing !== undefined) {
        const spacing = result.spacing + 'px';
        css += `
          .box { padding: ${spacing} !important; margin: ${spacing} 0 !important; }
          .header { padding: ${spacing} !important; }
        `;
      }

      // Custom background image (storage ref or legacy .data)
      chrome.storage.local.get(['backgroundImage'], function(imageResult) {
        const bg = imageResult.backgroundImage;
        function useImage(imageData) {
          if (imageData) {
            css += `
              body, body.theme-dark, body.theme-auto {
                background-image: url('${imageData}') !important;
                background-size: cover !important;
                background-position: center !important;
                background-repeat: no-repeat !important;
                background-attachment: fixed !important;
              }
              body #main, body main, body #content, body .singlecol, body #colwrap {
                background-color: transparent !important;
              }
            `;
          }
          styleElement.textContent = css;
          if (onDone) { onDone(); onDone = null; }
        }
        if (bg && bg.data) {
          useImage(bg.data);
        } else if (bg && bg.id) {
          moduliGetMedia(MODULI_STORES.IMAGES, bg.id, function(_, item) {
            useImage(item && item.data ? item.data : null);
          });
        } else {
          useImage(null);
        }
      });
    });
  }

  // Enable audio after user interaction (required for autoplay)
  const enableAudio = function() {
    if (!audioEnabled) {
      audioEnabled = true;
      console.log('Mod-uli: User interaction detected, enabling audio');
      
      // Force reload music if it exists but isn't loading
      if (!isContextValid()) return;
      try {
        chrome.storage.local.get(['backgroundMusic', 'savedMusic'], function(result) {
          try {
            if (!isContextValid()) return;
            // Check if music is enabled and get data
            let musicEnabled = false;
            let musicData = null;
            
            if (result.backgroundMusic) {
              if (result.backgroundMusic.id && result.savedMusic && result.savedMusic[result.backgroundMusic.id]) {
                musicEnabled = result.savedMusic[result.backgroundMusic.id].enabled === true;
                musicData = result.savedMusic[result.backgroundMusic.id].data;
              } else if (result.backgroundMusic.data) {
                musicEnabled = result.backgroundMusic.enabled === true;
                musicData = result.backgroundMusic.data;
              }
            }
            
            if (musicEnabled && musicData) {
              console.log('Mod-uli: User interaction - music enabled, forcing load and play');
              
              // If audio exists but readyState is 0, reload it with user interaction context
              if (backgroundAudio) {
                if (backgroundAudio.readyState === 0) {
                  console.log('Mod-uli: Audio readyState is 0, forcing reload after user interaction');
                  backgroundAudio.src = musicData;
                  backgroundAudio.load();
                  
                  // Wait for it to load, then play
                  const waitAndPlay = function() {
                    if (backgroundAudio.readyState >= 2) {
                      console.log('Mod-uli: Audio ready after reload, playing');
                      playBackgroundMusic();
                    } else {
                      setTimeout(waitAndPlay, 200);
                    }
                  };
                  setTimeout(waitAndPlay, 500);
                } else {
                  console.log('Mod-uli: Audio ready, playing immediately');
                  playBackgroundMusic();
                }
              } else {
                // Audio doesn't exist, load it
                console.log('Mod-uli: No audio element, loading...');
                loadBackgroundMusic();
                setTimeout(function() {
                  if (backgroundAudio) {
                    playBackgroundMusic();
                  }
                }, 1000);
              }
            } else {
              console.log('Mod-uli: Cannot play - enabled:', musicEnabled, 'has data:', !!musicData);
            }
          } catch (e) { /* context invalidated */ }
        });
      } catch (e) { /* context invalidated */ }
    }
  };
  
  // Listen for user interaction (multiple events to catch any interaction)
  if (document.body) {
    document.body.addEventListener('click', enableAudio, { once: true, passive: true });
    document.body.addEventListener('keydown', enableAudio, { once: true, passive: true });
    document.body.addEventListener('touchstart', enableAudio, { once: true, passive: true });
  } else {
    // Wait for body to be available
    const waitForBody = setInterval(function() {
      if (document.body) {
        document.body.addEventListener('click', enableAudio, { once: true, passive: true });
        document.body.addEventListener('keydown', enableAudio, { once: true, passive: true });
        document.body.addEventListener('touchstart', enableAudio, { once: true, passive: true });
        clearInterval(waitForBody);
      }
    }, 100);
  }

  // Load click sound
  function loadClickSound() {
    chrome.storage.local.get(['clickSound'], function(result) {
      const ref = result.clickSound;
      
      function useSound(data, vol, en, cooldown) {
        if (!data) {
          clickSoundEnabled = false;
          clickSoundCooldown = 0;
          if (clickSoundAudio) { clickSoundAudio.pause(); clickSoundAudio.src = ''; }
          return;
        }
        clickSoundEnabled = en !== false;
        clickSoundCooldown = cooldown !== undefined ? cooldown : 0;
        if (!clickSoundAudio) {
          clickSoundAudio = new Audio(data);
          clickSoundAudio.preload = 'auto';
          clickSoundAudio.style.display = 'none';
          clickSoundAudio.style.position = 'absolute';
          clickSoundAudio.style.visibility = 'hidden';
          if (document.body) document.body.appendChild(clickSoundAudio);
          else {
            const iv = setInterval(function() {
              if (document.body) { document.body.appendChild(clickSoundAudio); clearInterval(iv); }
            }, 100);
          }
        }
        clickSoundAudio.src = data;
        clickSoundAudio.volume = vol !== undefined ? vol : 0.5;
        clickSoundAudio.load();
      }
      
      if (!ref) {
        useSound(null);
        return;
      }
      if (ref.data) {
        useSound(ref.data, ref.volume, ref.enabled, ref.cooldown);
        return;
      }
      if (ref.id) {
        moduliGetMedia(MODULI_STORES.CLICK_SOUNDS, ref.id, function(_, item) {
          if (!item || !item.data) { useSound(null); return; }
          useSound(item.data, ref.volume !== undefined ? ref.volume : item.volume, ref.enabled !== undefined ? ref.enabled : item.enabled, ref.cooldown !== undefined ? ref.cooldown : 0);
        });
        return;
      }
      useSound(null);
    });
  }
  
  // Play click sound
  function playClickSound() {
    if (!clickSoundEnabled || !clickSoundAudio || clickSoundAudio.readyState < 2) {
      return;
    }
    
    // Check cooldown
    const now = Date.now();
    if (clickSoundCooldown > 0 && (now - lastClickSoundTime) < clickSoundCooldown) {
      return; // Still in cooldown, don't play
    }
    
    // Reset to start and play
    clickSoundAudio.currentTime = 0;
    lastClickSoundTime = now;
    const playPromise = clickSoundAudio.play();
    if (playPromise !== undefined) {
      playPromise.catch(function(error) {
        console.log('Mod-uli: Click sound play error:', error);
      });
    }
  }
  
  // Set up click sound listeners on ALL clickable elements
  function setupClickSoundListeners() {
    // Use event delegation on document to catch ALL clicks
    document.addEventListener('click', function(e) {
      const target = e.target;
      
      // Get the actual element (handle text nodes)
      let element = target;
      if (target.nodeType === 3) { // Text node
        element = target.parentElement;
      }
      
      if (!element || element.nodeType !== 1) return; // Not an element
      
      // Skip if it's just plain text in a non-interactive container
      // Check if it's a text-only element with no interactive parent
      const isPlainText = (element.tagName === 'P' || 
                          element.tagName === 'SPAN' || 
                          element.tagName === 'DIV' ||
                          element.tagName === 'LI') &&
                          !element.closest('a') &&
                          !element.closest('button') &&
                          !element.onclick &&
                          !element.getAttribute('onclick') &&
                          !element.hasAttribute('href') &&
                          !element.hasAttribute('role') &&
                          element.tabIndex < 0 &&
                          window.getComputedStyle(element).cursor !== 'pointer' &&
                          !element.closest('[onclick]') &&
                          !element.closest('[role="button"]') &&
                          !element.closest('[role="link"]');
      
      // Play sound on everything EXCEPT plain text
      if (!isPlainText) {
        playClickSound();
      }
    }, true); // Use capture phase to catch all clicks
  }

  // Apply styles when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      applyStyles();
      // Load music after a short delay to ensure page is ready
      setTimeout(function() {
        console.log('Mod-uli: DOMContentLoaded - loading music');
        makeLogoClickable();
        makeHeaderTextClickable();
        loadBackgroundMusic();
        loadClickSound();
        setupClickSoundListeners();
        applyDirectoryImage();
        applyLogoImage();
      }, 500);
    });
  } else {
    applyStyles(hideLoadingOverlay);
    applyDirectoryImage();
    // Load music after a short delay to ensure page is ready
      setTimeout(function() {
        console.log('Mod-uli: DOM ready - loading music');
        makeLogoClickable();
        makeHeaderTextClickable();
        loadBackgroundMusic();
        loadClickSound();
        setupClickSoundListeners();
        applyLogoImage();
    }, 500);
  }
  
  // Also try loading music when storage is ready (in case content script loads before storage is set)
  setTimeout(function() {
    console.log('Mod-uli: Delayed music load check');
    loadBackgroundMusic();
  }, 2000);

  // Re-apply styles when storage changes
  chrome.storage.onChanged.addListener(function(changes, namespace) {
    if (namespace === 'sync' || namespace === 'local') {
      if (namespace === 'local' && changes.backgroundImage) {
        applyStyles();
      } else if (namespace === 'local' && changes.backgroundMusic) {
        if (changes.backgroundMusic.newValue) {
          const oldValue = changes.backgroundMusic.oldValue || {};
          const newValue = changes.backgroundMusic.newValue;
          
          // Check if enabled state changed - explicitly check for true
          const oldEnabled = oldValue.enabled === true;
          const newEnabled = newValue.enabled === true;
          console.log('Mod-uli: Enabled state change - old:', oldEnabled, 'new:', newEnabled);
          
          // Only proceed if music is actually enabled
          if (!newEnabled) {
            // Music disabled, pause it
            pauseBackgroundMusic();
            return;
          }
          
          // Check if it's a new music file (has data and old value didn't have the same data or ID)
          const isNewFile = newValue.data && (
            !oldValue.data || 
            oldValue.data !== newValue.data ||
            (newValue.id && oldValue.id !== newValue.id)
          );
          
          // Check if music ID changed (different music selected from library)
          const musicChanged = newValue.id && oldValue.id && newValue.id !== oldValue.id;
          
          // Only act on actual changes, not just reads
          const wasRemoved = !oldValue && newValue;
          const wasAdded = oldValue && !newValue;
          const actualChange = wasRemoved || wasAdded || isNewFile || musicChanged || (oldEnabled !== newEnabled);
          
          if (!actualChange) {
            // No actual change, just a read - don't do anything
            return;
          }
          
          if (isNewFile || musicChanged) {
            // New music file uploaded or different music selected, load it (will auto-play if enabled)
            console.log('Mod-uli: New music file detected, loading...');
            loadBackgroundMusic();
          } else if (oldEnabled !== newEnabled && backgroundAudio) {
            // Only enabled state changed, play or pause existing audio
            if (newEnabled) {
              playBackgroundMusic();
            } else {
              pauseBackgroundMusic();
            }
          } else if (!backgroundAudio && newValue.data && newEnabled) {
            // Music exists but audio not loaded, and it's enabled - load it
            console.log('Mod-uli: Music exists but not loaded, loading...');
            loadBackgroundMusic();
          } else if (!backgroundAudio && newValue.id && newEnabled) {
            // Music reference exists but audio not loaded, and it's enabled - load it
            console.log('Mod-uli: Music reference exists but not loaded, loading...');
            loadBackgroundMusic();
          }
        } else {
          removeBackgroundMusic();
        }
      } else if (namespace === 'local' && changes.clickSound) {
        // Click sound changed, reload it (will update cooldown)
        loadClickSound();
        // Also update cooldown directly if only cooldown changed
        if (changes.clickSound.newValue && changes.clickSound.newValue.cooldown !== undefined) {
          clickSoundCooldown = changes.clickSound.newValue.cooldown || 0;
        }
      } else {
        applyStyles();
      }
    }
  });

  // Debounced batch run after DOM changes (navigation, etc.). Avoids hundreds of
  // applyStyles/etc. runs during AJAX nav (home/files/calendar/library) which caused lag and flash.
  let navDebounceTimer = null;
  const NAV_DEBOUNCE_MS = 50;

  function runAfterNavSettles() {
    applyStyles(hideLoadingOverlay);
    makeLogoClickable();
    makeHeaderTextClickable();
    applyLogoImage();
    applyCursor();
    if (isDirectoryPage()) {
      applyDirectoryImage();
    }
  }

  function scheduleNavBatch() {
    if (navDebounceTimer) clearTimeout(navDebounceTimer);
    navDebounceTimer = setTimeout(function() {
      navDebounceTimer = null;
      requestAnimationFrame(function() {
        runAfterNavSettles();
      });
    }, NAV_DEBOUNCE_MS);
  }

  const observer = new MutationObserver(function() {
    scheduleNavBatch();
  });

  // Wait for body to exist before observing
  const startObserving = function() {
    if (document.body && document.body instanceof Node) {
      try {
        observer.observe(document.body, {
          childList: true,
          subtree: true
        });
      } catch (error) {
        console.error('Mod-uli: Error starting MutationObserver:', error);
      }
    }
  };
  
  // Try to start observing immediately, or wait for body
  if (document.body) {
    startObserving();
  } else {
    // Wait for body to be available
    const waitForBody = setInterval(function() {
      if (document.body) {
        startObserving();
        clearInterval(waitForBody);
      }
    }, 100);
    
    // Also try on DOMContentLoaded
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function() {
        if (document.body) {
          startObserving();
        }
      });
    }
  }
  
  // Store the custom logo data URL globally so we can reapply it if needed
  let customLogoData = null;
  let logoLoadInProgress = false;
  let logoLoadTimeout = null;
  let defaultLogoDataCache = null; // Cache the default logo data to avoid reloading
  let applyLogoImageTimeout = null; // Debounce timeout for applyLogoImage
  
  // Make logo clickable to return to dashboard
  
  // Load default shield logo automatically (with debouncing, cancellation, and caching)
  let defaultLogoLoadRequestId = 0;
  function loadDefaultLogoIfNeeded() {
    // Clear any pending timeout
    if (logoLoadTimeout) {
      clearTimeout(logoLoadTimeout);
      logoLoadTimeout = null;
    }
    
    // Increment request ID to cancel previous requests
    const currentRequestId = ++defaultLogoLoadRequestId;
    
    // Debounce rapid calls
    logoLoadTimeout = setTimeout(function() {
      chrome.storage.local.get(['logoImage'], function(result) {
        // If a newer request came in, cancel this one
        if (currentRequestId !== defaultLogoLoadRequestId) {
          return;
        }
        
        // If logo load is already in progress, skip (unless we have cache)
        if (logoLoadInProgress && !defaultLogoDataCache) {
          return;
        }
        
        // If we already have cached default logo data, use it immediately
        if (defaultLogoDataCache && !result.logoImage) {
          customLogoData = defaultLogoDataCache;
          const logo = document.getElementById('logo2');
          if (logo) {
            if (!logo.hasAttribute('data-moduli-original-src')) {
              logo.setAttribute('data-moduli-original-src', logo.src || '');
            }
            logo.src = defaultLogoDataCache;
            logo.setAttribute('data-moduli-replaced', 'true');
            if (!logo.hasAttribute('data-moduli-clickable')) {
              logo.setAttribute('data-moduli-clickable', 'true');
              logo.style.cursor = 'pointer';
              logo.addEventListener('click', function(e) {
                e.preventDefault();
                window.location.href = '/internal/common/home.php';
              });
            }
          }
          // Set storage reference if not already set
          chrome.storage.local.get(['logoImage'], function(check) {
            if (!check.logoImage) {
              chrome.storage.local.set({ logoImage: { id: 'logo_default_shield' } });
            }
          });
          logoLoadTimeout = null;
          return;
        }
        
        if (!result.logoImage && !logoLoadInProgress) {
          // No logo set, load default
          logoLoadInProgress = true;
          let logoUrl = null;
          try {
            if (isContextValid()) logoUrl = chrome.runtime.getURL('UatxFixed.png');
          } catch (e) { logoUrl = null; }
          if (!logoUrl) { logoLoadInProgress = false; return; }
          fetch(logoUrl)
            .then(response => {
              // Check if this request is still valid
              if (currentRequestId !== defaultLogoLoadRequestId) {
                logoLoadInProgress = false;
                return null;
              }
              if (!response.ok) {
                console.log('Mod-uli: Could not load default logo file');
                logoLoadInProgress = false;
                return null;
              }
              return response.blob();
            })
            .then(blob => {
              // Check if this request is still valid
              if (currentRequestId !== defaultLogoLoadRequestId) {
                logoLoadInProgress = false;
                return;
              }
              if (!blob) {
                logoLoadInProgress = false;
                return;
              }
              const reader = new FileReader();
              reader.onload = function(e) {
                // Check if this request is still valid
                if (currentRequestId !== defaultLogoLoadRequestId) {
                  logoLoadInProgress = false;
                  return;
                }
                const logoId = 'logo_default_shield';
                const imageInfo = {
                  id: logoId,
                  data: e.target.result,
                  fileName: 'UatxFixed.png',
                  type: 'image/png',
                  size: blob.size
                };
                // Cache the default logo data
                defaultLogoDataCache = e.target.result;
                
                // Use moduliPutMedia helper (need to create it or use chrome.runtime.sendMessage)
                chrome.runtime.sendMessage({ 
                  action: 'moduli_putMedia', 
                  store: MODULI_STORES.IMAGES, 
                  item: imageInfo
                }, function(r) {
                  if (chrome.runtime.lastError) {
                    console.log('Mod-uli: Error sending message to background:', chrome.runtime.lastError.message);
                    logoLoadInProgress = false;
                    return;
                  }
                  // Check if this request is still valid
                  if (currentRequestId !== defaultLogoLoadRequestId) {
                    logoLoadInProgress = false;
                    return;
                  }
                  logoLoadInProgress = false;
                  if (!r || !r.error) {
                    chrome.storage.local.get(['logoImage'], function(checkResult) {
                      // Double-check logo wasn't set while we were loading and request is still valid
                      if (currentRequestId === defaultLogoLoadRequestId && !checkResult.logoImage) {
                        chrome.storage.local.set({ logoImage: { id: logoId } }, function() {
                          // Apply immediately with the data we have
                          customLogoData = imageInfo.data;
                          const logo = document.getElementById('logo2');
                          if (logo) {
                            if (!logo.hasAttribute('data-moduli-original-src')) {
                              logo.setAttribute('data-moduli-original-src', logo.src || '');
                            }
                            logo.src = imageInfo.data;
                            logo.setAttribute('data-moduli-replaced', 'true');
                            if (!logo.hasAttribute('data-moduli-clickable')) {
                              logo.setAttribute('data-moduli-clickable', 'true');
                              logo.style.cursor = 'pointer';
                              logo.addEventListener('click', function(e) {
                                e.preventDefault();
                                window.location.href = '/internal/common/home.php';
                              });
                            }
                          }
                        });
                      }
                    });
                  }
                });
              };
              reader.onerror = function() {
                if (currentRequestId === defaultLogoLoadRequestId) {
                  logoLoadInProgress = false;
                }
              };
              reader.readAsDataURL(blob);
            })
            .catch(err => {
              if (currentRequestId === defaultLogoLoadRequestId) {
                console.log('Mod-uli: Error loading default logo:', err);
                logoLoadInProgress = false;
              }
            });
        } else {
          logoLoadTimeout = null;
        }
      });
    }, 100); // 100ms debounce
  }
  
  // Apply logo image replacement (with debouncing for rapid calls)
  function applyLogoImage() {
    // Clear any pending timeout
    if (applyLogoImageTimeout) {
      clearTimeout(applyLogoImageTimeout);
      applyLogoImageTimeout = null;
    }
    
    // Debounce rapid calls (e.g., when cycling through presets quickly)
    applyLogoImageTimeout = setTimeout(function() {
      chrome.storage.local.get(['logoImage'], function(result) {
        const ref = result.logoImage;
        if (!ref) {
          // No logo set, try to load default
          loadDefaultLogoIfNeeded();
          applyLogoImageTimeout = null;
          return;
        }
        
        function useImage(imageData) {
          if (!imageData) {
            customLogoData = null;
            removeLogoImage();
            return;
          }
          
          customLogoData = imageData; // Store globally for reapplication
          
          const logo = document.getElementById('logo2');
          if (logo) {
            // Store original src if not already stored
            if (!logo.hasAttribute('data-moduli-original-src')) {
              logo.setAttribute('data-moduli-original-src', logo.src || '');
            }
            logo.src = imageData;
            logo.setAttribute('data-moduli-replaced', 'true');
            // Ensure logo remains clickable
            if (!logo.hasAttribute('data-moduli-clickable')) {
              logo.setAttribute('data-moduli-clickable', 'true');
              logo.style.cursor = 'pointer';
              logo.addEventListener('click', function(e) {
                e.preventDefault();
                window.location.href = '/internal/common/home.php';
              });
            }
          } else {
            // Logo not found yet, wait for it
            const waitForLogo = setInterval(function() {
              const logoEl = document.getElementById('logo2');
              if (logoEl) {
                // Store original src if not already stored
                if (!logoEl.hasAttribute('data-moduli-original-src')) {
                  logoEl.setAttribute('data-moduli-original-src', logoEl.src || '');
                }
                logoEl.src = imageData;
                logoEl.setAttribute('data-moduli-replaced', 'true');
                if (!logoEl.hasAttribute('data-moduli-clickable')) {
                  logoEl.setAttribute('data-moduli-clickable', 'true');
                  logoEl.style.cursor = 'pointer';
                  logoEl.addEventListener('click', function(e) {
                    e.preventDefault();
                    window.location.href = '/internal/common/home.php';
                  });
                }
                clearInterval(waitForLogo);
              }
            }, 100);
            // Stop waiting after 5 seconds
            setTimeout(function() {
              clearInterval(waitForLogo);
            }, 5000);
          }
        }
        
        if (ref.data) {
          // Legacy: direct data
          useImage(ref.data);
        } else if (ref.id) {
          // New: fetch from IndexedDB
          moduliGetMedia(MODULI_STORES.IMAGES, ref.id, function(_, item) {
            if (item && item.data) {
              useImage(item.data);
            } else {
              customLogoData = null;
              removeLogoImage();
            }
          });
        } else {
          customLogoData = null;
          removeLogoImage();
        }
        applyLogoImageTimeout = null;
      });
    }, 50); // 50ms debounce for rapid preset cycling
  }
  
  function removeLogoImage() {
    const logo = document.getElementById('logo2');
    if (logo && logo.hasAttribute('data-moduli-replaced')) {
      // Restore original logo if we stored it
      const originalSrc = logo.getAttribute('data-moduli-original-src');
      if (originalSrc) {
        logo.src = originalSrc;
        logo.removeAttribute('data-moduli-replaced');
        logo.removeAttribute('data-moduli-original-src');
      }
    }
    customLogoData = null;
  }
  
  // Monitor logo and reapply if it gets reset
  setInterval(function() {
    if (customLogoData) {
      const logo = document.getElementById('logo2');
      if (logo && logo.hasAttribute('data-moduli-replaced')) {
        // Check if src was changed back to original
        const originalSrc = logo.getAttribute('data-moduli-original-src');
        if (logo.src !== customLogoData && logo.src !== originalSrc && !logo.src.includes('data:image')) {
          // Logo was reset, reapply
          logo.src = customLogoData;
        }
      }
    }
  }, 1000);
  
  function makeLogoClickable() {
    const logo = document.getElementById('logo2');
    if (logo && !logo.hasAttribute('data-moduli-clickable')) {
      // Store original src if not already stored
      if (!logo.hasAttribute('data-moduli-original-src')) {
        logo.setAttribute('data-moduli-original-src', logo.src || '');
      }
      logo.setAttribute('data-moduli-clickable', 'true');
      logo.style.cursor = 'pointer';
      logo.addEventListener('click', function(e) {
        e.preventDefault();
        window.location.href = '/internal/common/home.php';
      });
    }
    // Also apply logo image replacement
    applyLogoImage();
  }

  // Make header text clickable to return to dashboard
  function makeHeaderTextClickable() {
    const headerTexts = document.querySelectorAll('.js-header-text');
    headerTexts.forEach(function(headerText) {
      if (!headerText.hasAttribute('data-moduli-clickable')) {
        headerText.setAttribute('data-moduli-clickable', 'true');
        headerText.style.cursor = 'pointer';
        headerText.addEventListener('click', function(e) {
          e.preventDefault();
          window.location.href = '/internal/common/home.php';
        });
      }
    });
  }

  
  function loadBackgroundMusic() {
    if (!isContextValid()) return;
    try {
      chrome.storage.local.get(['backgroundMusic'], function(result) {
        try {
          if (!isContextValid()) return;
      const ref = result.backgroundMusic;
      
      function proceed(musicData, musicInfo) {
        if (!musicData || !musicInfo) {
          console.log('Mod-uli: No background music to load');
          return;
        }
        console.log('Mod-uli: Loading background music, fileName:', musicInfo.fileName, 'enabled:', musicInfo.enabled === true, 'enabled value:', musicInfo.enabled, 'data length:', musicData.length);
        
        // Remove existing audio if any
        if (backgroundAudio) {
          backgroundAudio.pause();
          if (backgroundAudio.parentNode) {
            backgroundAudio.parentNode.removeChild(backgroundAudio);
          }
          backgroundAudio = null;
        }
        
        // Create new audio element - create with src, then attach to DOM
        console.log('Mod-uli: Creating Audio element, data URL length:', musicData.length, 'starts with data:', musicData.startsWith('data:'));
        backgroundAudio = new Audio(musicData);
        backgroundAudio.loop = true;
        const savedVolume = musicInfo.volume !== undefined ? musicInfo.volume : 0.5;
        backgroundAudio.volume = Math.max(0, Math.min(1, savedVolume)); // Clamp between 0 and 1
        console.log('Mod-uli: Setting initial volume to:', backgroundAudio.volume);
        backgroundAudio.id = 'mod-uli-background-music';
        backgroundAudio.preload = 'auto';
        backgroundAudio.crossOrigin = 'anonymous'; // May help with some browsers
        
        // IMPORTANT: Attach to DOM IMMEDIATELY (required for some browsers/CSP)
        backgroundAudio.style.display = 'none';
        backgroundAudio.style.position = 'absolute';
        backgroundAudio.style.visibility = 'hidden';
        backgroundAudio.style.width = '0';
        backgroundAudio.style.height = '0';
        
        const attachToDOM = function() {
          if (document.body) {
            // Check if already attached
            if (!document.body.contains(backgroundAudio)) {
              document.body.appendChild(backgroundAudio);
              console.log('Mod-uli: Audio attached to DOM, readyState:', backgroundAudio.readyState);
            } else {
              console.log('Mod-uli: Audio already in DOM');
            }
            return true;
          }
          return false;
        };
        
        if (!attachToDOM()) {
          // Wait for body to be available
          const checkBody = setInterval(function() {
            if (attachToDOM()) {
              clearInterval(checkBody);
            }
          }, 100);
        }
        
        // Log initial state
        console.log('Mod-uli: Audio element created, readyState:', backgroundAudio.readyState, 'src set:', !!backgroundAudio.src, 'in DOM:', document.body ? document.body.contains(backgroundAudio) : 'no body');
        
        // Store reference for control
        window.moduliBackgroundAudio = backgroundAudio;
        
        // Auto-play if enabled - explicitly check for true
        const isEnabled = musicInfo.enabled === true;
        console.log('Mod-uli: Music enabled state:', musicInfo.enabled, 'isEnabled:', isEnabled);
        
        // Set up event listeners for when audio is ready
        const playWhenReady = function() {
          if (isEnabled && backgroundAudio) {
            console.log('Mod-uli: playWhenReady called, readyState:', backgroundAudio.readyState, 'paused:', backgroundAudio.paused, 'audioEnabled:', audioEnabled);
            
            // Try to play
            const playPromise = backgroundAudio.play();
            if (playPromise !== undefined) {
              playPromise.then(function() {
                console.log('Mod-uli: Music playing successfully! paused:', backgroundAudio.paused);
                audioEnabled = true; // Mark as enabled after successful play
              }).catch(function(error) {
                console.log('Mod-uli: Play failed:', error.name, error.message);
                // If it's a NotAllowedError, we need user interaction
                if (error.name === 'NotAllowedError') {
                  console.log('Mod-uli: Autoplay prevented - waiting for user interaction');
                  // The enableAudio function will handle this when user clicks
                } else {
                  // Other error, retry after delay
                  console.log('Mod-uli: Retrying play in 2 seconds...');
                  setTimeout(function() {
                    if (backgroundAudio && isEnabled) {
                      backgroundAudio.play().then(function() {
                        console.log('Mod-uli: Music playing after retry');
                        audioEnabled = true;
                      }).catch(function(err) {
                        console.log('Mod-uli: Retry failed:', err.name, err.message);
                      });
                    }
                  }, 2000);
                }
              });
            } else {
              console.log('Mod-uli: play() returned undefined');
            }
          } else {
            console.log('Mod-uli: Cannot play - isEnabled:', isEnabled, 'backgroundAudio exists:', !!backgroundAudio);
          }
        };
        
        // Try to play when audio is ready - use multiple events
        const canPlayHandler = function() {
          console.log('Mod-uli: Audio canplay event fired');
          playWhenReady();
        };
        
        const loadedDataHandler = function() {
          console.log('Mod-uli: Audio loadeddata event fired');
          playWhenReady();
        };
        
        const canPlayThroughHandler = function() {
          console.log('Mod-uli: Audio canplaythrough event fired');
          playWhenReady();
        };
        
        const loadedMetadataHandler = function() {
          console.log('Mod-uli: Audio loadedmetadata event fired, readyState:', backgroundAudio.readyState);
          if (isEnabled && backgroundAudio && backgroundAudio.readyState >= 2) {
            playWhenReady();
          }
        };
        
        // Set src explicitly (even though it was set in constructor, set it again to ensure)
        console.log('Mod-uli: Setting audio src, data length:', musicData.length);
        backgroundAudio.src = musicData;
        console.log('Mod-uli: Audio src set, readyState:', backgroundAudio.readyState);
        
        // Add event listeners
        backgroundAudio.addEventListener('canplay', canPlayHandler, { once: true });
        backgroundAudio.addEventListener('loadeddata', loadedDataHandler, { once: true });
        backgroundAudio.addEventListener('canplaythrough', canPlayThroughHandler, { once: true });
        backgroundAudio.addEventListener('loadedmetadata', loadedMetadataHandler, { once: true });
        backgroundAudio.addEventListener('error', function(e) {
          console.error('Mod-uli: Audio error:', e, backgroundAudio.error, 'error code:', backgroundAudio.error ? backgroundAudio.error.code : 'none');
        });
        
        // Wait a moment for DOM attachment, then load
        setTimeout(function() {
          // Load the audio - this should trigger loading
          console.log('Mod-uli: Calling audio.load(), readyState before:', backgroundAudio.readyState, 'in DOM:', document.body.contains(backgroundAudio));
          try {
            backgroundAudio.load();
            console.log('Mod-uli: After load(), readyState:', backgroundAudio.readyState);
          } catch (error) {
            console.error('Mod-uli: Error calling load():', error);
          }
          
          // Monitor readyState changes with interval
          const readyStateCheck = setInterval(function() {
            if (backgroundAudio) {
              const state = backgroundAudio.readyState;
              const stateNames = ['HAVE_NOTHING', 'HAVE_METADATA', 'HAVE_CURRENT_DATA', 'HAVE_FUTURE_DATA', 'HAVE_ENOUGH_DATA'];
              if (state > 0) { // Only log when state changes from 0
                console.log('Mod-uli: readyState check:', state, '(' + (stateNames[state] || 'UNKNOWN') + ')');
              }
              if (state >= 2 && isEnabled) {
                console.log('Mod-uli: Audio ready (readyState >= 2), attempting play');
                clearInterval(readyStateCheck);
                playWhenReady();
              }
            } else {
              clearInterval(readyStateCheck);
            }
          }, 500);
          
          // Clear interval after 15 seconds
          setTimeout(function() {
            clearInterval(readyStateCheck);
            if (backgroundAudio && backgroundAudio.readyState < 2) {
              console.log('Mod-uli: Audio never reached readyState >= 2, final state:', backgroundAudio.readyState);
            }
          }, 15000);
        }, 100); // Small delay to ensure DOM attachment
        
        // Try playing immediately if already ready
        if (isEnabled) {
          // Try immediately
          setTimeout(function() {
            if (backgroundAudio && backgroundAudio.readyState >= 2) {
              console.log('Mod-uli: Immediate play attempt, readyState:', backgroundAudio.readyState);
              playWhenReady();
            } else {
              console.log('Mod-uli: Not ready for immediate play, readyState:', backgroundAudio ? backgroundAudio.readyState : 'no audio');
            }
          }, 200);
          
          // Try after 500ms
          setTimeout(function() {
            if (backgroundAudio) {
              console.log('Mod-uli: Backup play attempt 1 (500ms), readyState:', backgroundAudio.readyState);
              if (backgroundAudio.readyState >= 2) {
                playWhenReady();
              } else {
                console.log('Mod-uli: Still not ready, will wait for events');
              }
            }
          }, 500);
          
          // Try after 1 second
          setTimeout(function() {
            if (backgroundAudio) {
              console.log('Mod-uli: Backup play attempt 2 (1s), readyState:', backgroundAudio.readyState);
              if (backgroundAudio.readyState >= 2) {
                playWhenReady();
              }
            }
          }, 1000);
          
          // Try after 2 seconds
          setTimeout(function() {
            if (backgroundAudio) {
              console.log('Mod-uli: Backup play attempt 3 (2s), readyState:', backgroundAudio.readyState);
              playWhenReady(); // Try anyway
            }
          }, 2000);
          
          // Final attempt after 3 seconds
          setTimeout(function() {
            if (backgroundAudio) {
              console.log('Mod-uli: Final backup play attempt (3s), readyState:', backgroundAudio.readyState);
              playWhenReady(); // Try anyway
            }
          }, 3000);
        }
      }
      
      if (!ref) {
        proceed(null, null);
        return;
      }
      if (ref.data) {
        proceed(ref.data, ref);
        return;
      }
      if (ref.id) {
        moduliGetMedia(MODULI_STORES.MUSIC, ref.id, function(_, item) {
          if (!item || !item.data) {
            proceed(null, null);
            return;
          }
          const musicInfo = {
            ...item,
            enabled: ref.enabled !== undefined ? ref.enabled : item.enabled,
            volume: ref.volume !== undefined ? ref.volume : (item.volume !== undefined ? item.volume : 0.5)
          };
          proceed(item.data, musicInfo);
        });
        return;
      }
      proceed(null, null);
        } catch (e) { /* context invalidated */ }
      });
    } catch (e) { /* context invalidated */ }
  }
  
  function playBackgroundMusic() {
    if (!backgroundAudio) {
      console.log('Mod-uli: No audio element, loading...');
      // Try to load music if not loaded
      loadBackgroundMusic();
      setTimeout(function() {
        if (backgroundAudio) {
          playBackgroundMusic();
        } else {
          console.log('Mod-uli: Still no audio after load attempt');
        }
      }, 500);
      return;
    }
    
    // Check if audio is ready
    console.log('Mod-uli: Attempting to play, readyState:', backgroundAudio.readyState, 'paused:', backgroundAudio.paused);
    
    if (backgroundAudio.readyState >= 2) {
      // Audio is loaded, can play
      const playPromise = backgroundAudio.play();
      if (playPromise !== undefined) {
        playPromise.then(function() {
          console.log('Mod-uli: Music playing successfully, paused:', backgroundAudio.paused);
        }).catch(function(error) {
          console.log('Mod-uli: Error playing music:', error.name, error.message);
          // Try again after a short delay
          if (error.name === 'NotAllowedError') {
            console.log('Mod-uli: Autoplay prevented. Will retry...');
            setTimeout(function() {
              if (backgroundAudio) {
                backgroundAudio.play().then(function() {
                  console.log('Mod-uli: Music playing after retry');
                }).catch(function(err) {
                  console.log('Mod-uli: Retry failed:', err.name, err.message);
                });
              }
            }, 1000);
          } else {
            // Other error, try loading again
            console.log('Mod-uli: Reloading audio and retrying...');
            backgroundAudio.load();
            setTimeout(function() {
              if (backgroundAudio) {
                backgroundAudio.play().catch(function(err) {
                  console.log('Mod-uli: Retry after reload failed:', err);
                });
              }
            }, 500);
          }
        });
      }
    } else {
      // Audio not ready, wait for it to load
      console.log('Mod-uli: Audio not ready, waiting... readyState:', backgroundAudio.readyState);
      const canPlayHandler = function() {
        console.log('Mod-uli: Audio ready, attempting play');
        backgroundAudio.play().then(function() {
          console.log('Mod-uli: Music playing after canplay');
        }).catch(function(error) {
          console.log('Mod-uli: Error playing music after canplay:', error.name, error.message);
        });
      };
      backgroundAudio.addEventListener('canplay', canPlayHandler, { once: true });
      backgroundAudio.addEventListener('loadeddata', canPlayHandler, { once: true });
      backgroundAudio.addEventListener('canplaythrough', canPlayHandler, { once: true });
      backgroundAudio.load();
    }
  }
  
  function pauseBackgroundMusic() {
    console.log('Mod-uli: Pausing music');
    if (backgroundAudio) {
      backgroundAudio.pause();
      console.log('Mod-uli: Music paused, paused state:', backgroundAudio.paused);
    } else {
      console.log('Mod-uli: No audio element to pause');
    }
  }
  
  function stopBackgroundMusic() {
    console.log('Mod-uli: Stopping music');
    if (backgroundAudio) {
      backgroundAudio.pause();
      backgroundAudio.currentTime = 0;
      console.log('Mod-uli: Music stopped');
    } else {
      console.log('Mod-uli: No audio element to stop');
    }
  }
  
  function removeBackgroundMusic() {
    if (backgroundAudio) {
      console.log('Mod-uli: Removing background music');
      backgroundAudio.pause();
      if (backgroundAudio.parentNode) {
        backgroundAudio.parentNode.removeChild(backgroundAudio);
      }
      backgroundAudio = null;
      window.moduliBackgroundAudio = null;
    }
  }
  
  // Check if current page is a directory page or links page
  function isDirectoryPage() {
    return window.location.href.includes('directory') || 
           window.location.pathname.includes('directory') ||
           window.location.href.includes('linklists') ||
           window.location.pathname.includes('linklists');
  }
  
  // Apply directory image on directory pages
  function applyDirectoryImage() {
    // Check if we're on a directory page
    if (!isDirectoryPage()) {
      // Not a directory page, remove image if it exists
      removeDirectoryImage();
      return;
    }
    
    chrome.storage.local.get(['directoryImage'], function(result) {
      const ref = result.directoryImage;
      if (!ref) {
        removeDirectoryImage();
        return;
      }
      
      function useImage(imageData, scale, xPos, yPos) {
        if (!imageData) {
          removeDirectoryImage();
          return;
        }
        
        // Check if image already exists
        let img = document.getElementById('mod-uli-directory-image');
        const scaleMultiplier = scale / 100;
        
        if (!img) {
          // Create image element if it doesn't exist
          img = document.createElement('img');
          img.id = 'mod-uli-directory-image';
          
          // Insert into page first
          if (document.body) {
            document.body.appendChild(img);
          } else {
            // Wait for body
            const waitForBody = setInterval(function() {
              if (document.body) {
                document.body.appendChild(img);
                clearInterval(waitForBody);
              }
            }, 100);
          }
        }
        
        img.src = imageData;
        
        // Apply styles with scale and position
        // X position: positive = from right, negative = from left
        // Y position: positive = from top, negative = from bottom, 0 = centered
        const rightValue = xPos >= 0 ? xPos + 'px' : 'auto';
        const leftValue = xPos < 0 ? Math.abs(xPos) + 'px' : 'auto';
        const topValue = yPos !== 0 ? (yPos > 0 ? yPos + 'px' : 'auto') : '50%';
        const bottomValue = yPos < 0 ? Math.abs(yPos) + 'px' : 'auto';
        const translateY = yPos === 0 ? 'translateY(-50%)' : 'translateY(0)';
        
        img.style.cssText = `
          position: fixed;
          right: ${rightValue};
          left: ${leftValue};
          top: ${topValue};
          bottom: ${bottomValue};
          transform: ${translateY} scale(${scaleMultiplier});
          transform-origin: center center;
          width: 300px;
          height: auto;
          max-width: 300px;
          max-height: 80vh;
          z-index: 1000;
          border: 0 !important;
          border-width: 0 !important;
          border-style: none !important;
          border-color: transparent !important;
          outline: 0 !important;
          outline-width: 0 !important;
          outline-style: none !important;
          outline-color: transparent !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          filter: none !important;
          object-fit: contain;
          padding: 0 !important;
          margin: 0 !important;
          display: block !important;
          image-rendering: pixelated;
        `;
        
        // Add CSS rule to document head to ensure no border/shadow (very aggressive)
        let styleElement = document.getElementById('mod-uli-directory-image-style');
        if (!styleElement) {
          styleElement = document.createElement('style');
          styleElement.id = 'mod-uli-directory-image-style';
          document.head.appendChild(styleElement);
        }
        styleElement.textContent = `
          #mod-uli-directory-image,
          #mod-uli-directory-image img,
          img#mod-uli-directory-image,
          img[id="mod-uli-directory-image"] {
            border: 0 !important;
            border-width: 0 !important;
            border-style: none !important;
            border-color: transparent !important;
            border-top: 0 !important;
            border-right: 0 !important;
            border-bottom: 0 !important;
            border-left: 0 !important;
            outline: 0 !important;
            outline-width: 0 !important;
            outline-style: none !important;
            outline-color: transparent !important;
            box-shadow: none !important;
            filter: none !important;
            text-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            border-radius: 0 !important;
            -webkit-box-shadow: none !important;
            -moz-box-shadow: none !important;
            -webkit-filter: none !important;
            -moz-filter: none !important;
          }
        `;
        
        // Make sure it's visible
        img.style.display = 'block';
      }
      
      const scale = ref.scale !== undefined ? ref.scale : 100;
      const xPos = ref.x !== undefined ? ref.x : 20;
      const yPos = ref.y !== undefined ? ref.y : 0;
      
      if (ref.data) {
        // Legacy: direct data
        useImage(ref.data, scale, xPos, yPos);
      } else if (ref.id) {
        // New: fetch from IndexedDB
        moduliGetMedia(MODULI_STORES.IMAGES, ref.id, function(_, item) {
          if (item && item.data) {
            useImage(item.data, scale, xPos, yPos);
          } else {
            removeDirectoryImage();
          }
        });
      } else {
        removeDirectoryImage();
      }
    });
  }
  
  function removeDirectoryImage() {
    const existingImg = document.getElementById('mod-uli-directory-image');
    if (existingImg) {
      existingImg.style.display = 'none';
      // Optionally remove from DOM completely
      if (existingImg.parentNode) {
        existingImg.parentNode.removeChild(existingImg);
      }
    }
  }

  // Custom cursor overlay
  let cursorOverlay = null;
  let cursorNormalImg = null;
  let cursorClickingImg = null;
  let cursorNormalData = null;
  let cursorClickingData = null;
  let cursorSizePx = 32;
  let cursorMouseDown = false;
  let cursorMoveHandler = null;
  let cursorDownHandler = null;
  let cursorUpHandler = null;
  let cursorLeaveHandler = null;

  function ensureCursorOverlay() {
    if (cursorOverlay) {
      if (!document.body.contains(cursorOverlay) && document.body) {
        document.body.appendChild(cursorOverlay);
      }
      return;
    }
    cursorOverlay = document.createElement('div');
    cursorOverlay.id = 'mod-uli-cursor-overlay';
    cursorNormalImg = document.createElement('img');
    cursorNormalImg.alt = '';
    cursorNormalImg.setAttribute('aria-hidden', 'true');
    cursorClickingImg = document.createElement('img');
    cursorClickingImg.alt = '';
    cursorClickingImg.setAttribute('aria-hidden', 'true');
    cursorOverlay.appendChild(cursorNormalImg);
    cursorOverlay.appendChild(cursorClickingImg);
    cursorOverlay.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:2147483645;overflow:hidden;';
    cursorNormalImg.style.cssText = 'position:fixed;left:0;top:0;width:' + cursorSizePx + 'px;height:auto;max-width:' + cursorSizePx + 'px;max-height:' + cursorSizePx + 'px;object-fit:contain;pointer-events:none;display:block;';
    cursorClickingImg.style.cssText = 'position:fixed;left:0;top:0;width:' + cursorSizePx + 'px;height:auto;max-width:' + cursorSizePx + 'px;max-height:' + cursorSizePx + 'px;object-fit:contain;pointer-events:none;display:none;';
    if (document.body) {
      document.body.appendChild(cursorOverlay);
    } else {
      const iv = setInterval(function() {
        if (document.body) {
          document.body.appendChild(cursorOverlay);
          clearInterval(iv);
        }
      }, 50);
    }
  }

  function updateCursorPosition(e) {
    if (!cursorOverlay || !cursorNormalImg) return;
    const x = e.clientX - cursorSizePx / 2;
    const y = e.clientY - cursorSizePx / 2;
    cursorNormalImg.style.left = x + 'px';
    cursorNormalImg.style.top = y + 'px';
    cursorClickingImg.style.left = x + 'px';
    cursorClickingImg.style.top = y + 'px';
  }

  function setCursorSize(size) {
    cursorSizePx = Math.max(16, Math.min(96, size || 32));
    if (cursorNormalImg) {
      cursorNormalImg.style.width = cursorSizePx + 'px';
      cursorNormalImg.style.maxWidth = cursorSizePx + 'px';
      cursorNormalImg.style.maxHeight = cursorSizePx + 'px';
    }
    if (cursorClickingImg) {
      cursorClickingImg.style.width = cursorSizePx + 'px';
      cursorClickingImg.style.maxWidth = cursorSizePx + 'px';
      cursorClickingImg.style.maxHeight = cursorSizePx + 'px';
    }
  }

  function showCursorClicking(show) {
    cursorMouseDown = !!show;
    if (!cursorNormalImg || !cursorClickingImg) return;
    if (cursorClickingData && show) {
      cursorNormalImg.style.display = 'none';
      cursorClickingImg.style.display = 'block';
    } else {
      cursorNormalImg.style.display = 'block';
      cursorClickingImg.style.display = 'none';
    }
  }

  function applyCursor() {
    if (!isContextValid()) return;
    try {
      chrome.storage.local.get(['cursor'], function(r) {
        try {
          if (!isContextValid()) return;
          const c = r && r.cursor;
          if (!c || !c.normalId) {
            removeCursor();
            return;
          }
          const size = c.size || 32;
          setCursorSize(size);
          moduliGetMedia(MODULI_STORES.IMAGES, c.normalId, function(_, item) {
            try {
              if (!isContextValid()) return;
              if (!item || !item.data) {
                removeCursor();
                return;
              }
              cursorNormalData = item.data;
              cursorClickingData = null;
              if (c.clickingId) {
                moduliGetMedia(MODULI_STORES.IMAGES, c.clickingId, function(_, clickItem) {
                  try {
                    if (clickItem && clickItem.data) cursorClickingData = clickItem.data;
                    useCursorImages();
                  } catch (e) { /* context invalidated */ }
                });
              } else {
                useCursorImages();
              }
            } catch (e) { /* context invalidated */ }
          });
        } catch (e) { /* context invalidated */ }
      });
    } catch (e) { /* context invalidated */ }
  }

  function useCursorImages() {
    ensureCursorOverlay();
    cursorNormalImg.src = cursorNormalData;
    cursorClickingImg.src = cursorClickingData || cursorNormalData;
    showCursorClicking(false);
    if (!document.body) return;
    let style = document.getElementById('mod-uli-cursor-none-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'mod-uli-cursor-none-style';
      style.textContent = 'body, body * { cursor: none !important; }';
      document.head.appendChild(style);
    }
    if (!cursorMoveHandler) {
      cursorMoveHandler = function(e) { updateCursorPosition(e); };
      cursorDownHandler = function() { showCursorClicking(true); };
      cursorUpHandler = function() { showCursorClicking(false); };
      cursorLeaveHandler = function() { showCursorClicking(false); };
    }
    document.addEventListener('mousemove', cursorMoveHandler, { passive: true });
    document.addEventListener('mousedown', cursorDownHandler, true);
    document.addEventListener('mouseup', cursorUpHandler, true);
    document.addEventListener('mouseleave', cursorLeaveHandler, true);
    window.addEventListener('blur', cursorLeaveHandler);
  }

  function removeCursor() {
    cursorNormalData = null;
    cursorClickingData = null;
    const style = document.getElementById('mod-uli-cursor-none-style');
    if (style && style.parentNode) style.parentNode.removeChild(style);
    if (cursorMoveHandler) {
      document.removeEventListener('mousemove', cursorMoveHandler);
      document.removeEventListener('mousedown', cursorDownHandler);
      document.removeEventListener('mouseup', cursorUpHandler);
      document.removeEventListener('mouseleave', cursorLeaveHandler);
      window.removeEventListener('blur', cursorLeaveHandler);
      cursorMoveHandler = null;
      cursorDownHandler = null;
      cursorUpHandler = null;
      cursorLeaveHandler = null;
    }
    if (cursorOverlay && cursorOverlay.parentNode) {
      cursorOverlay.parentNode.removeChild(cursorOverlay);
    }
    cursorOverlay = null;
    cursorNormalImg = null;
    cursorClickingImg = null;
  }

  // Listen for messages from popup
  try {
    chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
      try {
        if (!isContextValid()) { try { sendResponse({ success: false }); } catch (_) {} return false; }
        if (request.action === 'loadMusic') {
          if (request.musicData) {
            try {
              // Popup already set ref in storage; optionally update enabled/volume from message
              chrome.storage.local.get(['backgroundMusic'], function(r) {
                try {
                  if (!isContextValid()) { try { sendResponse({ success: true }); } catch (_) {} return; }
          const ref = r.backgroundMusic || {};
          if (request.musicEnabled !== undefined) ref.enabled = request.musicEnabled;
          if (request.musicVolume !== undefined) ref.volume = request.musicVolume;
                  chrome.storage.local.set({ backgroundMusic: ref }, function() {
                    try {
                      if (isContextValid()) loadBackgroundMusic();
                      try { sendResponse({success: true}); } catch (_) {}
                    } catch (e) { try { sendResponse({success: true}); } catch (_) {} }
                  });
                } catch (e) { try { sendResponse({success: true}); } catch (_) {} }
              });
            } catch (e) { try { sendResponse({success: true}); } catch (_) {} return true; }
            return true; // Keep channel open for async
          } else {
            sendResponse({success: true});
          }
    } else if (request.action === 'playMusic') {
      console.log('Mod-uli: Play music message received');
      // Check if music is enabled in storage - explicitly check for true
      chrome.storage.local.get(['backgroundMusic'], function(result) {
        if (result.backgroundMusic && result.backgroundMusic.enabled === true) {
          console.log('Mod-uli: Music is enabled, playing...');
          playBackgroundMusic();
        } else {
          console.log('Mod-uli: Music not enabled or not found. enabled:', result.backgroundMusic ? result.backgroundMusic.enabled : 'no music');
          // Even if not enabled in storage, try to play (user clicked toggle)
          if (result.backgroundMusic) {
            playBackgroundMusic();
          }
        }
      });
      sendResponse({success: true});
    } else if (request.action === 'pauseMusic') {
      console.log('Mod-uli: Pause music message received');
      pauseBackgroundMusic();
      sendResponse({success: true});
    } else if (request.action === 'stopMusic') {
      console.log('Mod-uli: Stop music message received');
      stopBackgroundMusic();
      sendResponse({success: true});
    } else if (request.action === 'setVolume') {
      console.log('Mod-uli: Set volume message received:', request.volume);
      if (backgroundAudio && request.volume !== undefined) {
        const volume = Math.max(0, Math.min(1, parseFloat(request.volume))); // Clamp between 0 and 1
        backgroundAudio.volume = volume;
        console.log('Mod-uli: Volume set to:', volume, 'actual:', backgroundAudio.volume);
        
        // Also update in storage
        chrome.storage.local.get(['backgroundMusic'], function(result) {
          if (result.backgroundMusic) {
            result.backgroundMusic.volume = volume;
            chrome.storage.local.set({ backgroundMusic: result.backgroundMusic });
          }
        });
      } else {
        console.log('Mod-uli: No audio element or invalid volume');
      }
      sendResponse({success: true});
    } else if (request.action === 'removeMusic') {
      removeBackgroundMusic();
      sendResponse({success: true});
    } else if (request.action === 'loadBackgroundImage') {
      // Popup already set ref in storage; just re-apply
      applyStyles();
      sendResponse({success: true});
    } else if (request.action === 'removeBackgroundImage') {
      // Remove background image from storage, then reload styles
      chrome.storage.local.remove('backgroundImage', function() {
        applyStyles();
        sendResponse({success: true});
      });
      return true; // Keep channel open for async
    } else if (request.action === 'removeClickSound') {
      clickSoundEnabled = false;
      if (clickSoundAudio) {
        clickSoundAudio.pause();
        clickSoundAudio.src = '';
      }
      sendResponse({success: true});
    } else if (request.action === 'loadClickSound') {
      // Load click sound with provided data
      if (request.clickSoundData) {
        clickSoundEnabled = request.clickSoundEnabled !== false;
        clickSoundCooldown = request.clickSoundCooldown !== undefined ? request.clickSoundCooldown : 0;
        if (!clickSoundAudio) {
          clickSoundAudio = new Audio(request.clickSoundData);
          clickSoundAudio.preload = 'auto';
          clickSoundAudio.style.display = 'none';
          clickSoundAudio.style.position = 'absolute';
          clickSoundAudio.style.visibility = 'hidden';
          if (document.body) document.body.appendChild(clickSoundAudio);
          else {
            const iv = setInterval(function() {
              if (document.body) { document.body.appendChild(clickSoundAudio); clearInterval(iv); }
            }, 100);
          }
        }
        clickSoundAudio.src = request.clickSoundData;
        clickSoundAudio.volume = request.clickSoundVolume !== undefined ? request.clickSoundVolume : 0.5;
        clickSoundAudio.load();
        // Also reload from storage to ensure consistency
        setTimeout(function() { loadClickSound(); }, 100);
      } else {
        clickSoundEnabled = false;
        if (clickSoundAudio) {
          clickSoundAudio.pause();
          clickSoundAudio.src = '';
        }
      }
      sendResponse({success: true});
    } else if (request.action === 'loadLogoImage') {
      // Load logo image replacement
      if (request.imageInfo && request.imageInfo.data) {
        chrome.storage.local.get(['logoImage'], function(result) {
          if (result.logoImage) {
            const tempRef = { ...result.logoImage, data: request.imageInfo.data };
            chrome.storage.local.set({ logoImage: tempRef }, function() {
              applyLogoImage();
              sendResponse({success: true});
            });
          } else {
            chrome.storage.local.set({ logoImage: { data: request.imageInfo.data } }, function() {
              applyLogoImage();
              sendResponse({success: true});
            });
          }
        });
        return true; // Keep channel open for async
      } else {
        applyLogoImage();
        sendResponse({success: true});
      }
    } else if (request.action === 'removeLogoImage') {
      chrome.storage.local.remove('logoImage', function() {
        removeLogoImage();
      });
      sendResponse({success: true});
    } else if (request.action === 'loadDirectoryImage') {
      // Popup already set ref in storage; apply directory image
      // If imageInfo is provided, use it directly for immediate display
      if (request.imageInfo && request.imageInfo.data) {
        chrome.storage.local.get(['directoryImage'], function(result) {
          if (result.directoryImage) {
            // Use the provided image data for immediate display
            const scale = result.directoryImage.scale !== undefined ? result.directoryImage.scale : (request.imageInfo.scale !== undefined ? request.imageInfo.scale : 100);
            const xPos = result.directoryImage.x !== undefined ? result.directoryImage.x : (request.imageInfo.x !== undefined ? request.imageInfo.x : 20);
            const yPos = result.directoryImage.y !== undefined ? result.directoryImage.y : (request.imageInfo.y !== undefined ? request.imageInfo.y : 0);
            
            // Temporarily add data to ref for immediate display
            const tempRef = { ...result.directoryImage, data: request.imageInfo.data, scale: scale, x: xPos, y: yPos };
            chrome.storage.local.set({ directoryImage: tempRef }, function() {
              applyDirectoryImage();
              sendResponse({success: true});
            });
          } else {
            // No ref in storage, but we have imageInfo - create one
            const scale = request.imageInfo.scale !== undefined ? request.imageInfo.scale : 100;
            const xPos = request.imageInfo.x !== undefined ? request.imageInfo.x : 20;
            const yPos = request.imageInfo.y !== undefined ? request.imageInfo.y : 0;
            chrome.storage.local.set({ directoryImage: { data: request.imageInfo.data, scale: scale, x: xPos, y: yPos } }, function() {
              applyDirectoryImage();
              sendResponse({success: true});
            });
          }
        });
        return true; // Keep channel open for async
      } else {
        // No imageInfo, just reload from storage
        applyDirectoryImage();
        sendResponse({success: true});
      }
    } else if (request.action === 'removeDirectoryImage') {
      // Remove directory image from storage, then reload
      chrome.storage.local.remove('directoryImage', function() {
        removeDirectoryImage();
        sendResponse({success: true});
      });
      return true; // Keep channel open for async
    } else if (request.action === 'updateDirectoryImageScale' || request.action === 'updateDirectoryImagePosition') {
      // Update scale and/or position of directory image
      chrome.storage.local.get(['directoryImage'], function(result) {
        if (result.directoryImage) {
          if (request.scale !== undefined) {
            result.directoryImage.scale = request.scale;
          }
          if (request.x !== undefined) {
            result.directoryImage.x = request.x;
          }
          if (request.y !== undefined) {
            result.directoryImage.y = request.y;
          }
          chrome.storage.local.set({ directoryImage: result.directoryImage }, function() {
            applyDirectoryImage();
            sendResponse({success: true});
          });
        } else {
          sendResponse({success: true});
        }
      });
      return true; // Keep channel open for async
    } else if (request.action === 'loadCursor') {
      if (request.normalData) {
        cursorNormalData = request.normalData;
        cursorClickingData = request.clickingData || null;
        setCursorSize(request.size || 32);
        useCursorImages();
      } else {
        applyCursor();
      }
      sendResponse({success: true});
    } else if (request.action === 'removeCursor') {
      removeCursor();
      sendResponse({success: true});
    } else if (request.action === 'updateCursorSize') {
      setCursorSize(request.size);
      if (cursorOverlay && cursorNormalImg) {
        cursorNormalImg.style.width = cursorSizePx + 'px';
        cursorNormalImg.style.maxWidth = cursorSizePx + 'px';
        cursorNormalImg.style.maxHeight = cursorSizePx + 'px';
        if (cursorClickingImg) {
          cursorClickingImg.style.width = cursorSizePx + 'px';
          cursorClickingImg.style.maxWidth = cursorSizePx + 'px';
          cursorClickingImg.style.maxHeight = cursorSizePx + 'px';
        }
      }
      sendResponse({success: true});
    }
      } catch (e) {
        try { sendResponse({ success: false }); } catch (_) {}
        return false;
      }
    // For synchronous handlers, return false
    return false;
  });
  } catch (e) { /* Extension context invalidated during listener registration */ }

  // Apply logo clickability when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      makeLogoClickable();
      makeHeaderTextClickable();
      loadBackgroundMusic();
      applyDirectoryImage();
      applyLogoImage();
      applyCursor();
    });
  
  // Listen for navigation events (Populi uses AJAX navigation)
  let lastUrl = window.location.href;
  const checkUrlChange = function() {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      setTimeout(function() { applyDirectoryImage(); }, 200);
    }
  };

  setInterval(checkUrlChange, 800);
  window.addEventListener('popstate', function() {
    setTimeout(function() { applyDirectoryImage(); }, 200);
  });

  document.addEventListener('click', function(e) {
    const link = e.target.closest('a');
    const button = e.target.closest('button');
    const clickable = link || button;
    
    if (!clickable) return;
    
    // Get the actual clicked element (might be a child of the link)
    const actualTarget = e.target;
    
    // Check if we're on a library page
    const isOnLibraryPage = window.location.href.includes('/library/') || window.location.href.includes('/router/library/');
    
    // Check for same-page navigation on library pages (Catalog, Calendar, Links, My Profile tabs, and control tabs)
    if (isOnLibraryPage) {
      const currentUrl = window.location.href.split('#')[0].split('?')[0];
      const linkUrlRaw = (link && (link.getAttribute('href') || link.href)) || '';
      const linkUrl = linkUrlRaw.split('#')[0].split('?')[0];
      
      // EXPLICIT: Check if clicked element or link is in bookstore_tabs (library header navigation)
      const isInBookstoreTabs = (
        (link && link.closest('#bookstore_tabs')) ||
        (actualTarget && actualTarget.closest('#bookstore_tabs')) ||
        (link && link.parentElement && link.parentElement.id === 'bookstore_tabs')
      );
      
      // EXPLICIT: Check if it's a js-header-tab (library navigation tabs)
      const isLibraryHeaderTab = (
        (link && link.classList.contains('js-header-tab')) ||
        (actualTarget && actualTarget.closest('.js-header-tab'))
      );
      
      // Check if it's a library control tab (Search Resources, Browse Resources, Subjects)
      const isLibraryControlTab = (
        (link && (
          link.classList.contains('currentControlTab') ||
          link.closest('.currentControlTab') ||
          link.closest('#controltabs')
        )) ||
        (actualTarget && (
          actualTarget.closest('.currentControlTab') ||
          actualTarget.closest('#controltabs')
        ))
      );
      
      // Check URL patterns for library navigation
      const isLibraryUrl = linkUrlRaw && (
        linkUrlRaw.includes('/library/catalog/') ||
        linkUrlRaw.includes('/router/library/calendar/') ||
        linkUrlRaw.includes('/router/library/linklists/') ||
        linkUrlRaw.includes('/router/library/patrons/') ||
        linkUrlRaw.includes('/library/')
      );
      
      // If ANY of these conditions are true, skip overlay
      if (isInBookstoreTabs || 
          isLibraryHeaderTab || 
          isLibraryControlTab || 
          isLibraryUrl ||
          (link && (linkUrl === currentUrl || linkUrl === '' || link.getAttribute('href') === '#' || link.getAttribute('href')?.startsWith('#'))) ||
          (actualTarget && (actualTarget.closest('nav') || actualTarget.closest('.nav')))) {
        setTimeout(function() { applyDirectoryImage(); }, 300);
        return;
      }
    }
    
    // FIRST: Check for Calendar navigation links (Calendar, Invitations, Trash, Settings)
    // This must be checked BEFORE the main condition to catch ALL calendar nav links
    // Check if we're on a calendar page first
    const isOnCalendarPage = window.location.href.includes('/calendar/') || window.location.href.includes('/router/calendar/');
    
    const linkHref = (link && (link.getAttribute('href') || link.href)) || '';
    const linkText = (clickable && (clickable.textContent || '').trim().toLowerCase()) || '';
    const actualText = (actualTarget && (actualTarget.textContent || '').trim().toLowerCase()) || '';
    
    // Comprehensive check for calendar navigation - check multiple ways
    const isCalendarNav = (
      // Check if clicked element or any parent is in calendar sidebar
      actualTarget.closest('#calendar_side_links') ||
      actualTarget.closest('ul#calendar_side_links') ||
      clickable.closest('#calendar_side_links') ||
      clickable.closest('ul#calendar_side_links') ||
      // Check parent element IDs
      (actualTarget.parentElement && (
        actualTarget.parentElement.id === 'calendarLink' ||
        actualTarget.parentElement.id === 'invitationsLink' ||
        actualTarget.parentElement.id === 'trashLink' ||
        actualTarget.parentElement.id === 'settingsLink'
      )) ||
      (clickable.parentElement && (
        clickable.parentElement.id === 'calendarLink' ||
        clickable.parentElement.id === 'invitationsLink' ||
        clickable.parentElement.id === 'trashLink' ||
        clickable.parentElement.id === 'settingsLink'
      )) ||
      // Check for calendar link classes
      (link && link.classList.contains('js-calendar_link')) ||
      (actualTarget.classList && actualTarget.classList.contains('js-calendar_link')) ||
      // Check href patterns (more permissive)
      (linkHref && (
        linkHref.includes('/calendar/index.php') ||
        (linkHref.includes('/router/calendar/') && !linkHref.includes('/router/calendar/event')) ||
        (linkHref.includes('/calendar/') && !linkHref.includes('/calendar/event')) ||
        linkHref.includes('view=WEEK') ||
        linkHref.includes('view=TRASH') ||
        linkHref.includes('view=SETTINGS') ||
        linkHref.includes('view=MONTH') ||
        linkHref.includes('view=DAY') ||
        linkHref.includes('calendar/invitations') ||
        linkHref.includes('/router/calendar/invitations')
      )) ||
      // Check text content (both from clickable and actual target)
      (linkText === 'calendar' || linkText === 'invitations' || linkText === 'trash' || linkText === 'settings') ||
      (actualText === 'calendar' || actualText === 'invitations' || actualText === 'trash' || actualText === 'settings') ||
      // If on calendar page and clicking links in sidebar area, likely calendar nav
      (isOnCalendarPage && (
        actualTarget.closest('.side') ||
        clickable.closest('.side') ||
        (link && link.closest('.side')) ||
        actualTarget.closest('[class*="side"]') ||
        clickable.closest('[class*="side"]')
      )) ||
      // Additional check: if link text matches calendar nav terms and we're on calendar page
      (isOnCalendarPage && link && (
        linkText.includes('calendar') ||
        linkText.includes('invitations') ||
        linkText.includes('trash') ||
        linkText.includes('settings')
      ) && !linkHref.includes('/calendar/event')) ||
      // Check for data-target attribute (common in AJAX navigation)
      (link && link.hasAttribute('data-target') && isOnCalendarPage) ||
      // Check if it's a remote_nav link on calendar page in sidebar
      (link && link.classList.contains('remote_nav') && isOnCalendarPage && (
        clickable.closest('.side') ||
        clickable.closest('[class*="side"]') ||
        actualTarget.closest('.side')
      ))
    );
    
    // If it's calendar navigation, skip overlay and return early
    // Also add fallback: if on calendar page and clicking in left sidebar, exempt it
    const isCalendarSidebarClick = isOnCalendarPage && (
      actualTarget.closest('.side') ||
      clickable.closest('.side') ||
      (link && link.closest('.side')) ||
      actualTarget.closest('[id*="calendar"]') ||
      clickable.closest('[id*="calendar"]') ||
      actualTarget.closest('ul') && actualTarget.closest('ul').id === 'calendar_side_links'
    );
    
    // ULTRA-PERMISSIVE: If on calendar page and link has calendar view parameters, exempt it
    const isCalendarViewLink = isOnCalendarPage && link && (
      (linkHref && (
        linkHref.includes('view=') ||
        linkHref.includes('/calendar/') ||
        linkHref.includes('/router/calendar/')
      ) && !linkHref.includes('/calendar/event')) ||
      // Even if no href, if text matches calendar nav terms, exempt it
      (linkText === 'calendar' || linkText === 'invitations' || linkText === 'trash' || linkText === 'settings') ||
      (actualText === 'calendar' || actualText === 'invitations' || actualText === 'trash' || actualText === 'settings')
    );
    
    // FINAL FALLBACK: If on calendar page and clicking ANY link that's in a list item, exempt it
    // Calendar navigation is typically in <ul><li><a> structure
    const isAnyCalendarSidebarLink = isOnCalendarPage && link && (
      actualTarget.closest('li') ||
      clickable.closest('li') ||
      (link.parentElement && link.parentElement.tagName === 'LI') ||
      // Also check if it's inside any <ul> that's likely the sidebar
      (actualTarget.closest('ul') && actualTarget.closest('ul').querySelector('a[href*="calendar"]')) ||
      (clickable.closest('ul') && clickable.closest('ul').querySelector('a[href*="calendar"]'))
    );
    
    if (isCalendarNav || isCalendarSidebarClick || isCalendarViewLink || isAnyCalendarSidebarLink) {
      setTimeout(function() { applyDirectoryImage(); }, 300);
      return;
    }
    
    // Check if it's a link or button that might trigger navigation
    if (clickable && ((link && (link.classList.contains('remote_nav') || link.href)) || button)) {
      // Skip overlay for same-page navigation (hash links, same URL, etc.)
      const currentUrl = window.location.href.split('#')[0];
      const linkUrl = (link && link.href) ? link.href.split('#')[0] : '';
      const isSamePage = link && (linkUrl === currentUrl || linkUrl === '' || link.getAttribute('href') === '#' || link.getAttribute('href')?.startsWith('#'));
      
      // Skip overlay for directory sub-navigation (Staff, Faculty, Students, Alumni)
      const isDirectorySubNav = link && link.href && (
        link.href.includes('/router/contacts/people/directory/staff') ||
        link.href.includes('/router/contacts/people/directory/faculty') ||
        link.href.includes('/router/contacts/people/directory/students') ||
        link.href.includes('/router/contacts/people/directory/alumni') ||
        link.href.includes('/people/directory/staff') ||
        link.href.includes('/people/directory/faculty') ||
        link.href.includes('/people/directory/students') ||
        link.href.includes('/people/directory/alumni')
      );
      
      // Skip overlay for profile sub-sections (Bulletin Board, Info, Schedule, Student, Campus Life, Financial)
      // Check for control tabs or links that navigate to these sections
      const isProfileSubSection = link && (
        // Check if it's a control tab (used for profile sub-navigation)
        link.classList.contains('currentControlTab') ||
        link.closest('.currentControlTab') ||
        link.closest('#controltabs') ||
        // Check URL patterns for profile sub-sections
        (link.href && (
          (link.href.includes('/router/contacts/people/') || link.href.includes('/contacts/people/')) && (
            link.href.includes('/bulletinboard') ||
            link.href.includes('/info') ||
            link.href.includes('/schedule') ||
            link.href.includes('/student') ||
            link.href.includes('/campuslife') ||
            link.href.includes('/campus_life') ||
            link.href.includes('/campus-life') ||
            link.href.includes('/financial')
          ) ||
          // Also match if URL ends with these sections or contains them with /people/
          link.href.endsWith('/schedule') ||
          link.href.endsWith('/campuslife') ||
          link.href.endsWith('/campus_life') ||
          link.href.endsWith('/campus-life') ||
          (link.href.includes('/schedule') && link.href.includes('/people/')) ||
          (link.href.includes('/campuslife') && link.href.includes('/people/')) ||
          (link.href.includes('/campus_life') && link.href.includes('/people/'))
        ))
      );
      
      // Skip overlay for My Courses dashboard and sub-navigation
      const isMyCoursesNav = link && link.href && (
        link.href.includes('/router/user/my_course_offerings/') ||
        link.href.includes('/my_course_offerings/') ||
        link.href.includes('/student/dashboard') ||
        link.href.includes('/all_courses')
      );
      
      // Skip overlay for Links page and similar fast navigation pages
      const isLinksPage = link && link.href && (
        link.href.includes('/router/linklists/') ||
        link.href.includes('/linklists/')
      );
      
      // Skip overlay for Files navigation (Inbox, Files, Shared, Search, Trash)
      const isFilesNav = link && link.href && (
        link.href.includes('/router/folders/') ||
        link.href.includes('/folders/') ||
        (link.classList.contains('folder') && link.classList.contains('remote_nav'))
      );
      
      // Skip overlay for fast header navigation tabs
      const isHeaderTab = link && (
        link.classList.contains('js-header-tab') || 
        link.closest('.js-header-tab') ||
        (link.href && (
          link.href.includes('/internal/common/home.php') ||
          link.href.includes('/router/person/') ||
          link.href.includes('/router/courseofferings/') ||
          link.href.includes('/router/directory/') ||
          link.href.includes('/router/dashboard/') ||
          link.href.includes('/router/todos/') ||
          link.href.includes('/router/groups/') ||
          link.href.includes('/router/linklists/') ||
          link.href.includes('/router/forms/') ||
          link.href.includes('/router/bulletinboard/') ||
          link.href.includes('/router/info/') ||
          link.href.includes('/router/schedule/') ||
          link.href.includes('/router/student/') ||
          link.href.includes('/router/campuslife/') ||
          link.href.includes('/router/financial/') ||
          link.href.includes('/router/staff/') ||
          link.href.includes('/router/faculty/') ||
          link.href.includes('/router/students/') ||
          link.href.includes('/router/alumni/')
        ))
      );
      
      // Skip overlay for dialog links, in-page actions, dropdowns, and export/print actions
      const clickableOnClick = clickable ? (clickable.getAttribute('onclick') || '') : '';
      const isDialogOrInPageAction = clickable && (
        (link && link.classList.contains('dialog')) ||
        (link && link.hasAttribute('data-dialog-title')) ||
        (link && link.getAttribute('data-dialog-title')) ||
        clickableOnClick.includes('dialog') ||
        clickableOnClick.includes('showAddEvent') ||
        clickableOnClick.includes('showOverflows') ||
        clickableOnClick.includes('showCalendarOptions') ||
        clickableOnClick.includes('showAddSharedCalendar') ||
        (linkHref && (
          linkHref.includes('/router/calendar/show_calendar_options') ||
          linkHref.includes('/router/calendar/show_add_shared_calendar') ||
          linkHref.includes('/router/notifications/') ||
          linkHref.includes('/router/myprofile/settings/') ||
          linkHref.includes('/router/logins/logout')
        )) ||
        clickable.closest('.dd-wrap') ||
        clickable.closest('.drop-down') ||
        clickable.closest('[role="menu"]') ||
        clickable.closest('[role="menuitem"]')
      );
      
      // Skip overlay for export/print actions (typically open new tab/download, not visible page transition)
      const isExportOrPrint = clickable && (
        (linkHref && (
          linkHref.includes('/calendar/exportcal.php') ||
          linkHref.includes('/download')
        )) ||
        clickableOnClick.includes('print') ||
        clickableOnClick.includes('export') ||
        (link && link.classList.contains('js-print'))
      );
      
      // Skip overlay for calendar event links that open dialogs (but NOT actual event page navigation)
      // Event links with "dialog" class or data-dialog-title open dialogs, not full page loads
      const isCalendarEventDialog = link && linkHref && (
        linkHref.includes('/calendar/event') &&
        (link.classList.contains('dialog') ||
         link.hasAttribute('data-dialog-title') ||
         link.getAttribute('data-dialog-title') ||
         clickableOnClick.includes('dialog'))
      );
      
      if (!isHeaderTab && !isSamePage && !isDirectorySubNav && !isProfileSubSection && !isMyCoursesNav && !isLinksPage && !isFilesNav && !isDialogOrInPageAction && !isExportOrPrint && !isCalendarEventDialog) {
        showLoadingOverlay();
      }
      setTimeout(function() { applyDirectoryImage(); }, 300);
    }
  }, true);
  } else {
    makeLogoClickable();
    makeHeaderTextClickable();
    loadBackgroundMusic();
    applyLogoImage();
    applyCursor();
  }
})();
