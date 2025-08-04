// World-Class Extension Integration with Enhanced UX
class ExtensionIntegration {
    constructor() {
        this.isLoading = false;
        this.retryCount = 0;
        this.maxRetries = 3;
        this.init();
    }

    init() {
        // Check for extension data on page load
        this.checkForExtensionData();
        
        // Set up periodic checks for new data
        setInterval(() => {
            this.checkForExtensionData();
        }, 30000); // Check every 30 seconds
        
        // Add error boundary
        window.addEventListener('error', (e) => {
            console.error('Extension integration error:', e);
            this.showError('An unexpected error occurred. Please refresh the page.');
        });
    }

    async checkForExtensionData() {
        if (this.isLoading) return;
        
        try {
            this.isLoading = true;
            const data = localStorage.getItem('drvynExtensionData');
            
            if (data) {
                console.log('Extension data found in localStorage');
                const parsedData = JSON.parse(data);
                
                // Send data to server
                await this.sendDataToServer(parsedData);
                
                // Remove from localStorage to prevent duplicate processing
                localStorage.removeItem('drvynExtensionData');
                
                // Update UI with fresh data
                await this.updateUIWithExtensionData();
            }
        } catch (error) {
            console.error('Error checking for extension data:', error);
            this.handleError(error);
        } finally {
            this.isLoading = false;
        }
    }

    async sendDataToServer(data) {
        try {
            const response = await fetch('/api/extension/data', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data)
            });

            if (!response.ok) {
                throw new Error(`Server responded with ${response.status}`);
            }

