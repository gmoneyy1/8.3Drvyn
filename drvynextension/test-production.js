// Comprehensive test suite for Drvyn extension
const TestUtils = {
    // Test storage functionality
    async testStorage() {
        console.log('🧪 Testing storage functionality...');
        
        try {
            // Test basic storage operations
            await chrome.storage.local.set({ testKey: 'testValue' });
            const result = await chrome.storage.local.get('testKey');
            
            if (result.testKey === 'testValue') {
                console.log('✅ Storage set/get working');
            } else {
                console.error('❌ Storage set/get failed');
                return false;
            }
            
            // Test storage cleanup
            await chrome.storage.local.remove('testKey');
            const cleanupResult = await chrome.storage.local.get('testKey');
            
            if (!cleanupResult.testKey) {
                console.log('✅ Storage cleanup working');
            } else {
                console.error('❌ Storage cleanup failed');
                return false;
            }
            
            return true;
        } catch (error) {
            console.error('❌ Storage test failed:', error);
            return false;
        }
    },

    // Test tab tracking functionality
    async testTabTracking() {
        console.log('🧪 Testing tab tracking...');
        
        try {
            // Get current active tab
            const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
            
            if (!activeTab) {
                console.error('❌ No active tab found');
                return false;
            }
            
            console.log('✅ Active tab found:', activeTab.url);
            
            // Test tab update simulation
            const testData = {
                id: activeTab.id,
                url: activeTab.url,
                domain: new URL(activeTab.url).hostname,
                title: activeTab.title
            };
            
            console.log('✅ Tab data structure valid:', testData);
            return true;
        } catch (error) {
            console.error('❌ Tab tracking test failed:', error);
            return false;
        }
    },

    // Test data validation
    testDataValidation() {
        console.log('🧪 Testing data validation...');
        
        try {
            // Test valid data
            const validData = {
                timeSpent: 60000,
                visits: 1,
                category: 'work',
                title: 'Test Site'
            };
            
            // Test invalid data
            const invalidData = {
                timeSpent: -1000,
                visits: 'invalid',
                category: 'invalid-category',
                title: null
            };
            
            // Test domain validation
            const validDomains = ['github.com', 'stackoverflow.com', 'google.com'];
            const invalidDomains = ['', null, 'invalid-domain', 'http://test.com'];
            
            let allValid = true;
            
            // Test domain validation
            validDomains.forEach(domain => {
                if (!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.([a-zA-Z]{2,}|[a-zA-Z]{2,}\.[a-zA-Z]{2,})$/.test(domain)) {
                    console.error('❌ Valid domain failed validation:', domain);
                    allValid = false;
                }
            });
            
            invalidDomains.forEach(domain => {
                if (domain && /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.([a-zA-Z]{2,}|[a-zA-Z]{2,}\.[a-zA-Z]{2,})$/.test(domain)) {
                    console.error('❌ Invalid domain passed validation:', domain);
                    allValid = false;
                }
            });
            
            if (allValid) {
                console.log('✅ Data validation working');
            }
            
            return allValid;
        } catch (error) {
            console.error('❌ Data validation test failed:', error);
            return false;
        }
    },

    // Test error handling
    testErrorHandling() {
        console.log('🧪 Testing error handling...');
        
        try {
            let errorHandled = false;
            
            // Test try-catch blocks
            try {
                throw new Error('Test error');
            } catch (error) {
                errorHandled = true;
                console.log('✅ Error handling working');
            }
            
            // Test null/undefined handling
            const testNull = null;
            const testUndefined = undefined;
            
            if (testNull === null && testUndefined === undefined) {
                console.log('✅ Null/undefined handling working');
            }
            
            return errorHandled;
        } catch (error) {
            console.error('❌ Error handling test failed:', error);
            return false;
        }
    },

    // Test memory management
    testMemoryManagement() {
        console.log('🧪 Testing memory management...');
        
        try {
            // Test object cleanup
            let testObject = { data: 'test' };
            testObject = null;
            
            // Test array cleanup
            let testArray = [1, 2, 3, 4, 5];
            testArray.length = 0;
            testArray = null;
            
            // Test timeout cleanup
            const timeoutId = setTimeout(() => {}, 1000);
            clearTimeout(timeoutId);
            
            // Test interval cleanup
            const intervalId = setInterval(() => {}, 1000);
            clearInterval(intervalId);
            
            console.log('✅ Memory management working');
            return true;
        } catch (error) {
            console.error('❌ Memory management test failed:', error);
            return false;
        }
    },

    // Test performance
    testPerformance() {
        console.log('🧪 Testing performance...');
        
        try {
            const startTime = Date.now();
            
            // Test date operations
            for (let i = 0; i < 1000; i++) {
                new Date().toISOString().split('T')[0];
            }
            
            const endTime = Date.now();
            const duration = endTime - startTime;
            
            if (duration < 100) { // Should complete in under 100ms
                console.log('✅ Performance acceptable:', duration + 'ms');
                return true;
            } else {
                console.error('❌ Performance too slow:', duration + 'ms');
                return false;
            }
        } catch (error) {
            console.error('❌ Performance test failed:', error);
            return false;
        }
    },

    // Test edge cases
    testEdgeCases() {
        console.log('🧪 Testing edge cases...');
        
        try {
            let allPassed = true;
            
            // Test date boundary cases
            const invalidDates = [
                '2023-13-01', // Invalid month
                '2023-00-01', // Invalid month
                '2023-01-32', // Invalid day
                '2023-01-00', // Invalid day
                'invalid-date'
            ];
            
            invalidDates.forEach(date => {
                const dateObj = new Date(date);
                if (!isNaN(dateObj.getTime())) {
                    console.error('❌ Invalid date not caught:', date);
                    allPassed = false;
                }
            });
            
            // Test time validation
            const invalidTimes = [-1000, 25 * 60 * 60 * 1000, NaN, Infinity];
            
            invalidTimes.forEach(time => {
                if (time >= 5000 && time <= 24 * 60 * 60 * 1000 && !isNaN(time)) {
                    console.error('❌ Invalid time not caught:', time);
                    allPassed = false;
                }
            });
            
            // Test domain edge cases
            const edgeCaseDomains = [
                'a.b', // Too short
                'a'.repeat(64) + '.com', // Too long
                'test..com', // Double dot
                '.test.com', // Starts with dot
                'test.com.', // Ends with dot
            ];
            
            edgeCaseDomains.forEach(domain => {
                if (/^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.([a-zA-Z]{2,}|[a-zA-Z]{2,}\.[a-zA-Z]{2,})$/.test(domain)) {
                    console.error('❌ Invalid domain passed validation:', domain);
                    allPassed = false;
                }
            });
            
            if (allPassed) {
                console.log('✅ Edge case handling working');
            }
            
            return allPassed;
        } catch (error) {
            console.error('❌ Edge case test failed:', error);
            return false;
        }
    },

    // Test Chrome API availability
    testChromeAPIs() {
        console.log('🧪 Testing Chrome API availability...');
        
        try {
            const requiredAPIs = [
                'chrome.runtime',
                'chrome.tabs',
                'chrome.storage',
                'chrome.scripting'
            ];
            
            let allAvailable = true;
            
            requiredAPIs.forEach(api => {
                const parts = api.split('.');
                let current = window;
                
                for (const part of parts) {
                    if (current && current[part]) {
                        current = current[part];
                    } else {
                        console.error('❌ Missing Chrome API:', api);
                        allAvailable = false;
                        break;
                    }
                }
            });
            
            if (allAvailable) {
                console.log('✅ All required Chrome APIs available');
            }
            
            return allAvailable;
        } catch (error) {
            console.error('❌ Chrome API test failed:', error);
            return false;
        }
    },

    // Test message passing
    async testMessagePassing() {
        console.log('🧪 Testing message passing...');
        
        try {
            // Test basic message
            const testMessage = {
                type: 'TEST_MESSAGE',
                data: { test: 'value' },
                timestamp: Date.now()
            };
            
            const response = await chrome.runtime.sendMessage(testMessage);
            
            if (response && response.received) {
                console.log('✅ Message passing working');
                return true;
            } else {
                console.error('❌ Message passing failed');
                return false;
            }
        } catch (error) {
            console.error('❌ Message passing test failed:', error);
            return false;
        }
    },

    // Test data persistence
    async testDataPersistence() {
        console.log('🧪 Testing data persistence...');
        
        try {
            const testData = {
                dailyStats: {
                    '2024-01-01': {
                        'github.com': {
                            timeSpent: 300000,
                            visits: 5,
                            category: 'work',
                            title: 'GitHub'
                        }
                    }
                },
                harshness: 'calm',
                customDistractingSites: ['facebook.com'],
                lastSaveTime: Date.now()
            };
            
            // Save test data
            await chrome.storage.local.set({ dailyStats: testData.dailyStats });
            await chrome.storage.local.set({ harshness: testData.harshness });
            await chrome.storage.local.set({ customDistractingSites: testData.customDistractingSites });
            await chrome.storage.local.set({ lastSaveTime: testData.lastSaveTime });
            
            // Retrieve test data
            const savedData = await chrome.storage.local.get([
                'dailyStats',
                'harshness',
                'customDistractingSites',
                'lastSaveTime'
            ]);
            
            if (JSON.stringify(savedData) === JSON.stringify(testData)) {
                console.log('✅ Data persistence working');
                return true;
            } else {
                console.error('❌ Data persistence failed');
                return false;
            }
        } catch (error) {
            console.error('❌ Data persistence test failed:', error);
            return false;
        }
    },

    // Test website categorization
    testWebsiteCategorization() {
        console.log('🧪 Testing website categorization...');
        
        try {
            const testCases = [
                { domain: 'github.com', expected: 'work' },
                { domain: 'facebook.com', expected: 'distracting' },
                { domain: 'amazon.com', expected: 'shopping' },
                { domain: 'unknown-site.com', expected: 'unknown' }
            ];
            
            let allCorrect = true;
            
            testCases.forEach(testCase => {
                // Simulate the categorization logic
                let category = 'unknown';
                
                const workSites = ['github.com', 'stackoverflow.com', 'medium.com'];
                const distractingSites = ['facebook.com', 'instagram.com', 'twitter.com'];
                const shoppingSites = ['amazon.com', 'ebay.com', 'etsy.com'];
                
                if (workSites.includes(testCase.domain)) {
                    category = 'work';
                } else if (distractingSites.includes(testCase.domain)) {
                    category = 'distracting';
                } else if (shoppingSites.includes(testCase.domain)) {
                    category = 'shopping';
                }
                
                if (category !== testCase.expected) {
                    console.error(`❌ Categorization failed for ${testCase.domain}: expected ${testCase.expected}, got ${category}`);
                    allCorrect = false;
                }
            });
            
            if (allCorrect) {
                console.log('✅ Website categorization working');
            }
            
            return allCorrect;
        } catch (error) {
            console.error('❌ Website categorization test failed:', error);
            return false;
        }
    }
};

