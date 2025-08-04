// Improved content script for additional page interaction tracking
(async function() {
    'use strict';
    
    // Check if extension is available and context is valid
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
        console.log('Extension context not available, skipping content script');
        return;
    }
    
    // Define utilities directly in content script to avoid import issues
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
            const div = document.createElement('div');
            div.textContent = str;
            return div.innerHTML;
        },
        
        cleanDomain(domain) {
            return domain.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase().trim();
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
        async sendMessage(message, timeout = 5000) {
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
    
    let isActive = true;
    let lastActivity = Date.now();
    let reminderShown = false;
    let isInitialized = false;
    
    // Debounced activity tracking to prevent spam
    let activityTimeout;
    function trackActivity() {
        lastActivity = Date.now();
        
        // Debounce activity updates
        if (activityTimeout) {
            clearTimeout(activityTimeout);
        }
        activityTimeout = setTimeout(() => {
            if (!isActive) {
                isActive = true;
                sendMessage({
                    type: 'USER_ACTIVE',
                    url: window.location.href,
                    timestamp: lastActivity
                });
            }
        }, 1000);
    }
    
    // Events that indicate user activity
    const activityEvents = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    
    activityEvents.forEach(event => {
        document.addEventListener(event, trackActivity, { passive: true });
    });
    
    // Check for inactivity every 30 seconds
    setInterval(() => {
        const now = Date.now();
        if (now - lastActivity > 30000 && isActive) { // 30 seconds of inactivity
            isActive = false;
            sendMessage({
                type: 'USER_INACTIVE',
                url: window.location.href,
                timestamp: now
            });
        }
    }, 30000);
    
    // Track page visibility changes
    document.addEventListener('visibilitychange', () => {
        const message = {
            type: document.hidden ? 'PAGE_HIDDEN' : 'PAGE_VISIBLE',
            url: window.location.href,
            timestamp: Date.now()
        };
        
        sendMessage(message);
        
        // Reset reminder state when page becomes visible
        if (!document.hidden) {
            reminderShown = false;
        }
    });
    
    // Improved page content analysis with security
    function analyzePageContent() {
        try {
            // This could help improve categorization
            const indicators = {
                hasVideoPlayer: !!document.querySelector('video, [class*="video"], [id*="video"]'),
                hasSocialFeatures: !!(
                    document.querySelector('[class*="share"], [data-testid*="share"]') ||
                    document.querySelector('[class*="like"], [data-testid*="like"]') ||
                    document.querySelector('[class*="comment"], [data-testid*="comment"]') ||
                    document.querySelector('[class*="follow"], [data-testid*="follow"]')
                ),
                hasShoppingCart: !!(
                    document.querySelector('[class*="cart"], [id*="cart"]') ||
                    document.querySelector('[class*="checkout"], [id*="checkout"]') ||
                    document.querySelector('[class*="price"], [id*="price"]') ||
                    document.querySelector('[class*="buy"], [id*="buy"]')
                ),
                hasCodeElements: !!(
                    document.querySelector('pre, code, .highlight, .codehilite') ||
                    document.querySelector('[class*="code"], [id*="code"]') ||
                    document.querySelector('.language-, .hljs')
                ),
                hasProductivity: !!(
                    document.querySelector('[class*="task"], [class*="todo"]') ||
                    document.querySelector('[class*="calendar"], [class*="schedule"]') ||
                    document.querySelector('[class*="document"], [class*="editor"]')
                )
            };
            
            // Send analysis to background script with validation
            const message = {
                type: 'PAGE_ANALYSIS',
                url: ValidationUtils.sanitizeHTML(window.location.href),
                indicators: indicators,
                title: ValidationUtils.sanitizeHTML(document.title),
                timestamp: Date.now()
            };
            
            sendMessage(message);
        } catch (error) {
            console.error('Error analyzing page content:', error);
        }
    }
    
    // Analyze page content after it loads
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', analyzePageContent);
    } else {
        analyzePageContent();
    }
    
    // Improved focus reminder with better styling and UX
    function showFocusReminder() {
        // Don't show if already shown or page is hidden
        if (reminderShown || document.hidden) return;
        
        sendMessage({
            type: 'CHECK_FOCUS_STATUS'
        }, (response) => {
            // Check for runtime error
            if (chrome.runtime.lastError) {
                console.log('Extension context error:', chrome.runtime.lastError.message);
                return;
            }
            
            if (response && response.showReminder && !reminderShown) {
                reminderShown = true;
                
                // Check if reminder already exists
                if (document.getElementById('focus-reminder')) {
                    return;
                }
                
                // Create reminder with secure DOM manipulation
                const reminder = document.createElement('div');
                reminder.id = 'focus-reminder';
                
                // Create container div
                const container = document.createElement('div');
                container.style.cssText = `
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    background: linear-gradient(135deg, #ff4444, #cc3333);
                    color: white;
                    padding: 16px 20px;
                    border-radius: 12px;
                    box-shadow: 0 8px 24px rgba(0,0,0,0.3);
                    z-index: 999999;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    max-width: 320px;
                    animation: slideIn 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94);
                    backdrop-filter: blur(10px);
                `;
                
                // Create header
                const header = document.createElement('div');
                header.style.cssText = 'display: flex; align-items: center; margin-bottom: 8px;';
                
                const emoji = document.createElement('span');
                emoji.textContent = '🎯';
                emoji.style.cssText = 'font-size: 24px; margin-right: 8px;';
                
                const title = document.createElement('div');
                title.textContent = 'Stay Focused!';
                title.style.cssText = 'font-weight: 600; font-size: 16px;';
                
                header.appendChild(emoji);
                header.appendChild(title);
                
                // Create message
                const message = document.createElement('div');
                message.textContent = `You've spent ${response.totalDistractingTime || 0} minutes on distracting sites today. Time to refocus?`;
                message.style.cssText = 'font-size: 14px; line-height: 1.4; margin-bottom: 12px; opacity: 0.95;';
                
                // Create buttons container
                const buttonsContainer = document.createElement('div');
                buttonsContainer.style.cssText = 'display: flex; gap: 8px;';
                
                // Create dismiss button
                const dismissBtn = document.createElement('button');
                dismissBtn.id = 'dismiss-reminder';
                dismissBtn.textContent = 'Dismiss';
                dismissBtn.style.cssText = `
                    background: rgba(255, 255, 255, 0.2);
                    border: 1px solid rgba(255, 255, 255, 0.3);
                    color: white;
                    padding: 6px 12px;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 12px;
                    transition: all 0.2s;
                    flex: 1;
                `;
                
                // Create focus button
                const focusBtn = document.createElement('button');
                focusBtn.id = 'focus-now';
                focusBtn.textContent = 'Focus Now';
                focusBtn.style.cssText = `
                    background: rgba(255, 255, 255, 0.9);
                    border: none;
                    color: #333;
                    padding: 6px 12px;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: 600;
                    transition: all 0.2s;
                    flex: 1;
                `;
                
                buttonsContainer.appendChild(dismissBtn);
                buttonsContainer.appendChild(focusBtn);
                
                // Assemble the reminder
                container.appendChild(header);
                container.appendChild(message);
                container.appendChild(buttonsContainer);
                reminder.appendChild(container);
                
                // Add styles
                const style = document.createElement('style');
                style.textContent = `
                    @keyframes slideIn {
                        from { 
                            transform: translateX(100%) scale(0.8); 
                            opacity: 0; 
                        }
                        to { 
                            transform: translateX(0) scale(1); 
                            opacity: 1; 
                        }
                    }
                    @keyframes slideOut {
                        from { 
                            transform: translateX(0) scale(1); 
                            opacity: 1; 
                        }
                        to { 
                            transform: translateX(100%) scale(0.8); 
                            opacity: 0; 
                        }
                    }
                    #dismiss-reminder:hover {
                        background: rgba(255, 255, 255, 0.3) !important;
                    }
                    #focus-now:hover {
                        background: white !important;
                        transform: translateY(-1px);
                    }
                `;
                document.head.appendChild(style);
                
                document.body.appendChild(reminder);
                
                // Add click handlers
                dismissBtn.addEventListener('click', () => {
                    reminder.style.animation = 'slideOut 0.3s ease-in forwards';
                    setTimeout(() => {
                        if (reminder.parentElement) {
                            reminder.remove();
                        }
                    }, 300);
                });
                
                focusBtn.addEventListener('click', () => {
                    // Close current tab and open a focus-friendly page
                    window.location.href = 'https://drvyn.app/app';
                });
                
                // Auto-remove after 15 seconds
                setTimeout(() => {
                    if (reminder.parentElement) {
                        reminder.style.animation = 'slideOut 0.3s ease-in forwards';
                        setTimeout(() => {
                            if (reminder.parentElement) {
                                reminder.remove();
                            }
                        }, 300);
                    }
                    reminderShown = false;
                }, 15000);
            }
        });
    }
    
    // Check for focus reminders periodically (only in calm mode)
    let reminderInterval = setInterval(() => {
        if (!reminderShown) {
            showFocusReminder();
        }
    }, 60 * 1000); // Every 1 minute
    
    // Helper function to send messages with error handling
    function sendMessage(message, callback) {
        try {
            if (chrome.runtime && chrome.runtime.id) {
                chrome.runtime.sendMessage(message, (response) => {
                    if (chrome.runtime.lastError) {
                        console.error('Runtime error:', chrome.runtime.lastError.message);
                        if (callback) callback(null);
                    } else {
                        if (callback) callback(response);
                    }
                });
            } else {
                console.warn('Chrome runtime not available');
                if (callback) callback(null);
            }
        } catch (error) {
            console.error('Error sending message:', error);
            if (callback) callback(null);
        }
    }
    
    // Cleanup on page unload
    window.addEventListener('beforeunload', () => {
        if (reminderInterval) {
            clearInterval(reminderInterval);
            reminderInterval = null;
        }
        if (activityTimeout) {
            clearTimeout(activityTimeout);
            activityTimeout = null;
        }
    });
    
    // Also cleanup when page becomes hidden
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (reminderInterval) {
                clearInterval(reminderInterval);
                reminderInterval = null;
            }
        } else {
            // Restart interval when page becomes visible
            if (!reminderInterval) {
                reminderInterval = setInterval(() => {
                    if (!reminderShown) {
                        showFocusReminder();
                    }
                }, 60 * 1000);
            }
        }
    });
    
})();