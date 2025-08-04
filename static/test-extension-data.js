// Test script to check extension data integration
console.log('Extension integration test script loaded');

// Check if extension data exists in localStorage
function checkExtensionData() {
    const storedData = localStorage.getItem('drvynExtensionData');
    console.log('Stored extension data:', storedData);
    
    if (storedData) {
        try {
            const data = JSON.parse(storedData);
            console.log('Parsed extension data:', data);
            return data;
        } catch (error) {
            console.error('Error parsing extension data:', error);
            return null;
        }
    }
    return null;
}

// Test API endpoints
async function testAPIEndpoints() {
    console.log('Testing API endpoints...');
    
    try {
        // Test analytics endpoint
        const analyticsResponse = await fetch('/api/extension/analytics');
        const analyticsResult = await analyticsResponse.json();
        console.log('Analytics API response:', analyticsResult);
        
        // Test data endpoint
        const dataResponse = await fetch('/api/extension/data');
        const dataResult = await dataResponse.json();
        console.log('Data API response:', dataResult);
        
    } catch (error) {
        console.error('Error testing API endpoints:', error);
    }
}

// Manually trigger extension integration
function triggerExtensionIntegration() {
    console.log('Manually triggering extension integration...');
    
    // Check for extension data
    const extensionData = checkExtensionData();
    
    if (extensionData) {
        console.log('Found extension data, triggering integration...');
        
        // Simulate the extension integration process
        if (window.extensionIntegration) {
            console.log('Extension integration object found, updating UI...');
            window.extensionIntegration.updateUIWithExtensionData();
        } else {
            console.log('Extension integration object not found, creating new instance...');
            // Create a new instance
            const integration = new ExtensionIntegration();
            integration.updateUIWithExtensionData();
        }
    } else {
        console.log('No extension data found in localStorage');
    }
}

// Run tests when page loads
document.addEventListener('DOMContentLoaded', () => {
    console.log('Page loaded, running extension tests...');
    
    // Wait a bit for other scripts to load
    setTimeout(() => {
        checkExtensionData();
        testAPIEndpoints();
        triggerExtensionIntegration();
    }, 2000);
});

// Make functions available globally for manual testing
window.checkExtensionData = checkExtensionData;
window.testAPIEndpoints = testAPIEndpoints;
window.triggerExtensionIntegration = triggerExtensionIntegration; 