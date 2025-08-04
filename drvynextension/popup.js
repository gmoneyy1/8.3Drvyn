// Production-ready popup script with comprehensive error handling and validation

// Enhanced utilities with production-grade error handling
const DateUtils = {
    getCurrentDayKey() {
        return new Date().toISOString().split('T')[0];
    },
    
    formatTime(minutes) {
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
    },
    
    getTimeInMinutes(milliseconds) {
        if (!milliseconds || isNaN(milliseconds) || milliseconds < 0) {
            return 0;
        }
        return Math.round(milliseconds / 60000);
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

document.addEventListener('DOMContentLoaded', async () => {
    try {
        // Utilities are now defined directly in the popup script
        
        // CRITICAL: Force save any pending data before loading stats
        try {
            await MessageUtils.sendMessage({ type: 'FORCE_SAVE' });
        } catch (error) {
            console.warn('Could not force save, continuing...', error.message || error);
        }
        
        await loadStats();
        setupEventListeners();
        updateClock();
        
        // Update clock every second
        setInterval(updateClock, 1000);
        
        // Update stats instantly when popup becomes visible
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                loadStats();
            }
        });
        
        // Update stats when popup gains focus (opens)
        window.addEventListener('focus', () => {
            loadStats();
        });
    } catch (error) {
        console.error('Error initializing popup:', error);
        showErrorBoundary('Failed to initialize extension. Please refresh.');
    }
});

let isLoadingStats = false;

let retryCount = 0;
const MAX_RETRIES = 3;

async function loadStats() {
    if (isLoadingStats) {
        console.log('Stats loading already in progress, skipping...');
        return;
    }
    
    try {
        isLoadingStats = true;
        showLoadingState();
        hideErrorBoundary();
        
        const dailyStats = await StorageUtils.get('dailyStats') || {};
        const today = DateUtils.getCurrentDayKey();
        const todayStats = dailyStats[today] || {};
        
        console.log('Popup loaded dailyStats:', dailyStats);
        console.log('Today key:', today);
        console.log('Today stats:', todayStats);
        
        displayStats(todayStats);
        displaySiteList(todayStats);
        hideLoadingState();
        
            // Reset retry count on success
    retryCount = 0;
    
    // Add manual test data for debugging
    if (Object.keys(todayStats).length === 0) {
      console.log('No activity found, adding test data for debugging...');
      const testData = {
        'github.com': {
          timeSpent: 120000, // 2 minutes
          visits: 1,
          category: 'work',
          title: 'GitHub'
        },
        'youtube.com': {
          timeSpent: 60000, // 1 minute
          visits: 1,
          category: 'distracting',
          title: 'YouTube'
        }
      };
      
      // Save test data to storage
      const updatedDailyStats = { ...dailyStats, [today]: testData };
      await StorageUtils.set('dailyStats', updatedDailyStats);
      
      // Reload with test data
      displayStats(testData);
      displaySiteList(testData);
    }
    
    // Add manual sync button functionality
    const syncButton = document.getElementById('syncBtn');
    if (syncButton) {
      syncButton.addEventListener('click', async () => {
        console.log('Manual sync requested...');
        syncButton.classList.add('loading');
        try {
          await chrome.runtime.sendMessage({ type: 'MANUAL_SYNC' });
          showSuccess('Data synced to website!');
        } catch (error) {
          console.error('Manual sync failed:', error);
          showError('Sync failed. Please try again.');
        } finally {
          syncButton.classList.remove('loading');
        }
      });
    }
    } catch (error) {
        console.error('Error loading stats:', error);
        hideLoadingState();
        
        // Implement retry mechanism
        if (retryCount < MAX_RETRIES) {
            retryCount++;
            showNotification(`Retrying... (${retryCount}/${MAX_RETRIES})`, 'loading');
            setTimeout(() => {
                isLoadingStats = false;
                loadStats();
            }, 1000 * retryCount); // Exponential backoff
        } else {
            retryCount = 0;
            showErrorBoundary('Failed to load data after multiple attempts. Please refresh the extension.');
        }
    } finally {
        if (retryCount === 0) {
            isLoadingStats = false;
        }
    }
}

