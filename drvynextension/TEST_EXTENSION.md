# 🧪 Extension Test Guide

## **Step 1: Clear Old Errors**
1. Go to `chrome://extensions/`
2. Click **"Clear all"** in the Errors section
3. Wait for the page to refresh

## **Step 2: Reload Extension**
1. Find the "drvyn" extension
2. Click the **"Reload"** button (circular arrow)
3. Wait for "Reloaded" to appear at bottom

## **Step 3: Check Service Worker Console**
1. Click **"Details"** on drvyn extension
2. Click **"Service Worker"**
3. Look for these success messages:
   ```
   ✅ "Initializing tracking..."
   ✅ "Tracking initialized successfully"
   ✅ "Extension starting up, checking for data recovery..."
   ```

## **Step 4: Test Functionality**
1. **Open extension popup** - should work without errors
2. **Switch between tabs** - should see "SAVED IMMEDIATELY" messages
3. **Work for 5+ minutes** on any website
4. **Open popup again** - should show accurate time (like "5m" or "10m")

## **Step 5: Test Data Persistence**
1. **Work for 10+ minutes** on a website
2. **Close browser completely**
3. **Reopen browser**
4. **Open extension popup**
5. **Data should still be there** (not reset to "a few minutes")

## **Expected Results:**
- ✅ No error messages in console
- ✅ Extension popup opens without issues
- ✅ Time tracking shows accurate data
- ✅ Data persists after browser restart

## **If You Still See Errors:**
- The errors might be cached - try refreshing the extensions page
- Check if the Service Worker console shows success messages
- Try disabling and re-enabling the extension

The extension should now work perfectly! 🎉 