            const result = await response.json();
            if (result.success) {
                console.log('Data sent to server successfully');
                this.showSuccess('Data synced successfully!');
            } else {
                throw new Error(result.error || 'Failed to sync data');
            }
        } catch (error) {
            console.error('Error sending data to server:', error);
            throw error;
        }
    }

    async updateUIWithExtensionData() {
        try {
            // Show loading state
            this.showLoading('Updating analytics...');
            
            // Fetch fresh analytics data
            const response = await fetch('/api/extension/analytics');
            if (!response.ok) {
                throw new Error(`Failed to fetch analytics: ${response.status}`);
            }
            
            const analytics = await response.json();
            
            // Update analytics display
            this.displayAnalytics(analytics);
            
            // Update settings UI
            await this.updateSettingsUI();
            
            // Hide loading state
            this.hideLoading();
            
            console.log('UI updated with extension data');
        } catch (error) {
            console.error('Error updating UI:', error);
            this.handleError(error);
        }
    }

    displayAnalytics(analytics) {
        const analyticsPage = document.querySelector('#analytics');
        if (!analyticsPage) return;

        // Remove existing extension analytics
        const existingAnalytics = analyticsPage.querySelector('.extension-analytics');
        if (existingAnalytics) {
            existingAnalytics.remove();
        }

        // Hide extension notice
        const notice = analyticsPage.querySelector('.extension-notice');
        if (notice) {
            notice.style.display = 'none';
        }

        // Create and append new analytics section
        const section = this.createAnalyticsSection(analytics);
        analyticsPage.appendChild(section);

        // Animate the new content
        this.animateIn(section);
    }

    createAnalyticsSection(analytics) {
        const section = document.createElement('div');
        section.className = 'extension-analytics';
        section.innerHTML = `
            <div class="analytics-header">
                <h1>Focus Analytics</h1>
            </div>
            
            <div class="analytics-overview">
                <div class="overview-grid">
                    <div class="overview-card primary">
                        <div class="card-icon">🎯</div>
                        <div class="card-content">
                            <div class="card-title">Focus Score</div>
                            <div class="card-value" id="focusScore">${analytics.focusScore}%</div>
                            <div class="card-subtitle">% of time on productive sites</div>
                        </div>
                    </div>
                    
                    <div class="overview-card">
                        <div class="card-icon">⏰</div>
                        <div class="card-content">
                            <div class="card-title">Total Time</div>
                            <div class="card-value" id="totalTime">${this.formatTime(analytics.totalTime)}</div>
                            <div class="card-subtitle">Today's browsing time</div>
                        </div>
                    </div>
                    
                    <div class="overview-card">
                        <div class="card-icon">⚠️</div>
                        <div class="card-content">
                            <div class="card-title">Distracting Time</div>
                            <div class="card-value" id="distractingTime">${this.formatTime(analytics.distractingTime)}</div>
                            <div class="card-subtitle">Time on distracting sites</div>
                        </div>
                    </div>
                    
                    <div class="overview-card">
                        <div class="card-icon">🛡️</div>
                        <div class="card-content">
                            <div class="card-title">Focus Level</div>
                            <div class="card-value" id="focusLevel">Gentle Reminders</div>
                            <div class="card-subtitle">Current intervention mode</div>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="analytics-details">
                <div class="details-section">
                    <h3>Site Breakdown</h3>
                    <p class="section-subtitle">Your browsing activity today</p>
                    <div class="site-list" id="siteBreakdown">
                        ${this.createSiteBreakdown(analytics.dailyStats)}
                    </div>
                </div>
            </div>
        `;

        return section;
    }

    createSiteBreakdown(dailyStats) {
        if (!dailyStats || Object.keys(dailyStats).length === 0) {
            return '<div class="no-sites">No activity recorded today</div>';
        }

        const today = new Date().toISOString().split('T')[0];
        const todayStats = dailyStats[today] || {};

        if (Object.keys(todayStats).length === 0) {
            return '<div class="no-sites">No activity recorded today</div>';
        }

        // Sort sites by time spent (descending)
        const sortedSites = Object.entries(todayStats)
            .sort(([,a], [,b]) => b.timeSpent - a.timeSpent);

        return sortedSites.map(([domain, data]) => `
            <div class="site-item">
                <div class="site-info">
                    <span class="site-category ${data.category}">${data.category}</span>
                    <span class="site-domain">${domain}</span>
                </div>
                <span class="site-time">${this.formatTime(data.timeSpent)}</span>
            </div>
        `).join('');
    }

    formatTime(milliseconds) {
        if (!milliseconds || milliseconds < 60000) {
            return '< 1m';
        }
        
        const minutes = Math.round(milliseconds / 60000);
        if (minutes < 60) {
            return `${minutes}m`;
        }
        
        const hours = Math.floor(minutes / 60);
        const remainingMinutes = minutes % 60;
        return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
    }

    async updateSettingsUI() {
        try {
            const response = await fetch('/api/extension/settings');
            if (!response.ok) {
                throw new Error(`Failed to fetch settings: ${response.status}`);
            }
            
            const settings = await response.json();
            this.displaySettings(settings);
        } catch (error) {
            console.error('Error updating settings UI:', error);
            this.handleError(error);
        }
    }

    displaySettings(settings) {
        const settingsPage = document.querySelector('#settings');
        if (!settingsPage) return;

        // Remove existing extension settings
        const existingSettings = settingsPage.querySelector('.extension-settings');
        if (existingSettings) {
            existingSettings.remove();
        }

        // Create and append new settings section
        const section = this.createSettingsSection(settings);
        settingsPage.appendChild(section);

        // Animate the new content
        this.animateIn(section);
    }

    createSettingsSection(settings) {
        const section = document.createElement('div');
        section.className = 'extension-settings';
        section.innerHTML = `
            <div class="settings-header">
                <h2>Extension Settings</h2>
                <p>Configure your focus tracking preferences</p>
            </div>
            
            <div class="settings-content">
                <div class="setting-group">
                    <label>Focus Level</label>
                    <p>Choose how strict the extension should be when you visit distracting sites</p>
                    <div class="radio-group">
                        <label class="radio-option">
                            <input type="radio" name="harshness" value="calm" ${settings.harshness === 'calm' ? 'checked' : ''}>
                            <span>🌱 Calm - Gentle reminders</span>
                        </label>
                        <label class="radio-option">
                            <input type="radio" name="harshness" value="normal" ${settings.harshness === 'normal' ? 'checked' : ''}>
                            <span>⚖️ Normal - Confirmation dialogs</span>
                        </label>
                        <label class="radio-option">
                            <input type="radio" name="harshness" value="extreme" ${settings.harshness === 'extreme' ? 'checked' : ''}>
                            <span>🔒 Extreme - Immediate blocking</span>
                        </label>
                    </div>
                </div>
                
                <div class="setting-group">
                    <label>Custom Distracting Sites</label>
                    <p>Add or remove sites that you find distracting</p>
                    <div class="site-input-group">
                        <input type="text" id="newDistractingSite" placeholder="Enter domain (e.g., youtube.com)">
                        <button id="addDistractingSite">Add Site</button>
                    </div>
                    <div class="distracting-sites-list" id="distractingSitesList">
                        ${this.createDistractingSitesList(settings.customDistractingSites)}
                    </div>
                </div>
            </div>
        `;

        // Add event listeners
        this.addSettingsEventListeners(section);
        
        return section;
    }

    createDistractingSitesList(sites) {
        if (!sites || sites.length === 0) {
            return '<div class="no-sites">No custom distracting sites added</div>';
        }

        return sites.map(site => `
            <div class="site-item">
                <span class="site-domain">${site}</span>
                <button class="remove-site" data-site="${site}">×</button>
            </div>
        `).join('');
    }

    addSettingsEventListeners(section) {
        // Focus level changes
        const harshnessInputs = section.querySelectorAll('input[name="harshness"]');
        harshnessInputs.forEach(input => {
            input.addEventListener('change', async (e) => {
                try {
                    await this.updateFocusLevel(e.target.value);
                    this.showSuccess('Focus level updated!');
                } catch (error) {
                    this.handleError(error);
                }
            });
        });

        // Add distracting site
        const addButton = section.querySelector('#addDistractingSite');
        const input = section.querySelector('#newDistractingSite');
        
        if (addButton && input) {
            addButton.addEventListener('click', async () => {
                const site = input.value.trim();
                if (site) {
                    try {
                        await this.addDistractingSite(site);
                        input.value = '';
                        this.showSuccess('Site added to distracting list!');
                        // Refresh settings
                        await this.updateSettingsUI();
                    } catch (error) {
                        this.handleError(error);
                    }
                }
            });
        }

        // Remove distracting sites
        const removeButtons = section.querySelectorAll('.remove-site');
        removeButtons.forEach(button => {
            button.addEventListener('click', async (e) => {
                const site = e.target.dataset.site;
                try {
                    await this.removeDistractingSite(site);
                    this.showSuccess('Site removed from distracting list!');
                    // Refresh settings
                    await this.updateSettingsUI();
                } catch (error) {
                    this.handleError(error);
                }
            });
        });
    }

    async updateFocusLevel(level) {
        const response = await fetch('/api/extension/settings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                action: 'updateHarshness',
                harshness: level
            })
        });

        if (!response.ok) {
            throw new Error('Failed to update focus level');
        }
    }

    async addDistractingSite(site) {
        const response = await fetch('/api/extension/settings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                action: 'addDistractingSite',
                site: site
            })
        });

        if (!response.ok) {
            throw new Error('Failed to add distracting site');
        }
    }

    async removeDistractingSite(site) {
        const response = await fetch('/api/extension/settings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                action: 'removeDistractingSite',
                site: site
            })
        });

        if (!response.ok) {
            throw new Error('Failed to remove distracting site');
        }
    }

    // Enhanced UX Methods
    showLoading(message = 'Loading...') {
        const overlay = document.createElement('div');
        overlay.className = 'loading-overlay';
        overlay.innerHTML = `
            <div class="loading-spinner"></div>
            <div style="margin-top: 16px; color: var(--text-primary);">${message}</div>
        `;
        document.body.appendChild(overlay);
    }

    hideLoading() {
        const overlay = document.querySelector('.loading-overlay');
        if (overlay) {
            overlay.remove();
        }
    }

    showSuccess(message) {
        this.showMessage(message, 'success');
    }

    showError(message) {
        this.showMessage(message, 'error');
    }

    showMessage(message, type) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}`;
        messageDiv.textContent = message;
        
        // Add to page
        const container = document.querySelector('.main-content') || document.body;
        container.appendChild(messageDiv);
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            messageDiv.remove();
        }, 5000);
    }

    handleError(error) {
        console.error('Extension integration error:', error);
        
        if (this.retryCount < this.maxRetries) {
            this.retryCount++;
            this.showError(`Connection failed. Retrying... (${this.retryCount}/${this.maxRetries})`);
            
            setTimeout(() => {
                this.checkForExtensionData();
            }, 2000 * this.retryCount);
        } else {
            this.showError('Failed to connect to extension. Please check if the extension is installed and enabled.');
            this.retryCount = 0;
        }
    }

    animateIn(element) {
        element.style.opacity = '0';
        element.style.transform = 'translateY(20px)';
        
        requestAnimationFrame(() => {
            element.style.transition = 'all 0.5s cubic-bezier(0.4, 0, 0.2, 1)';
            element.style.opacity = '1';
            element.style.transform = 'translateY(0)';
        });
    }
}

// Initialize extension integration when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.extensionIntegration = new ExtensionIntegration();
}); 