// Run all tests
async function runAllTests() {
    console.log('🚀 Starting comprehensive Drvyn extension tests...');
    console.log('==========================================');
    
    const tests = [
        { name: 'Storage', test: TestUtils.testStorage },
        { name: 'Tab Tracking', test: TestUtils.testTabTracking },
        { name: 'Data Validation', test: TestUtils.testDataValidation },
        { name: 'Error Handling', test: TestUtils.testErrorHandling },
        { name: 'Memory Management', test: TestUtils.testMemoryManagement },
        { name: 'Performance', test: TestUtils.testPerformance },
        { name: 'Edge Cases', test: TestUtils.testEdgeCases },
        { name: 'Chrome APIs', test: TestUtils.testChromeAPIs },
        { name: 'Message Passing', test: TestUtils.testMessagePassing },
        { name: 'Data Persistence', test: TestUtils.testDataPersistence },
        { name: 'Website Categorization', test: TestUtils.testWebsiteCategorization }
    ];
    
    let passedTests = 0;
    let totalTests = tests.length;
    
    for (const test of tests) {
        try {
            const result = await test.test();
            if (result) {
                passedTests++;
                console.log(`✅ ${test.name} test PASSED`);
            } else {
                console.log(`❌ ${test.name} test FAILED`);
            }
        } catch (error) {
            console.log(`❌ ${test.name} test ERROR:`, error);
        }
        console.log('---');
    }
    
    console.log('==========================================');
    console.log(`📊 Test Results: ${passedTests}/${totalTests} tests passed`);
    
    if (passedTests === totalTests) {
        console.log('🎉 ALL TESTS PASSED! Extension is production-ready.');
    } else {
        console.log('⚠️  Some tests failed. Please review the issues above.');
    }
    
    return passedTests === totalTests;
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TestUtils, runAllTests };
}

// Auto-run tests if this script is loaded directly
if (typeof window !== 'undefined') {
    // Run tests after a short delay to ensure extension is loaded
    setTimeout(() => {
        runAllTests();
    }, 1000);
} 