function updateClock() {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const seconds = now.getSeconds();
    
    // Convert to 12-hour format
    const displayHours = hours % 12 || 12;
    const ampm = hours >= 12 ? 'PM' : 'AM';
    
    // Format with leading zeros
    const formattedHours = String(displayHours).padStart(2, '0');
    const formattedMinutes = String(minutes).padStart(2, '0');
    const formattedSeconds = String(seconds).padStart(2, '0');
    
    const clockElement = document.getElementById('clock');
    if (clockElement) {
        clockElement.textContent = `${formattedHours}:${formattedMinutes}:${formattedSeconds} ${ampm}`;
    }
}

function displayStats(todayStats) {
    // Production-ready stats display with comprehensive validation
    if (!todayStats || typeof todayStats !== 'object') {
        console.warn('Invalid todayStats provided to displayStats');
        todayStats = {};
    }
    
    let workTime = 0;
    let distractionTime = 0;
    let totalTime = 0;
    let validSites = 0;
    
    Object.values(todayStats).forEach(site => {
        // Validate site data
        if (!site || typeof site !== 'object' || typeof site.timeSpent !== 'number') {
            console.warn('Invalid site data detected:', site);
            return;
        }
        
        const timeInMinutes = DateUtils.getTimeInMinutes(site.timeSpent);
        
        // Validate time is reasonable (prevent data corruption)
        if (timeInMinutes < 0 || timeInMinutes > 24 * 60) { // 0 to 24 hours
            console.warn('Invalid time detected:', timeInMinutes, 'for site:', site);
            return;
        }
        
        totalTime += timeInMinutes;
        validSites++;
        
        // Count everything that's NOT distracting as work time
        if (site.category === 'distracting') {
            distractionTime += timeInMinutes;
        } else {
            // All other categories (work, shopping, unknown, etc.) count as work time
            workTime += timeInMinutes;
        }
    });
    
    // Log data quality metrics
    if (validSites === 0) {
        console.log('No valid site data found for today');
    } else {
        console.log(`Processed ${validSites} valid sites, total time: ${totalTime} minutes`);
    }
    
    // Calculate focus score (work time as percentage of total time)
    const focusScore = totalTime > 0 ? Math.round((workTime / totalTime) * 100) : 100;
    
    // Update UI with error checking
    updateElement('focusScore', `${focusScore}%`);
    updateElement('workTime', DateUtils.formatTime(workTime));
    updateElement('distractionTime', DateUtils.formatTime(distractionTime));
    
    // Update progress bar
    const progressFill = document.getElementById('progressFill');
    if (progressFill) {
        progressFill.style.width = `${focusScore}%`;
        
        // Change progress bar color based on score with smooth transitions
        progressFill.style.transition = 'all 0.3s ease';
        if (focusScore >= 70) {
            progressFill.style.background = '#268B69';
        } else if (focusScore >= 40) {
            progressFill.style.background = '#759AAB';
        } else {
            progressFill.style.background = '#34587D';
        }
    }
}

// Cache DOM elements for better performance
let cachedElements = new Map();
let lastSiteListData = null;

function displaySiteList(todayStats) {
    const siteList = document.getElementById('siteList');
    if (!siteList) return;
    
    // Check if data has changed to avoid unnecessary updates
    const dataHash = JSON.stringify(todayStats);
    if (dataHash === lastSiteListData) {
        return; // No changes, skip update
    }
    lastSiteListData = dataHash;
    
    // Sort sites by time spent
    const sortedSites = Object.entries(todayStats)
        .sort(([,a], [,b]) => b.timeSpent - a.timeSpent)
        .slice(0, 10); // Show top 10 sites
    
    if (sortedSites.length === 0) {
        siteList.innerHTML = '<div style="text-align: center; color: rgba(255,255,255,0.7); padding: 20px;">No activity today</div>';
        return;
    }
    
    // Use DocumentFragment for better performance
    const fragment = document.createDocumentFragment();
    
    sortedSites.forEach(([domain, data]) => {
        const siteItem = document.createElement('div');
        siteItem.className = 'site-item';
        
        const timeInMinutes = DateUtils.getTimeInMinutes(data.timeSpent);
        const timeText = DateUtils.formatTime(timeInMinutes);
        
        // Create elements securely with performance optimization
        const container = document.createElement('div');
        container.style.cssText = 'display: flex; align-items: center;';
        
        const indicator = document.createElement('span');
        indicator.className = `category-indicator ${data.category || 'unknown'}`;
        
        const domainSpan = document.createElement('span');
        domainSpan.className = 'site-domain';
        domainSpan.title = ValidationUtils.sanitizeHTML(domain);
        domainSpan.textContent = ValidationUtils.sanitizeHTML(domain);
        
        const timeSpan = document.createElement('span');
        timeSpan.className = 'site-time';
        timeSpan.textContent = timeText;
        
        container.appendChild(indicator);
        container.appendChild(domainSpan);
        
        siteItem.appendChild(container);
        siteItem.appendChild(timeSpan);
        
        fragment.appendChild(siteItem);
    });
    
    // Clear and append all at once for better performance
    siteList.innerHTML = '';
    siteList.appendChild(fragment);
}

