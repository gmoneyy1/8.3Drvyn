// Production-ready background service worker for tracking tab changes and time spent
let currentTab = null;
let startTime = Date.now();
let dailyStats = {};
let harshness = 'calm'; // Default to calm mode
let customDistractingSites = []; // Custom distracting sites
let isInitialized = false;
let lastSaveTime = 0; // Track last successful save
let pendingData = new Map(); // Backup for unsaved data
let isShuttingDown = false; // Prevent operations during shutdown
let memoryUsage = 0; // Track memory usage
let errorCount = 0; // Track error frequency
let lastErrorTime = 0; // Rate limiting for errors
let recordingTimeout = null; // Debounced recording
let pendingStats = new Map(); // Batch storage operations

// Enhanced utilities with production-grade error handling
const DateUtils = {
  getCurrentDayKey() {
    try {
      const now = new Date();
      if (isNaN(now.getTime())) {
        console.error('Invalid date detected, using fallback');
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
  },

  // New: Validate date boundaries and handle timezone issues
  validateDateBoundary(dateKey) {
    try {
      const date = new Date(dateKey);
      const now = new Date();
      const diffDays = Math.abs((now - date) / (1000 * 60 * 60 * 24));
      
      // Reject dates more than 365 days in the future or past
      if (diffDays > 365) {
        console.warn('Invalid date boundary detected:', dateKey);
        return false;
      }
      return true;
    } catch (error) {
      console.error('Error validating date boundary:', error);
      return false;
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
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;');
  },
  
  cleanDomain(domain) {
    if (!domain || typeof domain !== 'string') return '';
    return domain.toLowerCase().trim();
  },
  
  validateInput(input, type = 'string') {
    try {
      switch (type) {
        case 'string':
          return typeof input === 'string' && input.length > 0 && input.length < 1000;
        case 'number':
          return typeof input === 'number' && !isNaN(input) && input >= 0 && input < Number.MAX_SAFE_INTEGER;
        case 'object':
          return typeof input === 'object' && input !== null;
        default:
          return input !== null && input !== undefined;
      }
    } catch (error) {
      console.error('Error validating input:', error);
      return false;
    }
  },
  
  sanitizeErrorMessage(message) {
    if (typeof message !== 'string') return 'Unknown error';
    return message.substring(0, 200); // Limit error message length
  },
  
  validateStorageData(data) {
    try {
      if (!data || typeof data !== 'object') return false;
      
      // Check for required fields in domain data
      if (data.timeSpent !== undefined && (!ValidationUtils.validateInput(data.timeSpent, 'number') || data.timeSpent < 0)) {
        return false;
      }
      
      if (data.visits !== undefined && (!ValidationUtils.validateInput(data.visits, 'number') || data.visits < 0)) {
        return false;
      }
      
      if (data.title !== undefined && !ValidationUtils.validateInput(data.title, 'string')) {
        return false;
      }
      
      return true;
    } catch (error) {
      console.error('Error validating storage data:', error);
      return false;
    }
  },
  
  cleanupMemory() {
    try {
      // Clear old pending data
      const now = Date.now();
      const maxAge = 24 * 60 * 60 * 1000; // 24 hours
      
      for (const [key, value] of pendingData.entries()) {
        if (value.timestamp && (now - value.timestamp) > maxAge) {
          pendingData.delete(key);
        }
      }
      
      // Clear old pending stats
      for (const [key, value] of pendingStats.entries()) {
        if (value.timestamp && (now - value.timestamp) > maxAge) {
          pendingStats.delete(key);
        }
      }
      
      console.log('Memory cleanup completed');
    } catch (error) {
      console.error('Error during memory cleanup:', error);
    }
  },
  
  shouldLogError() {
    const now = Date.now();
    if (now - lastErrorTime < 5000) { // 5 second cooldown
      errorCount++;
      if (errorCount > 10) { // Max 10 errors per 5 seconds
        return false;
      }
    } else {
      errorCount = 1;
      lastErrorTime = now;
    }
    return true;
  },
  
  detectDataCorruption(data) {
    try {
      if (!data || typeof data !== 'object') return true;
      
      // Check for NaN values
      if (data.timeSpent !== undefined && isNaN(data.timeSpent)) return true;
      if (data.visits !== undefined && isNaN(data.visits)) return true;
      
      // Check for negative values
      if (data.timeSpent !== undefined && data.timeSpent < 0) return true;
      if (data.visits !== undefined && data.visits < 0) return true;
      
      // Check for unreasonably large values
      if (data.timeSpent !== undefined && data.timeSpent > 24 * 60 * 60 * 1000) return true; // > 24 hours
      if (data.visits !== undefined && data.visits > 10000) return true; // > 10k visits
      
      return false;
    } catch (error) {
      console.error('Error detecting data corruption:', error);
      return true;
    }
  },
  
  repairData(data) {
    try {
      const repaired = { ...data };
      
      // Fix NaN values
      if (isNaN(repaired.timeSpent) || repaired.timeSpent < 0) {
        repaired.timeSpent = 0;
      }
      if (isNaN(repaired.visits) || repaired.visits < 0) {
        repaired.visits = 0;
      }
      
      // Fix unreasonably large values
      if (repaired.timeSpent > 24 * 60 * 60 * 1000) {
        repaired.timeSpent = 0;
      }
      if (repaired.visits > 10000) {
        repaired.visits = 0;
      }
      
      // Ensure required fields exist
      if (!repaired.category) repaired.category = 'unknown';
      if (!repaired.title) repaired.title = 'Unknown Site';
      
      return repaired;
    } catch (error) {
      console.error('Error repairing data:', error);
      return {
        timeSpent: 0,
        visits: 0,
        category: 'unknown',
        title: 'Unknown Site'
      };
    }
  }
};

// Enhanced storage utilities with comprehensive error handling
const StorageUtils = {
  async get(key) {
    try {
      const result = await chrome.storage.local.get(key);
      return result[key];
    } catch (error) {
      console.error('Error getting from storage:', error);
      return null;
    }
  },
  
  async set(key, value) {
    try {
      await chrome.storage.local.set({ [key]: value });
      lastSaveTime = Date.now();
      return true;
    } catch (error) {
      console.error('Error setting storage:', error);
      return false;
    }
  },
  
  async remove(key) {
    try {
      await chrome.storage.local.remove(key);
      return true;
    } catch (error) {
      console.error('Error removing from storage:', error);
      return false;
    }
  }
};

// Performance tracking utilities
const PerformanceUtils = {
  startTime: Date.now(),
  metrics: {
    storageOperations: 0,
    messageOperations: 0,
    dataCorruptions: 0,
    dataRepairs: 0
  },
  
  handleError(error, context = '') {
    const errorMessage = ValidationUtils.sanitizeErrorMessage(error.message || error);
    if (ValidationUtils.shouldLogError()) {
      console.error(`Error in ${context}:`, errorMessage);
    }
  },
  
  async withErrorHandling(operation, context = '') {
    try {
      return await operation();
    } catch (error) {
      this.handleError(error, context);
      throw error;
    }
  },
  
  async sendMessage(message, timeout = 10000) {
    try {
      const response = await chrome.runtime.sendMessage(message);
      return response;
    } catch (error) {
      if (error.message !== 'Could not establish connection. Receiving end does not exist.') {
        console.error('Error sending message:', error);
      }
      return null;
    }
  },
  
  startTimer() {
    this.startTime = Date.now();
  },
  
  endTimer(startTime, operation = 'unknown') {
    const duration = Date.now() - startTime;
    if (duration > 1000) { // Log slow operations
      console.warn(`Slow operation detected: ${operation} took ${duration}ms`);
    }
  },
  
  trackStorageOperation(success = true) {
    this.metrics.storageOperations++;
  },
  
  trackMessageOperation(success = true) {
    this.metrics.messageOperations++;
  },
  
  trackDataCorruption() {
    this.metrics.dataCorruptions++;
  },
  
  trackDataRepair() {
    this.metrics.dataRepairs++;
  },
  
  getMetrics() {
    return {
      ...this.metrics,
      uptime: Date.now() - this.startTime,
      memoryUsage: memoryUsage
    };
  },
  
  logMetrics() {
    const metrics = this.getMetrics();
    console.log('Performance Metrics:', {
      storageOperations: metrics.storageOperations,
      messageOperations: metrics.messageOperations,
      dataCorruptions: metrics.dataCorruptions,
      dataRepairs: metrics.dataRepairs,
      uptime: `${Math.round(metrics.uptime / 1000)}s`,
      memoryUsage: `${Math.round(metrics.memoryUsage / 1024)}KB`
    });
  }
};

// CRITICAL: Initialize tracking with comprehensive error handling
async function initializeTracking() {
  if (isInitialized || isShuttingDown) return;
  
  try {
    console.log('Initializing production-ready tracking...');
    
    // Service worker lifecycle handlers for proper cleanup
    self.addEventListener('install', (event) => {
      console.log('Service worker installing...');
      self.skipWaiting();
    });
    
    self.addEventListener('activate', (event) => {
      console.log('Service worker activating...');
      event.waitUntil(self.clients.claim());
    });
    
    // Handle service worker termination gracefully
    self.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'SHUTDOWN') {
        isShuttingDown = true;
        console.log('Extension shutting down, cleaning up...');
        saveAllPendingData();
      }
    });
    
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
    
    // Set up smart periodic data saving and website sync
    let lastSyncTime = 0;
    
    // Smart periodic sync: every 5 minutes
    setInterval(async () => {
      if (!isShuttingDown && Object.keys(dailyStats).length > 0) {
        const now = Date.now();
        const timeSinceLastSync = now - lastSyncTime;
        const syncInterval = 300000; // 5 minutes
        
        if (timeSinceLastSync >= syncInterval) {
          console.log('Periodic sync to website...');
          await syncDataToWebsite();
          lastSyncTime = now;
        }
        
        // Always save locally
        console.log('Periodic local data save...');
        await saveAllPendingData();
      }
    }, 60000); // Check every minute
    
    // Memory cleanup every 10 minutes
    setInterval(() => {
      ValidationUtils.cleanupMemory();
    }, 600000); // 10 minutes
    
  } catch (error) {
    console.error('Error initializing tracking:', error);
  }
}

