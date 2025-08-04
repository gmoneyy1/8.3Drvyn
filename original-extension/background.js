// Improved background service worker for tracking tab changes and time spent
let currentTab = null;
let startTime = Date.now();
let dailyStats = {};
let harshness = 'calm'; // Default to calm mode
let customDistractingSites = []; // Custom distracting sites
let isInitialized = false;
let lastSaveTime = 0; // Track last successful save
let pendingData = new Map(); // Backup for unsaved data

// Use centralized utilities - Service Workers can't use dynamic imports
// Define utilities directly in background script
const DateUtils = {
  getCurrentDayKey() {
    try {
  const now = new Date();
      if (isNaN(now.getTime())) {
        console.error('Invalid date detected');
        return new Date().toISOString().split('T')[0];
      }
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
    } catch (error) {
      console.error('Error getting current day key:', error);
      return new Date().toISOString().split('T')[0];
    }
  },
  
  formatTime(minutes) {
    try {
      if (!minutes || isNaN(minutes) || minutes < 0) {
        return '< 1m';
      }
      if (minutes < 1) {
        return '< 1m';
      } else if (minutes < 60) {
        return `${minutes}m`;
      } else {
        const hours = Math.floor(minutes / 60);
        const remainingMinutes = minutes % 60;
        return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
      }
    } catch (error) {
      console.error('Error formatting time:', error);
      return '< 1m';
    }
  },
  
  getTimeInMinutes(milliseconds) {
    try {
      if (!milliseconds || isNaN(milliseconds) || milliseconds < 0) {
        return 0;
      }
      return Math.round(milliseconds / 60000);
    } catch (error) {
      console.error('Error converting milliseconds to minutes:', error);
      return 0;
    }
  }
};

const ValidationUtils = {
  isValidDomain(domain) {
    if (!domain || typeof domain !== 'string') return false;
    const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.([a-zA-Z]{2,}|[a-zA-Z]{2,}\.[a-zA-Z]{2,})$/;
    return domainRegex.test(domain);
  },
  
  sanitizeHTML(str) {
    if (typeof str !== 'string') return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },
  
  cleanDomain(domain) {
    return domain.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase().trim();
  },
  
  validateInput(input, type = 'string') {
    if (!input) return false;
    
    switch (type) {
      case 'string':
        return typeof input === 'string' && input.length <= 1000;
      case 'number':
        return typeof input === 'number' && !isNaN(input) && input >= 0;
      case 'domain':
        return this.isValidDomain(input);
      case 'url':
        try {
          new URL(input);
          return true;
        } catch {
          return false;
        }
      default:
        return false;
    }
  },
  
  sanitizeErrorMessage(message) {
    if (typeof message !== 'string') return 'An error occurred';
    
    return message
      .replace(/<[^>]*>/g, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+=/gi, '')
      .substring(0, 200);
  },
  
  validateStorageData(data) {
    if (!data || typeof data !== 'object') return false;
    
    try {
      JSON.stringify(data);
    } catch {
      return false;
    }
    
    return true;
  },
  
  detectDataCorruption(data) {
    if (!data) return true;
    
    try {
      if (data.timeSpent && (typeof data.timeSpent !== 'number' || data.timeSpent < 0)) {
        return true;
      }
      
      if (data.visits && (typeof data.visits !== 'number' || data.visits < 0)) {
        return true;
      }
      
      if (data.title && typeof data.title !== 'string') {
        return true;
      }
      
      if (data.category && !['work', 'distracting', 'shopping', 'unknown'].includes(data.category)) {
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error detecting data corruption:', error);
      return true;
    }
  },
  
  repairData(data) {
    const repaired = {};
    
    try {
      if (typeof data.timeSpent === 'number' && data.timeSpent >= 0) {
        repaired.timeSpent = data.timeSpent;
      } else {
        repaired.timeSpent = 0;
      }
      
      if (typeof data.visits === 'number' && data.visits >= 0) {
        repaired.visits = data.visits;
      } else {
        repaired.visits = 0;
      }
      
      if (typeof data.title === 'string' && data.title.length > 0) {
        repaired.title = this.sanitizeHTML(data.title);
      } else {
        repaired.title = 'Unknown';
      }
      
      if (['work', 'distracting', 'shopping', 'unknown'].includes(data.category)) {
        repaired.category = data.category;
      } else {
        repaired.category = 'unknown';
      }
      
      return repaired;
    } catch (error) {
      console.error('Error repairing data:', error);
      return {
        timeSpent: 0,
        visits: 0,
        title: 'Unknown',
        category: 'unknown'
      };
    }
  }
};

const StorageUtils = {
  async get(key) {
    try {
      if (!chrome.storage || !chrome.storage.local) {
        console.error('Chrome storage API not available');
        return null;
      }
      const result = await chrome.storage.local.get([key]);
      return result[key];
    } catch (error) {
      console.error(`Error getting storage key ${key}:`, error);
      return null;
    }
  },
  
  async set(key, value) {
    try {
      if (!chrome.storage || !chrome.storage.local) {
        console.error('Chrome storage API not available');
        return false;
      }
      await chrome.storage.local.set({ [key]: value });
      return true;
    } catch (error) {
      console.error(`Error setting storage key ${key}:`, error);
      return false;
    }
  },
  
  async remove(key) {
    try {
      if (!chrome.storage || !chrome.storage.local) {
        console.error('Chrome storage API not available');
        return false;
      }
      await chrome.storage.local.remove(key);
      return true;
    } catch (error) {
      console.error(`Error removing storage key ${key}:`, error);
      return false;
    }
  }
};

const ErrorUtils = {
  handleError(error, context = '') {
    console.error(`Error in ${context}:`, error);
    return {
      success: false,
      error: error.message || 'Unknown error occurred',
      context
    };
  },
  
  async withErrorHandling(operation, context = '') {
    try {
      return await operation();
    } catch (error) {
      return this.handleError(error, context);
    }
  }
};

const MessageUtils = {
  async sendMessage(message, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error('Message timeout'));
      }, timeout);
      
      try {
        chrome.runtime.sendMessage(message, (response) => {
          clearTimeout(timeoutId);
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
      } catch (error) {
        clearTimeout(timeoutId);
        reject(new Error('Failed to send message: ' + error.message));
      }
    });
  }
};

