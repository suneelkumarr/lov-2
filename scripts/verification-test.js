/**
 * Verification Test Runner + Panel Injector
 *
 * 1) Injects a "Verifier" tab into the Lovable side panel
 * 2) Runs a checklist of assertions against visible extension features
 * 3) Displays results as a colored overlay on the lovable.dev page
 * 4) Can be triggered from background via message
 */

(function () {
  'use strict';

  var STORAGE_KEY = 'eu_scan_results';

  var CHECKS = [
    { id: 'download', label: 'Project Download Button' },
    { id: 'watermark', label: 'Watermark Remover' },
    { id: 'approve', label: 'Plan Approve' },
    { id: 'panel', label: 'Panel Body Visible' },
    { id: 'chat', label: 'Chat Input' },
    { id: 'overall', label: 'All Features Pass' },
  ];

  function getResult(results, name) {
    if (!results || !results.results) return null;
    var item = results.results.filter(function(r) { return r.name === name; });
    return item.length ? item[0] : null;
  }

  function renderOverlay(results) {
    var old = document.getElementById('eu-test-overlay');
    if (old) old.remove();

    var container = document.createElement('div');
    container.id = 'eu-test-overlay';

    var header = document.createElement('div');
    header.style.cssText = 'background:#1a1a2e;color:#fff;padding:12px 16px;font-family:monospace;font-size:13px;display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;z-index:99999;border-bottom:1px solid #333;';
    header.innerHTML = '<span style="font-weight:bold;color:#00d4ff;">EXTENSION TEST RESULTS</span><span style="font-size:11px;opacity:0.7;">Score: ' + (results.score || '0/0') + '</span>';

    var list = document.createElement('div');
    list.style.cssText = 'background:#0f0f1a;padding:8px 0;max-height:70vh;overflow-y:auto;';

    var self = this;
    CHECKS.forEach(function(chk) {
      var row = document.createElement('div');
      row.style.cssText = 'padding:8px 16px;font-family:monospace;font-size:12px;display:flex;align-items:center;gap:8px;';

      var pass = false;
      if (chk.id === 'overall') {
        pass = results.allFound && results.allVisible;
      } else {
        var r = getResult(results, chk.label.replace(' Button','').replace(' Visible','').replace(' Remover','').replace(' Approve',''));
        if (r) pass = r.found && r.visible;
        else {
          // Try matching by partial name
          var found = results.results.filter(function(s) { return chk.label.indexOf(s.name) !== -1; });
          if (found.length) pass = found[0].found && found[0].visible;
        }
      }

      var dot = pass ? '<span style="color:#00ff88;font-size:16px;">&#10003;</span>' : '<span style="color:#ff4444;font-size:16px;">&#10007;</span>';
      var text = pass ? '<span style="color:#aaa;">' + chk.label + '</span>' : '<span style="color:#ff6666;">' + chk.label + ' - NOT FOUND</span>';
      row.innerHTML = dot + text;
      list.appendChild(row);
    });

    var footer = document.createElement('div');
    footer.style.cssText = 'background:#1a1a2e;padding:10px 16px;text-align:center;border-top:1px solid #333;';
    var btn = document.createElement('button');
    btn.textContent = 'Close';
    btn.style.cssText = 'background:#00d4ff;color:#000;border:none;padding:6px 20px;border-radius:4px;cursor:pointer;font-family:monospace;font-weight:bold;';
    btn.onclick = function() { container.remove(); };
    footer.appendChild(btn);

    container.appendChild(header);
    container.appendChild(list);
    container.appendChild(footer);
    document.body.appendChild(container);
  }

  function runVerification() {
    chrome.storage.local.get(STORAGE_KEY, function(data) {
      var results = data[STORAGE_KEY];
      if (!results) {
        alert('No scan results found. Please trigger a scan first.');
        return;
      }
      renderOverlay(results);
    });
  }

  function injectVerifierTab() {
    if (document.getElementById('eu-verifier-tab-btn')) return;

    var tabList = document.querySelector('.sp-tabs');
    if (!tabList) {
      // Wait and retry with MutationObserver
    const observer = new MutationObserver(function() {
      if (document.querySelector('.sp-tabs')) {
        observer.disconnect();
        injectVerifierTab();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    // Timeout safety — stop watching after 60 seconds
    setTimeout(function() { observer.disconnect(); }, 60000);
    return;
    };

    var verifierBtn = document.createElement('button');
    verifierBtn.type = 'button';
    verifierBtn.className = 'sp-tab';
    verifierBtn.setAttribute('data-tab', 'verifier');
    verifierBtn.setAttribute('role', 'tab');
    verifierBtn.textContent = 'Verifier';
    verifierBtn.id = 'eu-verifier-tab-btn';
    verifierBtn.addEventListener('click', showVerifierPanel);
    tabList.appendChild(verifierBtn);

    var body = document.getElementById('sp-body');
    if (!body) return;

    var panel = document.createElement('div');
    panel.id = 'eu-verifier-panel';
    panel.style.cssText = 'display:none;padding:16px;font-family:system-ui,sans-serif;';
    panel.innerHTML = buildVerifierHTML();
    body.appendChild(panel);

    var scanBtn = document.getElementById('eu-scan-btn');
    if (scanBtn) {
      scanBtn.addEventListener('click', function() {
        scanBtn.disabled = true;
        scanBtn.textContent = 'Scanning...';
        triggerScan().then(function(result) {
          scanBtn.disabled = false;
          scanBtn.textContent = 'Run Scan';
          updateResults(result);
        }).catch(function() {
          scanBtn.disabled = false;
          scanBtn.textContent = 'Run Scan';
        });
      });
    }

    var overlayBtn = document.getElementById('eu-show-overlay-btn');
    if (overlayBtn) {
      overlayBtn.addEventListener('click', runVerification);
    }
  }

  function buildVerifierHTML() {
    return '<div style="margin-bottom:12px;"><h3 style="margin:0 0 4px;color:#00d4ff;font-size:14px;">Extension Verifier</h3><p style="margin:0;color:#888;font-size:11px;">Checks that extension features are actually working.</p></div>' +
      '<button id="eu-scan-btn" style="width:100%;padding:10px;background:linear-gradient(135deg,#00d4ff,#7c5cff);color:#000;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:13px;margin-bottom:12px;">Run Scan</button>' +
      '<div id="eu-verifier-results" style="display:none;"><div style="background:#1a1a2e;border-radius:8px;padding:12px;margin-bottom:8px;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><span style="color:#aaa;font-size:12px;">Last Scan</span><span id="eu-scan-time" style="color:#666;font-size:11px;"></span></div><div id="eu-scan-checks"></div></div>' +
      '<button id="eu-show-overlay-btn" style="width:100%;padding:8px;background:#1a1a2e;color:#00d4ff;border:1px solid #333;border-radius:6px;cursor:pointer;font-size:12px;">Show Full Report Overlay</button></div>';
  }

  function showVerifierPanel() {
    var allPanels = document.querySelectorAll('[id^="sp-tab-content"], .sp-tab-content, #eu-verifier-panel');
    for (var i = 0; i < allPanels.length; i++) {
      allPanels[i].style.display = 'none';
    }
    var allTabs = document.querySelectorAll('.sp-tab');
    for (var j = 0; j < allTabs.length; j++) {
      allTabs[j].classList.remove('sp-tab-active');
    }

    var btn = document.getElementById('eu-verifier-tab-btn');
    if (btn) btn.classList.add('sp-tab-active');

    var panel = document.getElementById('eu-verifier-panel');
    if (panel) {
      panel.style.display = 'block';
      refreshResultsDisplay();
    }

    chrome.storage.local.get(STORAGE_KEY, function(data) {
      if (!data[STORAGE_KEY]) {
        triggerScan().then(updateResults).catch(function(){});
      }
    });
  }

  function triggerScan() {
    return new Promise(function(resolve) {
      chrome.runtime.sendMessage({ action: 'runFullScan' }, function(response) {
        if (response && response.report) {
          resolve(response.report);
        } else {
          try {
            if (window.EUScanner && window.EUScanner.runScan) {
              resolve(window.EUScanner.runScan());
            } else {
              resolve({ timestamp: Date.now(), url: window.location.href, results: [], allFound: false, allVisible: false, score: '0/0' });
            }
          } catch (e) {
            resolve({ timestamp: Date.now(), url: window.location.href, results: [], allFound: false, allVisible: false, score: '0/0' });
          }
        }
      });
    });
  }

  function updateResults(report) {
    chrome.storage.local.set({ [STORAGE_KEY]: report }, function() {
      refreshResultsDisplay();
    });
  }

  function refreshResultsDisplay() {
    chrome.storage.local.get(STORAGE_KEY, function(data) {
      var report = data[STORAGE_KEY];
      var container = document.getElementById('eu-verifier-results');
      if (!container || !report) return;

      container.style.display = 'block';

      var timeEl = document.getElementById('eu-scan-time');
      if (timeEl) {
        var d = new Date(report.timestamp);
        timeEl.textContent = d.toLocaleTimeString();
      }

      var checksEl = document.getElementById('eu-scan-checks');
      if (checksEl) {
        checksEl.innerHTML = '';
        var checks = [
          { label: 'Project Download', found: getResult(report, 'Project Download') },
          { label: 'Watermark Remover', found: getResult(report, 'Watermark Remover') },
          { label: 'Plan Approve', found: getResult(report, 'Plan Approve') },
          { label: 'Panel Body', found: getResult(report, 'Panel Body') },
          { label: 'Chat Input', found: getResult(report, 'Chat Input') },
        ];

        for (var k = 0; k < checks.length; k++) {
          var chk = checks[k];
          var hasResult = chk.found !== null;
          var pass = hasResult && chk.found.found && chk.found.visible;
          var row = document.createElement('div');
          row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:4px 0;font-size:12px;';
          var icon = pass ? '<span style="color:#00ff88;">&#10003;</span>' : '<span style="color:#ff4444;">&#10007;</span>';
          var color = pass ? '#aaa' : '#ff6666';
          var label = chk.label;
          if (!hasResult) label = chk.label + ' (no data)';
          row.innerHTML = icon + '<span style="color:' + color + ';">' + label + '</span>';
          checksEl.appendChild(row);
        }
      }
    });
  }

// ✅ Use a global guard
const _EU_AUTOSCAN_GUARD = '__eu_autoscan_started';

function scheduleAutoScan() {
  if (window[_EU_AUTOSCAN_GUARD]) return; // only ever run once
  window[_EU_AUTOSCAN_GUARD] = true;

  const interval = setInterval(function() {
    const body = document.getElementById('sp-body');
    if (body && body.children.length > 0) {
      clearInterval(interval);
      setTimeout(function() {
        if (window.EUScanner && window.EUScanner.runScan) {
          window.EUScanner.runScan();
        }
      }, 3000);
    }
  }, 1000);

  setTimeout(function() { clearInterval(interval); }, 30000);
}

  try {
chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
  if (msg && msg.action === 'eu_runVerification') {
    runVerification();
    sendResponse({ triggered: true });
    return true;
  }
  if (msg && msg.action === 'eu_runScan') {
    if (window.EUScanner && window.EUScanner.runScan) {
      sendResponse(window.EUScanner.runScan());
    } else {
      sendResponse(null);
    }
    return true;
  }
});
  } catch (e) {}

  if (document.readyState === 'complete') {
    setTimeout(injectVerifierTab, 2000);
    scheduleAutoScan();
  } else {
    window.addEventListener('load', function() {
      setTimeout(injectVerifierTab, 2000);
      scheduleAutoScan();
    });
  }
  setTimeout(injectVerifierTab, 1000);

  window.EUVerifier = {
    run: runVerification,
    inject: injectVerifierTab,
    showVerifierPanel: showVerifierPanel,
  };

})();