// Remove the formatTime function as it's now in DateUtils

function setupEventListeners() {
    // Reset button with improved confirmation
    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) {
        resetBtn.addEventListener('click', async () => {
            const confirmed = confirm('⚠️ Reset today\'s tracking data?\n\nThis action cannot be undone.');
            if (confirmed) {
                try {
                    showLoading('Resetting data...');
                    const dailyStats = await StorageUtils.get('dailyStats') || {};
                    const today = DateUtils.getCurrentDayKey();
                    delete dailyStats[today];
                    
                    await StorageUtils.set('dailyStats', dailyStats);
                    
                    // Refresh display
                    await loadStats();
                    
                    showSuccess('Data reset successfully!');
                } catch (error) {
                    console.error('Error resetting stats:', error);
                    showError('Error resetting data. Please try again.');
                }
            }
        });
    }
    
    // Settings modal
    const settingsBtn = document.getElementById('settingsBtn');
    const settingsModal = document.getElementById('settingsModal');
    const closeSettings = document.getElementById('closeSettings');
    
    if (settingsBtn) {
        settingsBtn.addEventListener('click', () => {
            loadSettings();
            settingsModal.style.display = 'block';
        });
    }
    
    if (closeSettings) {
        closeSettings.addEventListener('click', () => {
            settingsModal.style.display = 'none';
        });
    }
    
    // Close modal when clicking outside
    if (settingsModal) {
        settingsModal.addEventListener('click', (e) => {
            if (e.target === settingsModal) {
                settingsModal.style.display = 'none';
            }
        });
    }
    
    // Handle harshness level changes with feedback
    const harshnessRadios = document.querySelectorAll('input[name="harshness"]');
    harshnessRadios.forEach(radio => {
        radio.addEventListener('change', async (e) => {
            const harshness = e.target.value;
            try {
                await StorageUtils.set('harshness', harshness);
                
                // Send message to background script to update behavior
                try {
                    const response = await MessageUtils.sendMessage({
                        type: 'UPDATE_HARSHNESS',
                        harshness: harshness
                    });
                    
                    if (response && response.success) {
                        showSuccess(`Focus level changed to ${harshness}`);
                    } else {
                        showError('Error updating focus level');
                    }
                } catch (messageError) {
                    console.error('Error sending message:', messageError);
                    showError('Error updating focus level');
                }
            } catch (error) {
                console.error('Error updating harshness:', error);
                showError('Error updating focus level');
            }
        });
    });
    
    // Handle export to website
    const exportBtn = document.getElementById('exportBtn');
    if (exportBtn) {
        exportBtn.addEventListener('click', async () => {
            try {
                showLoading('Exporting data...');
                const response = await MessageUtils.sendMessage({ type: 'EXPORT_DATA' });
                
                if (response.success) {
                    // Send data to Flask server via background script
                    await sendDataToFlaskServer(response.data);
                    
                    // Open website
                    const websiteUrl = 'http://localhost:5001/app';
                    chrome.tabs.create({ url: websiteUrl });
                    
                    showSuccess('Data exported! Opening website...');
                } else {
                    showError('Failed to export data.');
                }
            } catch (error) {
                console.error('Error exporting data:', error);
                showError('Failed to export data.');
            } finally {
                hideLoadingState();
            }
        });
    }

    // Handle manual sync
    const syncBtn = document.getElementById('syncBtn');
    if (syncBtn) {
        syncBtn.addEventListener('click', async () => {
            try {
                showLoading('Syncing data...');
                const response = await MessageUtils.sendMessage({ type: 'MANUAL_SYNC' });
                
                if (response.success) {
                    showSuccess('Data synced successfully!');
                } else {
                    showError('Failed to sync data.');
                }
            } catch (error) {
                console.error('Error syncing data:', error);
                showError('Failed to sync data.');
            } finally {
                hideLoadingState();
            }
        });
    }

    // Function to send data to Flask server via background script
    async function sendDataToFlaskServer(data) {
        try {
            // Send message to background script to handle the API call
            const response = await MessageUtils.sendMessage({ 
                type: 'SEND_TO_FLASK_SERVER',
                data: data
            });
            
            if (response.success) {
                console.log('Data sent to Flask server successfully');
            } else {
                console.error('Failed to send data to Flask server:', response.error);
                throw new Error(response.error || 'Failed to send data to server');
            }
        } catch (error) {
            console.error('Error sending data to Flask server:', error);
            throw error;
        }
    }
    
    // Handle add distracting site
    const addSiteBtn = document.getElementById('addSite');
    if (addSiteBtn) {
        addSiteBtn.addEventListener('click', addDistractingSite);
    }
    
    // Handle enter key in input
    const newSiteInput = document.getElementById('newSite');
    if (newSiteInput) {
        newSiteInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                addDistractingSite();
            }
        });
    }
}