const PerformanceUtils = {
  metrics: {
    storageOperations: 0,
    storageErrors: 0,
    messageOperations: 0,
    messageErrors: 0,
    dataCorruptionDetected: 0,
    dataRepairs: 0,
    averageResponseTime: 0
  },
  
  startTimer() {
    return performance.now();
  },
  
  endTimer(startTime, operation = 'unknown') {
    const duration = performance.now() - startTime;
    this.metrics.averageResponseTime = (this.metrics.averageResponseTime + duration) / 2;
    
    if (duration > 100) {
      console.warn(`Slow operation detected: ${operation} took ${duration.toFixed(2)}ms`);
    }
    
    return duration;
  },
  
  trackStorageOperation(success = true) {
    this.metrics.storageOperations++;
    if (!success) {
      this.metrics.storageErrors++;
    }
  },
  
  trackMessageOperation(success = true) {
    this.metrics.messageOperations++;
    if (!success) {
      this.metrics.messageErrors++;
    }
  },
  
  trackDataCorruption() {
    this.metrics.dataCorruptionDetected++;
  },
  
  trackDataRepair() {
    this.metrics.dataRepairs++;
  },
  
  getMetrics() {
    return {
      ...this.metrics,
      errorRate: this.metrics.storageOperations > 0 ? 
        (this.metrics.storageErrors / this.metrics.storageOperations) * 100 : 0,
      messageErrorRate: this.metrics.messageOperations > 0 ? 
        (this.metrics.messageErrors / this.metrics.messageOperations) * 100 : 0
    };
  },
  
  logMetrics() {
    const metrics = this.getMetrics();
    console.log('Performance Metrics:', metrics);
    return metrics;
  }
};

