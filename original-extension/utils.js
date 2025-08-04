// Centralized utilities for the drvyn extension
export const DateUtils = {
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

export const ValidationUtils = {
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
  
  // Enhanced security validation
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
  
  // Prevent XSS in error messages
  sanitizeErrorMessage(message) {
    if (typeof message !== 'string') return 'An error occurred';
    
    // Remove any HTML tags and dangerous characters
    return message
      .replace(/<[^>]*>/g, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+=/gi, '')
      .substring(0, 200); // Limit length
  },
  
  // Validate data before storage
  validateStorageData(data) {
    if (!data || typeof data !== 'object') return false;
    
    // Check for circular references
    try {
      JSON.stringify(data);
    } catch {
      return false;
    }
    
    return true;
  },
  
  // Detect data corruption
  detectDataCorruption(data) {
    if (!data) return true;
    
    try {
      // Check for invalid time values
      if (data.timeSpent && (typeof data.timeSpent !== 'number' || data.timeSpent < 0)) {
        return true;
      }
      
      // Check for invalid visit counts
      if (data.visits && (typeof data.visits !== 'number' || data.visits < 0)) {
        return true;
      }
      
      // Check for invalid titles
      if (data.title && typeof data.title !== 'string') {
        return true;
      }
      
      // Check for invalid categories
      if (data.category && !['work', 'distracting', 'shopping', 'unknown'].includes(data.category)) {
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error detecting data corruption:', error);
      return true;
    }
  },
  
  // Repair corrupted data
  repairData(data) {
    const repaired = {};
    
    try {
      // Repair time spent
      if (typeof data.timeSpent === 'number' && data.timeSpent >= 0) {
        repaired.timeSpent = data.timeSpent;
      } else {
        repaired.timeSpent = 0;
      }
      
      // Repair visits
      if (typeof data.visits === 'number' && data.visits >= 0) {
        repaired.visits = data.visits;
      } else {
        repaired.visits = 0;
      }
      
      // Repair title
      if (typeof data.title === 'string' && data.title.length > 0) {
        repaired.title = this.sanitizeHTML(data.title);
      } else {
        repaired.title = 'Unknown';
      }
      
      // Repair category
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

export const StorageUtils = {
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

export const ErrorUtils = {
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

export const MessageUtils = {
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

// Performance monitoring utilities
export const PerformanceUtils = {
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