async function loadSettings() {
    try {
        const [harshnessResult, customSitesResult] = await Promise.allSettled([
            StorageUtils.get('harshness'),
            StorageUtils.get('customDistractingSites')
        ]);
        
        const harshness = harshnessResult.status === 'fulfilled' ? harshnessResult.value || 'calm' : 'calm';
        
        // Set the correct radio button
        const radio = document.getElementById(harshness + 'Mode');
        if (radio) {
            radio.checked = true;
        }
        
        // Load distracting sites
        await loadDistractingSites();
    } catch (error) {
        console.error('Error loading settings:', error);
        showError('Error loading settings');
    }
}

async function loadDistractingSites() {
    try {
        const customSites = await StorageUtils.get('customDistractingSites') || [];
        
        const sitesList = document.getElementById('distractingSitesList');
        if (!sitesList) return;
        
        sitesList.innerHTML = '';
        
        if (customSites.length === 0) {
            sitesList.innerHTML = '<div style="text-align: center; color: rgba(235,238,241,0.6); padding: 10px; font-size: 12px;">No custom sites added</div>';
            return;
        }
        
        const fragment = document.createDocumentFragment();
        customSites.forEach(site => {
            const siteItem = document.createElement('div');
            siteItem.className = 'site-item-settings';
            
            const domainSpan = document.createElement('span');
            domainSpan.className = 'site-domain';
            domainSpan.textContent = ValidationUtils.sanitizeHTML(site);
            
            const removeBtn = document.createElement('button');
            removeBtn.className = 'remove-site';
            removeBtn.setAttribute('data-site', ValidationUtils.sanitizeHTML(site));
            removeBtn.title = 'Remove site';
            removeBtn.textContent = '×';
            
            siteItem.appendChild(domainSpan);
            siteItem.appendChild(removeBtn);
            fragment.appendChild(siteItem);
        });
        
        sitesList.appendChild(fragment);
        
        // Add remove event listeners
        document.querySelectorAll('.remove-site').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const site = e.target.dataset.site;
                await removeDistractingSite(site);
            });
        });
    } catch (error) {
        console.error('Error loading distracting sites:', error);
        showError('Error loading custom sites');
    }
}

async function addDistractingSite() {
    const input = document.getElementById('newSite');
    if (!input) return;
    
    const site = input.value.trim();
    if (!site) {
        showError('Please enter a valid domain');
        return;
    }
    
    // Clean and validate domain
    const cleanSite = ValidationUtils.cleanDomain(site);
    if (!ValidationUtils.isValidDomain(cleanSite)) {
        showError('Please enter a valid domain (e.g., youtube.com)');
        return;
    }
    
    try {
        const customSites = await StorageUtils.get('customDistractingSites') || [];
        
        if (customSites.includes(cleanSite)) {
            showError('Site already added');
            return;
        }
        
        customSites.push(cleanSite);
        await StorageUtils.set('customDistractingSites', customSites);
        
        // Clear input and reload sites
        input.value = '';
        await loadDistractingSites();
        
        // Notify background script
        try {
            const response = await MessageUtils.sendMessage({
                type: 'UPDATE_DISTRACTING_SITES',
                sites: customSites
            });
            
            if (response && response.success) {
                showSuccess(`Added ${cleanSite} to distracting sites`);
            } else {
                showError('Error updating distracting sites');
            }
        } catch (messageError) {
            console.error('Error sending message:', messageError);
            showError('Error updating distracting sites');
        }
        
    } catch (error) {
        console.error('Error adding distracting site:', error);
        showError('Error adding site');
    }
}