// Initialize extension with proper error handling
// Handle extension startup for data recovery
chrome.runtime.onStartup.addListener(async () => {
  try {
    console.log('Extension starting up, checking for data recovery...');
    await initializeTracking();
    await checkForDataRecovery();
  } catch (error) {
    console.error('Error during startup:', error);
  }
});

// Handle extension installation/update
chrome.runtime.onInstalled.addListener(async (details) => {
  try {
    console.log('Extension installed/updated:', details.reason);
    if (details.reason === 'install') {
      // Initialize storage for new installations
      await StorageUtils.set('dailyStats', {});
      await StorageUtils.set('harshness', 'medium');
      await StorageUtils.set('customDistractingSites', []);
      await initializeTracking();
    } else if (details.reason === 'update') {
      // Check for data recovery after updates
      await initializeTracking();
      await checkForDataRecovery();
    }
  } catch (error) {
    console.error('Error during installation/update:', error);
  }
});

// Handle extension shutdown to save pending data
chrome.runtime.onSuspend.addListener(async () => {
  try {
    console.log('Extension suspending, saving pending data...');
    await saveAllPendingData();
  } catch (error) {
    console.error('Error during suspend:', error);
  }
});

async function initializeTracking() {
  if (isInitialized) return;
  
  try {
    console.log('Initializing tracking...');
    // Utilities are now defined directly in the background script
    
    // Load existing stats and settings with error handling
    // Load existing stats and settings with error handling
    const [dailyStatsResult, harshnessResult, customSitesResult, lastSaveResult] = await Promise.allSettled([
      StorageUtils.get('dailyStats'),
      StorageUtils.get('harshness'),
      StorageUtils.get('customDistractingSites'),
      StorageUtils.get('lastSaveTime')
    ]);
    
    if (dailyStatsResult.status === 'fulfilled' && dailyStatsResult.value) {
      // Validate and repair data before using
      const rawData = dailyStatsResult.value;
      const validatedData = {};
      
      Object.entries(rawData).forEach(([date, dateData]) => {
        if (ValidationUtils.validateStorageData(dateData)) {
          validatedData[date] = {};
          
          Object.entries(dateData).forEach(([domain, domainData]) => {
            if (ValidationUtils.detectDataCorruption(domainData)) {
              console.warn('Detected corrupted data for domain:', domain);
              PerformanceUtils.trackDataCorruption();
              validatedData[date][domain] = ValidationUtils.repairData(domainData);
              PerformanceUtils.trackDataRepair();
            } else {
              validatedData[date][domain] = domainData;
            }
          });
        } else {
          console.warn('Invalid data structure for date:', date);
        }
      });
      
      dailyStats = validatedData;
    }
    if (harshnessResult.status === 'fulfilled' && harshnessResult.value) {
      harshness = harshnessResult.value;
    }
    if (customSitesResult.status === 'fulfilled' && customSitesResult.value) {
      customDistractingSites = customSitesResult.value;
    }
    if (lastSaveResult.status === 'fulfilled' && lastSaveResult.value) {
      lastSaveTime = lastSaveResult.value;
    }
    
    // Check for data recovery after browser restart
    await checkForDataRecovery();
    
    // CRITICAL: Validate and repair any corrupted data on startup
    const today = DateUtils.getCurrentDayKey();
    if (dailyStats[today]) {
      let dataRepaired = false;
      Object.entries(dailyStats[today]).forEach(([domain, data]) => {
        if (ValidationUtils.detectDataCorruption(data)) {
          console.warn(`Repairing corrupted data for ${domain} on startup`);
          PerformanceUtils.trackDataCorruption();
          dailyStats[today][domain] = ValidationUtils.repairData(data);
          PerformanceUtils.trackDataRepair();
          dataRepaired = true;
        }
      });
      
      if (dataRepaired) {
        console.log('Saving repaired data...');
        await StorageUtils.set('dailyStats', dailyStats);
      }
    }
    
    // Get current active tab with error handling
    try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTab) {
      await trackNewTab(activeTab.id);
    }
    } catch (tabError) {
      console.error('Error getting active tab:', tabError);
    }
    
    isInitialized = true;
    console.log('Tracking initialized successfully');
  } catch (error) {
    console.error('Error initializing tracking:', error);
    // Retry initialization after a delay
    setTimeout(() => {
      console.log('Retrying initialization...');
      initializeTracking();
    }, 5000);
  }
}

