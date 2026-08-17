/**
 * Verification Scanner Engine
 *
 * This file serves dual purpose:
 * 1. As content script: scans page for visible extension UI elements
 * 2. As importable module: provides runFullScan() for background.js
 */

const RESULTS_KEY = 'eu_scan_results';

const EXPECTED_SELECTORS = [
  { id: 'sp-download-project', name: 'Project Download' },
  { id: 'sp-remove-watermark', name: 'Watermark Remover' },
  { id: 'sp-approve-plan', name: 'Plan Approve' },
  { id: 'sp-body', name: 'Panel Body' },
  { id: 'sp-chat-input', name: 'Chat Input' },
];

function verifySelector(selector) {
  const el = document.getElementById(selector.id) || document.querySelector('[id="' + selector.id + '"]');
  if (!el) {
    return { name: selector.name, found: false, visible: false, display: null };
  }
  const style = window.getComputedStyle(el);
  const visible = style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  return {
    name: selector.name,
    found: true,
    visible: visible,
    display: style.display,
  };
}

// Page scan (content script mode)
function runPageScan() {
  const results = EXPECTED_SELECTORS.map(verifySelector);
  const allFound = results.every(r => r.found);
  const allVisible = results.filter(r => r.found).every(r => r.visible);
  const summary = {
    timestamp: Date.now(),
    url: window.location.href,
    results: results,
    allFound: allFound,
    allVisible: allVisible,
    score: results.filter(r => r.visible).length + '/' + results.length,
  };

  try {
    chrome.storage.local.set({ [RESULTS_KEY]: summary });
    window.postMessage({ type: 'EU_SCAN_RESULT', payload: summary }, '*');
  } catch (e) {}

  return summary;
}

// Full code/AI scan (importable module)
function scanCode(code, filename) {
  if (!code || typeof code !== 'string') return [];
  const findings = [];
  const lines = code.split('\n');
  const patterns = [
    { regex: /eval\s*\(/i, severity: 'high', category: 'security', message: 'eval() usage detected' },
    { regex: /dangerouslySetInnerHTML/i, severity: 'high', category: 'xss', message: 'dangerouslySetInnerHTML usage' },
    { regex: /innerHTML\s*=/i, severity: 'medium', category: 'xss', message: 'innerHTML assignment' },
    { regex: /==(?!=)/i, severity: 'medium', category: 'style', message: 'Loose equality (==) instead of ===' },
    { regex: /var\s+/i, severity: 'low', category: 'style', message: 'var declaration - use const/let' },
    { regex: /console\.log\s*\(/i, severity: 'low', category: 'style', message: 'console.log left in code' },
    { regex: /password|passwd|pwd/i, severity: 'critical', category: 'secrets', message: 'Potential hardcoded password' },
    { regex: /api[_-]?key|apikey|api_secret/i, severity: 'critical', category: 'secrets', message: 'Potential hardcoded API key' },
    { regex: /token\s*[:=]\s*['"][a-zA-Z0-9]{20,}['"]/i, severity: 'high', category: 'secrets', message: 'Hardcoded token detected' },
    { regex: /key\s*[:=]\s*['"][a-zA-Z0-9]{20,}['"]/i, severity: 'high', category: 'secrets', message: 'Hardcoded key detected' },
  ];

  lines.forEach((line, idx) => {
    patterns.forEach(p => {
      if (p.regex.test(line)) {
        findings.push({
          severity: p.severity,
          category: p.category,
          message: p.message,
          location: { line: idx + 1 },
          snippet: line.trim().slice(0, 80),
        });
      }
    });
  });

  return findings;
}

function detectCompletionClaims(text) {
  if (!text || typeof text !== 'string') return null;
  const claims = [];
  const patterns = [
    /\b(done|fixed|completed?|finished?|resolved?)\b.*\b(successfully?|completely?)\b/i,
    /\b(here\s+is|here'?s)\b.*\b(updated?|fixed|new)\b/i,
    /\b(all\s+(?:changes?|fixes?)\s+(?:have\s+)?(?:been\s+)?(?:done|applied))\b/i,
    /\b(it'?s?\s+(?:now|already)\s+(?:fixed|done|working|ready))\b/i,
    /\b(extinction|hota kuch nahi|kaam ho gaya)\b/i,
  ];

  patterns.forEach(re => {
    const m = text.match(re);
    if (m) claims.push({ match: m[0].slice(0, 200), confidence: 0.7 });
  });

  if (claims.length === 0) return null;
  return { hasClaims: true, claims };
}

function runFullScan(opts = {}) {
  const findings = [];
  const code = opts.code || '';
  const filename = opts.filename || 'unknown';
  const aiResponse = opts.aiResponse || '';
  const files = Array.isArray(opts.files) ? opts.files : [];

  // Scan main code
  if (code.trim()) {
    findings.push(...scanCode(code, filename));
  }

  // Scan AI response for "fast-fix" patterns
  if (aiResponse.trim()) {
    const claimResult = detectCompletionClaims(aiResponse);
    if (claimResult) {
      findings.push({
        severity: 'medium',
        category: 'ai-quality',
        message: 'AI completion claim detected - needs verification: "' + claimResult.claims[0].match + '"',
        location: { line: 1 },
        snippet: 'AI Response',
      });
    }
  }

  // Scan additional files
  for (const f of files) {
    if (f && f.content) {
      findings.push(...scanCode(f.content, f.name || f.filename || 'file'));
    }
  }

  // Sort by severity
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  findings.sort((a, b) => (order[a.severity] || 9) - (order[b.severity] || 9));

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  findings.forEach(f => { counts[f.severity] = (counts[f.severity] || 0) + 1; });

  let grade = 'A';
  const totalScore = (counts.critical || 0) * 30 + (counts.high || 0) * 20 + (counts.medium || 0) * 10 + (counts.low || 0) * 5;
  if (totalScore > 50) grade = 'F';
  else if (totalScore > 30) grade = 'D';
  else if (totalScore > 20) grade = 'C';
  else if (totalScore > 10) grade = 'B';

  return {
    scannedAt: new Date().toISOString(),
    filesScanned: files.length + (code.trim() ? 1 : 0) + (aiResponse.trim() ? 1 : 0),
    findings: findings,
    summary: {
      grade: grade,
      totalScore: totalScore,
      countBySeverity: counts,
      totalFindings: findings.length,
      critical: counts.critical || 0,
      high: counts.high || 0,
      medium: counts.medium || 0,
      low: counts.low || 0,
    },
  };
}

// ─── Auto-scan on page load ─────────────────────────────────────
if (document.readyState === 'complete') {
  setTimeout(runPageScan, 2000);
} else {
  window.addEventListener('load', () => setTimeout(runPageScan, 2000));
}

// Listen for manual trigger
try {
 chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.action === 'eu_runScan') {
    try {
      const result = runPageScan();
      sendResponse(result);
    } catch (e) {
      sendResponse({ error: e.message });
    }
    return true; // keeps the message channel open
  }
});
} catch (e) {}

// Expose globally
window.EUScanner = {
  runScan: runPageScan,
  runFullScan: runFullScan,
  getResults: () => chrome.storage.local.get(RESULTS_KEY),
};

// Export for module import
if (typeof window !== 'undefined' && window.location.protocol !== 'chrome-extension:') {
  window.ScannerEngine = { runFullScan, scanCode, runPageScan };
}