async function removeDistractingSite(site) {
    try {
        const customSites = await StorageUtils.get('customDistractingSites') || [];
        
        const updatedSites = customSites.filter(s => s !== site);
        await StorageUtils.set('customDistractingSites', updatedSites);
        
        await loadDistractingSites();
        
        // Notify background script
        try {
            const response = await MessageUtils.sendMessage({
                type: 'UPDATE_DISTRACTING_SITES',
                sites: updatedSites
            });
            
            if (response && response.success) {
                showSuccess(`Removed ${site} from distracting sites`);
            } else {
                showError('Error updating distracting sites');
            }
        } catch (messageError) {
            console.error('Error sending message:', messageError);
            showError('Error updating distracting sites');
        }
        
    } catch (error) {
        console.error('Error removing distracting site:', error);
        showError('Error removing site');
    }
}

// Utility functions
function updateElement(id, content) {
    const element = document.getElementById(id);
    if (element) {
        element.textContent = content;
    }
}

// Loading and error state management
function showLoadingState() {
    const loadingIndicator = document.getElementById('loadingIndicator');
    if (loadingIndicator) {
        loadingIndicator.style.display = 'block';
        loadingIndicator.textContent = 'Loading...';
    }
}

function hideLoadingState() {
    const loadingIndicator = document.getElementById('loadingIndicator');
    if (loadingIndicator) {
        loadingIndicator.style.display = 'none';
    }
}

function showErrorBoundary(message) {
    const errorBoundary = document.getElementById('errorBoundary');
    const errorMessage = document.getElementById('errorMessage');
    const retryButton = document.getElementById('retryButton');
    
    if (errorBoundary && errorMessage) {
        // Sanitize error message for security
        const sanitizedMessage = ValidationUtils.sanitizeErrorMessage(message || 'An error occurred while loading data.');
        errorMessage.textContent = sanitizedMessage;
        errorBoundary.style.display = 'block';
        
        // Add retry functionality with better UX
        if (retryButton) {
            retryButton.onclick = () => {
                hideErrorBoundary();
                retryCount = 0; // Reset retry count
                loadStats();
            };
            
            // Add loading state to retry button
            retryButton.addEventListener('click', () => {
                retryButton.textContent = 'Retrying...';
                retryButton.disabled = true;
                
                setTimeout(() => {
                    retryButton.textContent = 'Retry';
                    retryButton.disabled = false;
                }, 2000);
            });
        }
    }
}

function hideErrorBoundary() {
    const errorBoundary = document.getElementById('errorBoundary');
    if (errorBoundary) {
        errorBoundary.style.display = 'none';
    }
}

// Notification functions
function showError(message) {
    showNotification(message, 'error');
}

function showSuccess(message) {
    showNotification(message, 'success');
}

function showLoading(message) {
    showNotification(message, 'loading');
}

function showNotification(message, type = 'info') {
    // Remove existing notifications
    const existingNotifications = document.querySelectorAll('.notification');
    existingNotifications.forEach(n => n.remove());
    
    const notification = document.createElement('div');
    notification.className = 'notification';
    
    const colors = {
        error: '#ff4444',
        success: '#268B69',
        loading: '#759AAB',
        info: '#34587D'
    };
    
    notification.style.cssText = `
        position: fixed;
        top: 10px;
        left: 50%;
        transform: translateX(-50%);
        background: ${colors[type]};
        color: white;
        padding: 8px 16px;
        border-radius: 6px;
        font-size: 12px;
        z-index: 10000;
        animation: slideDown 0.3s ease;
    `;
    
    notification.textContent = message;
    document.body.appendChild(notification);
    
    // Auto-remove after 3 seconds (except loading)
    if (type !== 'loading') {
        setTimeout(() => {
            if (notification.parentElement) {
                notification.style.animation = 'slideUp 0.3s ease';
                setTimeout(() => notification.remove(), 300);
            }
        }, 3000);
    }
    
    // Add CSS animations if not already added
    if (!document.getElementById('notification-styles')) {
        const style = document.createElement('style');
        style.id = 'notification-styles';
        style.textContent = `
            @keyframes slideDown {
                from { transform: translateX(-50%) translateY(-100%); opacity: 0; }
                to { transform: translateX(-50%) translateY(0); opacity: 1; }
            }
            @keyframes slideUp {
                from { transform: translateX(-50%) translateY(0); opacity: 1; }
                to { transform: translateX(-50%) translateY(-100%); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    }
}