// Track active tab changes with error handling
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
  await recordTimeSpent();
  await trackNewTab(activeInfo.tabId);
    // Force save on tab activation for data persistence
    await saveAllPendingData();
  } catch (error) {
    console.error('Error handling tab activation:', error);
  }
});

// Track window focus/blur for additional data persistence
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  try {
    if (windowId === chrome.windows.WINDOW_ID_NONE) {
      // Window lost focus - save data immediately
      console.log('Window lost focus, saving data...');
      await recordTimeSpent();
      await saveAllPendingData();
    } else {
      // Window gained focus - record the switch
      console.log('Window gained focus, recording activity...');
      await recordTimeSpent();
      await saveAllPendingData();
    }
  } catch (error) {
    console.error('Error handling window focus change:', error);
  }
});

// Debounced tab tracking to prevent excessive updates
let tabUpdateTimeout = null;
let lastProcessedUrl = null;

// Track URL changes within the same tab with error handling and debouncing
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active && tab.url) {
    try {
      // Debounce rapid tab changes
      if (tabUpdateTimeout) {
        clearTimeout(tabUpdateTimeout);
      }
      
      tabUpdateTimeout = setTimeout(async () => {
    try {
      // Only record if it's a different domain to avoid noise
          try {
      const newDomain = new URL(tab.url).hostname;
            if (!newDomain || newDomain === 'null' || newDomain === 'undefined') {
              console.warn('Invalid domain detected:', tab.url);
              return;
            }
            
            // Avoid processing the same URL multiple times
            if (lastProcessedUrl === tab.url) {
              return;
            }
            lastProcessedUrl = tab.url;
            
      if (!currentTab || currentTab.domain !== newDomain) {
              // CRITICAL: Save current session before switching tabs
        await recordTimeSpent();
        await trackNewTab(tabId);
              // Force save after tab change for data persistence
              await saveAllPendingData();
      } else {
        // Check if harshness should be applied to current tab
        await checkHarshnessForTab(tabId);
      }
          } catch (urlError) {
            console.error('Error processing URL:', tab.url, urlError);
          }
        } catch (error) {
          console.error('Error handling tab update:', error);
        }
      }, 300); // Reduced debounce for better responsiveness
    } catch (error) {
      console.error('Error handling tab update:', error);
    }
  }
});



async function trackNewTab(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab || !tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('moz-extension://') || tab.url.startsWith('about:')) {
      return;
    }
    
    const domain = new URL(tab.url).hostname;
    const category = getLocalCategory(domain);
    
    // Handle harshness levels with improved UX
    if (category === 'distracting') {
      if (harshness === 'extreme') {
        // Close distracting sites immediately
        try {
        await chrome.tabs.remove(tabId);
        } catch (removeError) {
          console.error('Error removing distracting tab:', removeError);
        }
        return;
      } else if (harshness === 'normal') {
        // Show confirmation before redirect for better UX
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: () => {
              const shouldRedirect = confirm('You\'re visiting a distracting site. Would you like to be redirected to drvyn.app to help you refocus?');
              if (shouldRedirect) {
                // Use chrome.tabs.update instead of window.location.href for service worker compatibility
                chrome.tabs.update({ url: 'https://drvyn.app/app' });
              }
            }
          });
        } catch (scriptError) {
          console.error('Error executing script:', scriptError);
          // Fallback to direct redirect if script injection fails
          try {
          await chrome.tabs.update(tabId, { url: 'https://drvyn.app/app' });
          } catch (updateError) {
            console.error('Error updating tab URL:', updateError);
          }
        }
        return;
      }
    }
    
    currentTab = {
      id: tabId,
      url: tab.url,
      domain: domain,
      title: tab.title || 'Unknown'
    };
    
    startTime = Date.now();
    
    // Categorize the website
    await categorizeWebsite(currentTab.domain, currentTab.url);
    
  } catch (error) {
    console.error('Error tracking tab:', error);
    // Graceful fallback - don't break tracking completely
    currentTab = null;
  }
}

