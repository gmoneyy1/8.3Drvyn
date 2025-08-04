# Quick Debug Commands

## 🔍 **Check Extension Logs**

### **Background Script Logs (Most Important)**
1. Go to `chrome://extensions/`
2. Find "drvyn" extension
3. Click "Details" → "Service Worker"
4. Look for these messages:
   ```
   ✅ "Recorded Xs on domain.com - SAVED IMMEDIATELY"
   ✅ "Successfully saved all pending data in Xms"
   ✅ "Force save requested from popup..."
   ✅ "Window lost focus, saving data..."
   ✅ "Window gained focus, recording activity..."
   ✅ "Extension suspending, saving pending data..."
   ✅ "Recovering pending data after restart..."
   ✅ "Repairing corrupted data for domain.com on startup"
   ```

### **Popup Logs**
1. Right-click extension icon → "Inspect"
2. Go to Console tab
3. Look for:
   ```
   ✅ "Force save requested from popup..."
   ✅ "Stats loading already in progress, skipping..."
   ✅ "Performance Metrics: {...}"
   ```

### **Content Script Logs**
1. Open any webpage → F12 → Console
2. Look for:
   ```
   ✅ "User activity detected"
   ✅ "Sending page analysis..."
   ✅ "Focus reminder displayed"
   ```

## 🛠️ **Manual Debug Commands**

### **Check Current Data (Browser Console)**
```javascript
// Check all stored data
chrome.storage.local.get(null, console.log);

// Check specific data
chrome.storage.local.get(['dailyStats', 'pendingData', 'lastSaveTime'], console.log);

// Check today's data
chrome.storage.local.get(['dailyStats'], (result) => {
  const today = new Date().toISOString().split('T')[0];
  console.log('Today\'s data:', result.dailyStats?.[today]);
});
```

### **Background Script Commands (Service Worker Console)**
```javascript
// Check performance metrics
PerformanceUtils.logMetrics();

// Force save data
await saveAllPendingData();

// Check data recovery
await checkForDataRecovery();

// Check current tab info
console.log('Current tab:', currentTab);
console.log('Daily stats:', dailyStats);
```

### **Test Data Persistence**
```javascript
// 1. Record some activity
// 2. Check data is saved
chrome.storage.local.get(['dailyStats'], console.log);

// 3. Close browser
// 4. Reopen browser
// 5. Check data persists
chrome.storage.local.get(['dailyStats'], console.log);
```

## 🚨 **Troubleshooting**

### **If No Logs Appear:**
1. **Check if extension is loaded:**
   - Go to `chrome://extensions/`
   - Make sure "drvyn" is enabled
   - Check for any error messages

2. **Reload the extension:**
   - Click "Reload" button on extension card
   - Check Service Worker console again

3. **Check for errors:**
   - Look for red error messages in console
   - Check "Errors" section in extension details

### **If Data Still Resets:**
1. **Check storage quota:**
   ```javascript
   chrome.storage.local.getBytesInUse(null, console.log);
   ```

2. **Check for data corruption:**
   ```javascript
   chrome.storage.local.get(['dailyStats'], (result) => {
     console.log('Data structure:', JSON.stringify(result.dailyStats, null, 2));
   });
   ```

3. **Force a save:**
   ```javascript
   // In Service Worker console
   await saveAllPendingData();
   ```

## 📊 **Expected Log Flow**

**Normal Activity:**
```
1. "Recorded 30s on github.com - SAVED IMMEDIATELY"
2. "Successfully saved all pending data in 45.2ms"
3. "Performance Metrics: {storageOperations: 1, storageErrors: 0, ...}"
```

**Tab Change:**
```
1. "Window gained focus, recording activity..."
2. "Recorded 15s on stackoverflow.com - SAVED IMMEDIATELY"
3. "Successfully saved all pending data in 32.1ms"
```

**Popup Open:**
```
1. "Force save requested from popup..."
2. "Successfully saved all pending data in 28.5ms"
3. "Stats loading already in progress, skipping..."
```

**Browser Restart:**
```
1. "Extension starting up, checking for data recovery..."
2. "Recovering pending data after restart..."
3. "Repairing corrupted data for domain.com on startup"
``` 