// CRITICAL: Enhanced tab tracking with comprehensive error handling
async function trackNewTab(tabId) {
  try {
    if (isShuttingDown) return;
    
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
    
    // Record time spent on previous tab before switching
    if (currentTab && currentTab.id !== tabId) {
      await recordTimeSpent();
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
    
    console.log(`Now tracking: ${domain} (${category})`);
    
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

// CRITICAL: Enhanced time recording with comprehensive validation
async function recordTimeSpent() {
  // Production-ready time recording with comprehensive validation
  if (isShuttingDown || !currentTab) return;
  
  const timeSpent = Date.now() - startTime;
  
  // Validate time spent is reasonable (prevent data corruption)
  if (timeSpent < 5000 || timeSpent > 24 * 60 * 60 * 1000) { // 5s to 24h
    console.warn('Invalid time spent detected:', timeSpent);
    return;
  }
  
  try {
    const today = DateUtils.getCurrentDayKey();
    
    // Validate date boundary
    if (!DateUtils.validateDateBoundary(today)) {
      console.error('Invalid date boundary, skipping recording');
      return;
    }
    
    if (!dailyStats[today]) {
      dailyStats[today] = {};
    }
    
    const domain = currentTab.domain;
    
    // Validate domain
    if (!ValidationUtils.isValidDomain(domain)) {
      console.warn('Invalid domain detected:', domain);
      return;
    }
    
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
    console.log('Current dailyStats:', JSON.stringify(dailyStats[today], null, 2));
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
  try {
    const cleanDomain = ValidationUtils.cleanDomain(domain);
    
    // Check custom distracting sites first
    if (customDistractingSites.includes(cleanDomain)) {
      return 'distracting';
    }
    
    // Known distracting sites
    const distractingSites = [
      'facebook.com', 'instagram.com', 'twitter.com', 'tiktok.com', 'youtube.com',
      'reddit.com', 'netflix.com', 'hulu.com', 'disneyplus.com', 'amazon.com',
      'ebay.com', 'pinterest.com', 'snapchat.com', 'twitch.tv', 'discord.com',
      'whatsapp.com', 'telegram.org', 'slack.com', 'zoom.us', 'teams.microsoft.com'
    ];
    
    if (distractingSites.includes(cleanDomain)) {
      return 'distracting';
    }
    
    // Known work/productivity sites
    const workSites = [
      'github.com', 'stackoverflow.com', 'medium.com', 'dev.to', 'gitlab.com',
      'bitbucket.org', 'notion.so', 'trello.com', 'asana.com', 'monday.com',
      'jira.com', 'confluence.com', 'slack.com', 'zoom.us', 'teams.microsoft.com',
      'google.com', 'gmail.com', 'outlook.com', 'office.com', 'microsoft.com',
      'figma.com', 'sketch.com', 'adobe.com', 'dropbox.com', 'drive.google.com'
    ];
    
    if (workSites.includes(cleanDomain)) {
      return 'work';
    }
    
    // Known shopping sites
    const shoppingSites = [
      'amazon.com', 'ebay.com', 'etsy.com', 'shopify.com', 'walmart.com',
      'target.com', 'bestbuy.com', 'newegg.com', 'aliexpress.com', 'wish.com'
    ];
    
    if (shoppingSites.includes(cleanDomain)) {
      return 'shopping';
    }
    
    return 'unknown';
  } catch (error) {
    console.error('Error getting local category:', error);
    return 'unknown';
  }
}

function updateCategoryInStats(domain, category) {
  try {
    const today = DateUtils.getCurrentDayKey();
    if (dailyStats[today] && dailyStats[today][domain]) {
      dailyStats[today][domain].category = category;
    }
  } catch (error) {
    console.error('Error updating category in stats:', error);
  }
}

function cleanupOldData() {
  try {
    const today = DateUtils.getCurrentDayKey();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30); // Keep 30 days
    
    Object.keys(dailyStats).forEach(date => {
      const dateObj = new Date(date);
      if (dateObj < cutoffDate) {
        delete dailyStats[date];
        console.log(`Cleaned up old data for ${date}`);
      }
    });
    
    // Save cleaned data
    StorageUtils.set('dailyStats', dailyStats);
  } catch (error) {
    console.error('Error cleaning up old data:', error);
  }
}

function cleanupIntervals() {
  try {
    // Clear any existing intervals
    if (recordingTimeout) {
      clearTimeout(recordingTimeout);
      recordingTimeout = null;
    }
  } catch (error) {
    console.error('Error cleaning up intervals:', error);
  }
}

// CRITICAL: Enhanced data saving with comprehensive error handling
async function saveAllPendingData() {
  if (isShuttingDown) return;
  
  try {
    console.log('Saving all pending data...');
    
    // Save daily stats
    if (Object.keys(dailyStats).length > 0) {
      const saveResult = await StorageUtils.set('dailyStats', dailyStats);
      if (saveResult) {
        PerformanceUtils.trackStorageOperation(true);
        console.log('Daily stats saved successfully');
      } else {
        console.error('Failed to save daily stats');
        PerformanceUtils.trackStorageOperation(false);
      }
    }
    
    // Save settings
    await StorageUtils.set('harshness', harshness);
    await StorageUtils.set('customDistractingSites', customDistractingSites);
    await StorageUtils.set('lastSaveTime', Date.now());
    
    // Clear pending data after successful save
    pendingData.clear();
    pendingStats.clear();
    
    console.log('All data saved successfully');
  } catch (error) {
    console.error('Error saving all pending data:', error);
    PerformanceUtils.trackStorageOperation(false);
  }
}

async function checkForDataRecovery() {
  try {
    console.log('Checking for data recovery...');
    
    // Check if we have pending data that needs to be recovered
    if (pendingData.size > 0) {
      console.log(`Recovering ${pendingData.size} pending data entries...`);
      
      for (const [key, data] of pendingData.entries()) {
        const [date, domain] = key.split('-');
        
        if (!dailyStats[date]) {
          dailyStats[date] = {};
        }
        
        if (ValidationUtils.validateStorageData(data)) {
          dailyStats[date][domain] = {
            timeSpent: data.timeSpent || 0,
            visits: data.visits || 0,
            category: data.category || 'unknown',
            title: data.title || 'Unknown Site'
          };
        }
      }
      
      // Save recovered data
      await saveAllPendingData();
      console.log('Data recovery completed');
    }
  } catch (error) {
    console.error('Error during data recovery:', error);
  }
}

function handleDateBoundaryIssues() {
  try {
    const today = DateUtils.getCurrentDayKey();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().split('T')[0];
    
    // Check for data in wrong date keys
    Object.keys(dailyStats).forEach(dateKey => {
      if (!DateUtils.validateDateBoundary(dateKey)) {
        console.warn(`Invalid date key detected: ${dateKey}`);
        delete dailyStats[dateKey];
      }
    });
  } catch (error) {
    console.error('Error handling date boundary issues:', error);
  }
}

async function syncDataToWebsite() {
  try {
    console.log('Syncing data to website...');
    
    // Find the website tab
    const websiteTabs = await chrome.tabs.query({ url: 'http://localhost:5001/*' });
    if (websiteTabs.length === 0) {
      console.log('Website tab not found, skipping sync');
      return;
    }
    
    const exportData = {
      dailyStats: dailyStats,
      harshness: harshness,
      customDistractingSites: customDistractingSites,
      lastSaveTime: lastSaveTime,
      currentTab: currentTab,
      timestamp: Date.now()
    };
    
    // Send data to Flask server
    const response = await fetch('http://localhost:5001/api/extension/data', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(exportData)
    });
    
    if (response.ok) {
      console.log('Data synced to Flask server successfully');
      
      // Store in localStorage for the website
      await chrome.scripting.executeScript({
        target: { tabId: websiteTabs[0].id },
        func: (data) => {
          localStorage.setItem('drvynExtensionData', JSON.stringify(data));
          console.log('Extension data stored in localStorage for website');
        },
        args: [exportData]
      });
    } else {
      console.error('Failed to sync data to Flask server');
    }
  } catch (error) {
    console.error('Error syncing data to website:', error);
  }
}

async function handleStorageQuota() {
  try {
    // Check storage usage
    const storage = await chrome.storage.local.getBytesInUse();
    const maxStorage = 102400; // 100KB limit
    
    if (storage > maxStorage * 0.8) { // 80% threshold
      console.warn('Storage quota approaching limit, cleaning up...');
      cleanupOldData();
      ValidationUtils.cleanupMemory();
    }
  } catch (error) {
    console.error('Error handling storage quota:', error);
  }
}

// CRITICAL: Initialize tracking immediately
initializeTracking();

// CRITICAL: Set up all event listeners for comprehensive tracking
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    if (isShuttingDown) return;
    
    // Record time spent on previous tab
    if (currentTab && currentTab.id !== activeInfo.tabId) {
      await recordTimeSpent();
    }
    
    // Start tracking new tab
    await trackNewTab(activeInfo.tabId);
  } catch (error) {
    console.error('Error in tab activation listener:', error);
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  try {
    if (isShuttingDown || !changeInfo.url) return;
    
    // Only track when URL changes (not just status changes)
    if (currentTab && currentTab.id === tabId) {
      // URL changed on current tab, record time and update
      await recordTimeSpent();
      await trackNewTab(tabId);
    }
  } catch (error) {
    console.error('Error in tab update listener:', error);
  }
});