async function checkHarshnessForTab(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url || tab.url.startsWith('chrome://')) return;
    
    const domain = new URL(tab.url).hostname;
    const category = getLocalCategory(domain);
    
    // Apply harshness if it's a distracting site
    if (category === 'distracting') {
      if (harshness === 'extreme') {
        await chrome.tabs.remove(tabId);
      } else if (harshness === 'normal') {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: () => {
              const shouldRedirect = confirm('You\'re visiting a distracting site. Would you like to be redirected to drvyn.app to help you refocus?');
              if (shouldRedirect) {
                // Use chrome.tabs.update instead of window.location.href for service worker compatibility
                chrome.tabs.update({ url: 'https://drvyn.app/app' });
              }
            }
          });
        } catch (scriptError) {
          await chrome.tabs.update(tabId, { url: 'https://drvyn.app/app' });
        }
      }
    }
  } catch (error) {
    console.error('Error checking harshness for tab:', error);
  }
}

// Debounced recording to prevent excessive saves
let recordingTimeout;
let pendingStats = new Map(); // Batch storage operations

async function recordTimeSpent() {
  if (!currentTab) return;
  
  const timeSpent = Date.now() - startTime;
  
  // Only record if at least 5 seconds were spent (reduced from 10s for better accuracy)
  if (timeSpent < 5000) return;
  
  try {
    const today = DateUtils.getCurrentDayKey();
    
    if (!dailyStats[today]) {
      dailyStats[today] = {};
    }
    
    const domain = currentTab.domain;
    if (!dailyStats[today][domain]) {
      dailyStats[today][domain] = {
        timeSpent: 0,
        visits: 0,
        category: 'unknown',
        title: currentTab.title
      };
    }
    
    // Validate data before updating
    const newTimeSpent = dailyStats[today][domain].timeSpent + timeSpent;
    const newVisits = dailyStats[today][domain].visits + 1;
    
    // Validate the data
    if (!ValidationUtils.validateInput(newTimeSpent, 'number') || 
        !ValidationUtils.validateInput(newVisits, 'number') ||
        !ValidationUtils.validateInput(currentTab.title, 'string')) {
      console.error('Invalid data detected, skipping update');
      return;
    }
    
    dailyStats[today][domain].timeSpent = newTimeSpent;
    dailyStats[today][domain].visits = newVisits;
    dailyStats[today][domain].title = ValidationUtils.sanitizeHTML(currentTab.title); // Sanitize title
    
    // Store in pending data for recovery with validation
    const pendingDataEntry = {
      timeSpent: dailyStats[today][domain].timeSpent,
      visits: dailyStats[today][domain].visits,
      category: dailyStats[today][domain].category,
      title: dailyStats[today][domain].title,
      timestamp: Date.now()
    };
    
    // Validate pending data before storing
    if (ValidationUtils.validateStorageData(pendingDataEntry)) {
      pendingData.set(`${today}-${domain}`, pendingDataEntry);
    }
    
    // Batch storage operations
    pendingStats.set(today, dailyStats[today]);
    
    // IMMEDIATE SAVE for critical data persistence
    await saveAllPendingData();
    
    // Reset timer for next session
    startTime = Date.now();
    
    console.log(`Recorded ${Math.round(timeSpent/1000)}s on ${domain} - SAVED IMMEDIATELY`);
  } catch (error) {
    console.error('Error recording time spent:', error);
  }
}

async function categorizeWebsite(domain, url) {
  try {
    // First check local cache/rules
    const category = getLocalCategory(domain);
    if (category !== 'unknown') {
      updateCategoryInStats(domain, category);
      return;
    }
    
  } catch (error) {
    console.error('Error categorizing website:', error);
  }
}

function getLocalCategory(domain) {
  // Validate domain input using utility
  if (!ValidationUtils.isValidDomain(domain)) return 'unknown';
  
  const normalizedDomain = domain.toLowerCase();
  
  const workSites = [
    'github.com', 'stackoverflow.com', 'docs.google.com', 
    'notion.so', 'slack.com', 'zoom.us', 'outlook.com',
    'gmail.com', 'calendar.google.com', 'trello.com',
    'linkedin.com', 'figma.com', 'codepen.io', 'jsfiddle.net',
    'gitlab.com', 'bitbucket.org', 'jira.com', 'confluence.com',
    'asana.com', 'monday.com', 'clickup.com', 'linear.app',
    'notion.so', 'obsidian.md', 'roamresearch.com', 'logseq.com'
  ];
  
  const defaultDistractingSites = [
    'youtube.com', 'facebook.com', 'twitter.com', 'instagram.com',
    'reddit.com', 'tiktok.com', 'netflix.com', 'twitch.tv',
    'discord.com', 'snapchat.com', 'x.com', 'slither.io',
    'pinterest.com', 'tumblr.com', '9gag.com', 'imgur.com',
    'buzzfeed.com', 'vice.com', 'vox.com', 'medium.com'
  ];
  
  // Combine default and custom distracting sites
  const allDistractingSites = [...defaultDistractingSites, ...customDistractingSites];
  
  const shoppingSites = [
    'amazon.com', 'ebay.com', 'etsy.com', 'shopify.com',
    'walmart.com', 'target.com', 'bestbuy.com', 'newegg.com',
    'aliexpress.com', 'wish.com', 'wayfair.com', 'ikea.com'
  ];
  
  if (workSites.some(site => normalizedDomain.includes(site))) return 'work';
  if (allDistractingSites.some(site => normalizedDomain.includes(site))) return 'distracting';
  if (shoppingSites.some(site => normalizedDomain.includes(site))) return 'shopping';
  
  return 'unknown';
}

function updateCategoryInStats(domain, category) {
  try {
    const today = DateUtils.getCurrentDayKey();
    if (dailyStats[today] && dailyStats[today][domain]) {
      dailyStats[today][domain].category = category;
      // Use utility for storage
      StorageUtils.set('dailyStats', dailyStats);
    }
  } catch (error) {
    console.error('Error updating category in stats:', error);
  }
}

// Improved cleanup function
function cleanupOldData() {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const year = thirtyDaysAgo.getFullYear();
    const month = String(thirtyDaysAgo.getMonth() + 1).padStart(2, '0');
    const day = String(thirtyDaysAgo.getDate()).padStart(2, '0');
    const cutoffKey = `${year}-${month}-${day}`;
    
    let hasChanges = false;
    Object.keys(dailyStats).forEach(date => {
      if (date < cutoffKey) {
        delete dailyStats[date];
        hasChanges = true;
      }
    });
    
    if (hasChanges) {
      StorageUtils.set('dailyStats', dailyStats);
    }
  } catch (error) {
    console.error('Error cleaning up old data:', error);
  }
}

// Clean up old data daily
let cleanupInterval = setInterval(cleanupOldData, 24 * 60 * 60 * 1000);

// Periodic edge case checks
let edgeCaseInterval = setInterval(() => {
  handleDateBoundaryIssues();
  handleStorageQuota();
}, 5 * 60 * 1000); // Every 5 minutes

// Periodic save to ensure data isn't lost
let periodicSaveInterval = setInterval(async () => {
  if (currentTab) {
    const timeSpent = Date.now() - startTime;
    if (timeSpent > 60000) { // Save every 60 seconds if on a tab
      await recordTimeSpent();
    }
  }
}, 60000);

// Force save every 30 seconds to prevent data loss
let forceSaveInterval = setInterval(async () => {
  if (pendingStats.size > 0 || pendingData.size > 0) {
    console.log('Force saving pending data...');
    await saveAllPendingData();
  }
}, 30000); // Every 30 seconds - much more frequent for data safety

// Cleanup function for intervals
function cleanupIntervals() {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
  if (edgeCaseInterval) {
    clearInterval(edgeCaseInterval);
    edgeCaseInterval = null;
  }
  if (periodicSaveInterval) {
    clearInterval(periodicSaveInterval);
    periodicSaveInterval = null;
  }
  if (forceSaveInterval) {
    clearInterval(forceSaveInterval);
    forceSaveInterval = null;
  }
}