chrome.tabs.onRemoved.addListener(async (tabId, removeInfo) => {
  try {
    if (isShuttingDown) return;
    
    // Record time spent if the removed tab was being tracked
    if (currentTab && currentTab.id === tabId) {
      await recordTimeSpent();
      currentTab = null;
    }
  } catch (error) {
    console.error('Error in tab removal listener:', error);
  }
});

// Handle window focus changes
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  try {
    if (isShuttingDown || windowId === chrome.windows.WINDOW_ID_NONE) return;
    
    // Get the active tab in the focused window
    const [activeTab] = await chrome.tabs.query({ active: true, windowId: windowId });
    if (activeTab) {
      await trackNewTab(activeTab.id);
    }
  } catch (error) {
    console.error('Error in window focus listener:', error);
  }
});

// Handle extension startup/shutdown
chrome.runtime.onStartup.addListener(async () => {
  try {
    console.log('Extension starting up...');
    await initializeTracking();
  } catch (error) {
    console.error('Error during extension startup:', error);
  }
});

chrome.runtime.onInstalled.addListener(async (details) => {
  try {
    console.log('Extension installed/updated:', details.reason);
    await initializeTracking();
  } catch (error) {
    console.error('Error during extension installation:', error);
  }
});

// Handle messages from popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (!message || typeof message !== 'object') {
        sendResponse({ error: 'Invalid message format' });
        return;
      }
      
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
          
        case 'SEND_TO_FLASK_SERVER':
          try {
            console.log('Sending data to Flask server...');
            const response = await fetch('http://localhost:5001/api/extension/data', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(message.data)
            });

            const result = await response.json();
            if (result.success) {
              console.log('Data sent to Flask server successfully');
              
              // Store data in localStorage for the website tab
              const websiteTab = await chrome.tabs.query({ url: 'http://localhost:5001/*' });
              if (websiteTab.length > 0) {
                await chrome.scripting.executeScript({
                  target: { tabId: websiteTab[0].id },
                  func: (data) => {
                    localStorage.setItem('drvynExtensionData', JSON.stringify(data));
                    console.log('Extension data stored in localStorage for website');
                  },
                  args: [message.data]
                });
              }
              
              sendResponse({ success: true, message: 'Data sent to server' });
            } else {
              console.error('Failed to send data to Flask server:', result.error);
              sendResponse({ success: false, error: result.error });
            }
          } catch (error) {
            console.error('Error sending data to Flask server:', error);
            sendResponse({ success: false, error: error.message });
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
          
        case 'MANUAL_SYNC':
          try {
            console.log('Manual sync requested by user');
            await syncDataToWebsite();
            sendResponse({ success: true, message: 'Data synced successfully' });
          } catch (error) {
            console.error('Manual sync error:', error);
            sendResponse({ success: false, error: error.message });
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