// Data recovery and edge case handling functions
async function saveAllPendingData() {
  const startTime = PerformanceUtils.startTimer();
  
  try {
    // Save all pending stats at once
    if (pendingStats.size > 0) {
      const success = await StorageUtils.set('dailyStats', dailyStats);
      PerformanceUtils.trackStorageOperation(success);
      if (success) {
        pendingStats.clear();
      }
    }
    
    // Save pending data for recovery
    if (pendingData.size > 0) {
      const pendingDataArray = Array.from(pendingData.entries());
      const success = await StorageUtils.set('pendingData', pendingDataArray);
      PerformanceUtils.trackStorageOperation(success);
    }
    
    // Update last save time
    lastSaveTime = Date.now();
    const success = await StorageUtils.set('lastSaveTime', lastSaveTime);
    PerformanceUtils.trackStorageOperation(success);
    
    const duration = PerformanceUtils.endTimer(startTime, 'saveAllPendingData');
    console.log(`Successfully saved all pending data in ${duration.toFixed(2)}ms`);
  } catch (saveError) {
    PerformanceUtils.trackStorageOperation(false);
    PerformanceUtils.endTimer(startTime, 'saveAllPendingData');
    console.error('Error saving pending data:', saveError);
    // Don't clear pending data on error - will retry
  }
}

async function checkForDataRecovery() {
  try {
    const pendingDataResult = await StorageUtils.get('pendingData');
    if (pendingDataResult && Array.isArray(pendingDataResult)) {
      console.log('Recovering pending data after restart...');
      
      // Restore pending data to dailyStats
      pendingDataResult.forEach(([key, data]) => {
        const [date, domain] = key.split('-');
        if (!dailyStats[date]) {
          dailyStats[date] = {};
        }
        if (!dailyStats[date][domain]) {
          dailyStats[date][domain] = {
            timeSpent: 0,
            visits: 0,
            category: 'unknown',
            title: 'Unknown'
          };
        }
        
        // Only restore if the data is from today or recent
        const dataAge = Date.now() - data.timestamp;
        if (dataAge < 24 * 60 * 60 * 1000) { // Within 24 hours
          dailyStats[date][domain] = {
            timeSpent: data.timeSpent,
            visits: data.visits,
            category: data.category,
            title: data.title
          };
          console.log(`Recovered data for ${domain}: ${Math.round(data.timeSpent/1000)}s`);
        }
      });
      
      // Save recovered data
      await StorageUtils.set('dailyStats', dailyStats);
      
      // Clear pending data after successful recovery
      await StorageUtils.remove('pendingData');
    }
  } catch (error) {
    console.error('Error during data recovery:', error);
  }
}

// Handle timezone changes and date boundary issues
function handleDateBoundaryIssues() {
  const now = new Date();
  const currentDayKey = DateUtils.getCurrentDayKey();
  
  // Check if we're near midnight and need to handle day boundary
  const hours = now.getHours();
  const minutes = now.getMinutes();
  
  // If it's between 11:55 PM and 12:05 AM, be extra careful with data
  if ((hours === 23 && minutes >= 55) || (hours === 0 && minutes <= 5)) {
    console.log('Near day boundary, ensuring data is saved...');
    saveAllPendingData();
  }
}

// Handle storage quota issues
async function handleStorageQuota() {
  try {
    const quota = await chrome.storage.local.getBytesInUse();
    const maxQuota = 5 * 1024 * 1024; // 5MB limit
    
    if (quota > maxQuota * 0.8) { // If using more than 80% of quota
      console.log('Storage quota warning, cleaning old data...');
      cleanupOldData();
    }
  } catch (error) {
    console.error('Error checking storage quota:', error);
  }
}

// Improved message handling with proper error responses and performance tracking
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    const startTime = PerformanceUtils.startTimer();
    
    try {
      PerformanceUtils.trackMessageOperation(true);
      
      switch (message.type) {
        case 'USER_ACTIVE':
        case 'USER_INACTIVE':
        case 'PAGE_HIDDEN':
        case 'PAGE_VISIBLE':
          // These are informational messages, no action needed
          sendResponse({ received: true });
          break;
          
        case 'PAGE_ANALYSIS':
          // Use page analysis to improve categorization
          if (message.indicators && message.url) {
            const domain = new URL(message.url).hostname;
            let category = 'unknown';
            
            if (message.indicators.hasVideoPlayer && message.indicators.hasSocialFeatures) {
              category = 'distracting';
            } else if (message.indicators.hasShoppingCart) {
              category = 'shopping';
            } else if (message.indicators.hasCodeElements) {
              category = 'work';
            }
            
            if (category !== 'unknown') {
              updateCategoryInStats(domain, category);
            }
          }
          sendResponse({ processed: true });
          break;
          
        case 'CHECK_FOCUS_STATUS':
          // Check if user has been on distracting sites for too long
          try {
            const today = DateUtils.getCurrentDayKey();
          const todayStats = dailyStats[today] || {};
          let distractingTime = 0;
          
          Object.values(todayStats).forEach(site => {
            if (site.category === 'distracting') {
              distractingTime += site.timeSpent;
            }
          });
          
            const distractingMinutes = DateUtils.getTimeInMinutes(distractingTime);
          const showReminder = distractingMinutes > 1 && harshness === 'calm';
          
          sendResponse({ 
            showReminder,
            totalDistractingTime: distractingMinutes 
          });
          } catch (error) {
            console.error('Error checking focus status:', error);
            sendResponse({ 
              showReminder: false,
              totalDistractingTime: 0,
              error: 'Failed to check focus status'
            });
          }
          break;
          
        case 'FORCE_SAVE':
          try {
            console.log('Force save requested from popup...');
            await recordTimeSpent();
            await saveAllPendingData();
            sendResponse({ success: true, message: 'Data saved successfully' });
          } catch (error) {
            console.error('Error during force save:', error);
            sendResponse({ error: error.message });
          }
          break;
          
        case 'EXPORT_DATA':
          try {
            console.log('Exporting data for website...');
            const exportData = {
              dailyStats: dailyStats,
              harshness: harshness,
              customDistractingSites: customDistractingSites,
              lastSaveTime: lastSaveTime,
              currentTab: currentTab,
              timestamp: Date.now()
            };
            sendResponse({ success: true, data: exportData });
          } catch (error) {
            console.error('Error exporting data:', error);
            sendResponse({ error: error.message });
          }
          break;
          
        case 'UPDATE_HARSHNESS':
          if (message.harshness && ['calm', 'normal', 'extreme'].includes(message.harshness)) {
            harshness = message.harshness;
            await StorageUtils.set('harshness', harshness);
            if (currentTab) {
              await checkHarshnessForTab(currentTab.id);
            }
            sendResponse({ success: true });
          } else {
            sendResponse({ error: 'Invalid harshness level' });
          }
          break;
          
        case 'UPDATE_DISTRACTING_SITES':
          if (Array.isArray(message.sites)) {
            customDistractingSites = message.sites.filter(site => 
              typeof site === 'string' && site.trim().length > 0 && ValidationUtils.isValidDomain(site)
            );
            await StorageUtils.set('customDistractingSites', customDistractingSites);
            if (currentTab) {
              await checkHarshnessForTab(currentTab.id);
            }
            sendResponse({ success: true });
          } else {
            sendResponse({ error: 'Invalid sites array' });
          }
          break;
          
        default:
          sendResponse({ error: 'Unknown message type' });
      }
    } catch (error) {
      PerformanceUtils.trackMessageOperation(false);
      PerformanceUtils.endTimer(startTime, 'messageHandler');
      console.error('Error handling message:', error);
      sendResponse({ error: error.message });
    }
    
    // Log performance metrics periodically
    if (PerformanceUtils.metrics.messageOperations % 10 === 0) {
      PerformanceUtils.logMetrics();
    }
  })();
  
  return true; // Keep message channel open for async response
});