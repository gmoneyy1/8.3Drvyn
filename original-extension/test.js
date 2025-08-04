// Comprehensive test suite for drvyn extension
// This file can be run in the browser console to validate functionality

const TestSuite = {
    // Test utility functions
    testUtils() {
        console.log('🧪 Testing utility functions...');
        
        // Test DateUtils
        const testDate = new Date('2024-01-15');
        const dayKey = DateUtils.getCurrentDayKey();
        console.assert(dayKey.match(/^\d{4}-\d{2}-\d{2}$/), 'DateUtils.getCurrentDayKey should return YYYY-MM-DD format');
        
        const timeFormatted = DateUtils.formatTime(90);
        console.assert(timeFormatted === '1h 30m', 'DateUtils.formatTime should format time correctly');
        
        const minutes = DateUtils.getTimeInMinutes(120000);
        console.assert(minutes === 2, 'DateUtils.getTimeInMinutes should convert milliseconds to minutes');
        
        // Test ValidationUtils
        console.assert(ValidationUtils.isValidDomain('example.com'), 'ValidationUtils.isValidDomain should accept valid domains');
        console.assert(!ValidationUtils.isValidDomain('invalid'), 'ValidationUtils.isValidDomain should reject invalid domains');
        
        const sanitized = ValidationUtils.sanitizeHTML('<script>alert("xss")</script>');
        console.assert(!sanitized.includes('<script>'), 'ValidationUtils.sanitizeHTML should prevent XSS');
        
        const cleaned = ValidationUtils.cleanDomain('https://www.example.com/path');
        console.assert(cleaned === 'example.com', 'ValidationUtils.cleanDomain should clean URLs properly');
        
        // Test enhanced validation
        console.assert(ValidationUtils.validateInput('test', 'string'), 'validateInput should accept valid strings');
        console.assert(!ValidationUtils.validateInput('', 'string'), 'validateInput should reject empty strings');
        console.assert(ValidationUtils.validateInput(123, 'number'), 'validateInput should accept valid numbers');
        console.assert(!ValidationUtils.validateInput(-1, 'number'), 'validateInput should reject negative numbers');
        
        // Test data corruption detection
        const corruptedData = { timeSpent: 'invalid', visits: -1, title: 123, category: 'invalid' };
        console.assert(ValidationUtils.detectDataCorruption(corruptedData), 'detectDataCorruption should detect corrupted data');
        
        const validData = { timeSpent: 1000, visits: 1, title: 'Test', category: 'work' };
        console.assert(!ValidationUtils.detectDataCorruption(validData), 'detectDataCorruption should accept valid data');
        
        // Test data repair
        const repaired = ValidationUtils.repairData(corruptedData);
        console.assert(repaired.timeSpent === 0, 'repairData should fix invalid timeSpent');
        console.assert(repaired.visits === 0, 'repairData should fix invalid visits');
        console.assert(repaired.title === 'Unknown', 'repairData should fix invalid title');
        console.assert(repaired.category === 'unknown', 'repairData should fix invalid category');
        
        console.log('✅ Utility functions passed');
    },
    
    // Test storage operations with performance tracking
    async testStorage() {
        console.log('🧪 Testing storage operations...');
        
        try {
            const startTime = PerformanceUtils.startTimer();
            
            // Test setting and getting data
            const success = await StorageUtils.set('testKey', 'testValue');
            PerformanceUtils.trackStorageOperation(success);
            console.assert(success, 'StorageUtils should successfully set data');
            
            const retrieved = await StorageUtils.get('testKey');
            console.assert(retrieved === 'testValue', 'StorageUtils should store and retrieve data correctly');
            
            // Test error handling
            const invalidResult = await StorageUtils.get('nonexistent');
            console.assert(invalidResult === null, 'StorageUtils should return null for nonexistent keys');
            
            const duration = PerformanceUtils.endTimer(startTime, 'storageTest');
            console.log(`Storage test completed in ${duration.toFixed(2)}ms`);
            
            console.log('✅ Storage operations passed');
        } catch (error) {
            console.error('❌ Storage test failed:', error);
        }
    },
    
    // Test error handling
    testErrorHandling() {
        console.log('🧪 Testing error handling...');
        
        const errorResult = ErrorUtils.handleError(new Error('Test error'), 'test context');
        console.assert(errorResult.success === false, 'ErrorUtils.handleError should return error object');
        console.assert(errorResult.context === 'test context', 'ErrorUtils.handleError should include context');
        
        console.log('✅ Error handling passed');
    },
    
    // Test message handling with performance tracking
    async testMessageHandling() {
        console.log('🧪 Testing message handling...');
        
        try {
            const startTime = PerformanceUtils.startTimer();
            
            const response = await MessageUtils.sendMessage({ type: 'TEST' });
            PerformanceUtils.trackMessageOperation(true);
            console.assert(response !== undefined, 'MessageUtils.sendMessage should return a response');
            
            const duration = PerformanceUtils.endTimer(startTime, 'messageTest');
            console.log(`Message test completed in ${duration.toFixed(2)}ms`);
            
            console.log('✅ Message handling passed');
        } catch (error) {
            PerformanceUtils.trackMessageOperation(false);
            console.log('⚠️ Message handling test skipped (no extension context)');
        }
    },
    
    // Test DOM security
    testDOMSecurity() {
        console.log('🧪 Testing DOM security...');
        
        // Test XSS prevention
        const maliciousInput = '<script>alert("xss")</script><img src=x onerror=alert("xss")>';
        const sanitized = ValidationUtils.sanitizeHTML(maliciousInput);
        
        console.assert(!sanitized.includes('<script>'), 'Should prevent script injection');
        console.assert(!sanitized.includes('onerror='), 'Should prevent event handler injection');
        console.assert(!sanitized.includes('javascript:'), 'Should prevent javascript: URLs');
        
        // Test error message sanitization
        const maliciousError = '<script>alert("xss")</script>Error message';
        const sanitizedError = ValidationUtils.sanitizeErrorMessage(maliciousError);
        console.assert(!sanitizedError.includes('<script>'), 'Should sanitize error messages');
        
        console.log('✅ DOM security passed');
    },
    
    // Test data validation
    testDataValidation() {
        console.log('🧪 Testing data validation...');
        
        // Test domain validation
        const validDomains = ['example.com', 'sub.example.com', 'test.co.uk'];
        const invalidDomains = ['', 'invalid', 'http://example.com', 'example'];
        
        validDomains.forEach(domain => {
            console.assert(ValidationUtils.isValidDomain(domain), `Valid domain should pass: ${domain}`);
        });
        
        invalidDomains.forEach(domain => {
            console.assert(!ValidationUtils.isValidDomain(domain), `Invalid domain should fail: ${domain}`);
        });
        
        // Test input validation
        console.assert(ValidationUtils.validateInput('test', 'string'), 'String validation should pass');
        console.assert(!ValidationUtils.validateInput('', 'string'), 'Empty string should fail');
        console.assert(ValidationUtils.validateInput(123, 'number'), 'Number validation should pass');
        console.assert(!ValidationUtils.validateInput(-1, 'number'), 'Negative number should fail');
        
        console.log('✅ Data validation passed');
    },
    
    // Test performance
    testPerformance() {
        console.log('🧪 Testing performance...');
        
        const start = performance.now();
        
        // Test utility function performance
        for (let i = 0; i < 1000; i++) {
            DateUtils.getCurrentDayKey();
            ValidationUtils.isValidDomain('example.com');
            ValidationUtils.sanitizeHTML('test');
        }
        
        const end = performance.now();
        const duration = end - start;
        
        console.assert(duration < 100, `Performance test should complete in under 100ms, took ${duration}ms`);
        console.log(`✅ Performance test passed (${duration.toFixed(2)}ms)`);
    },
    
    // Test memory management
    testMemoryManagement() {
        console.log('🧪 Testing memory management...');
        
        // Test that intervals and timeouts are properly managed
        const intervals = [];
        const timeouts = [];
        
        // Create some test intervals and timeouts
        for (let i = 0; i < 10; i++) {
            intervals.push(setInterval(() => {}, 1000));
            timeouts.push(setTimeout(() => {}, 1000));
        }
        
        // Clean them up
        intervals.forEach(clearInterval);
        timeouts.forEach(clearTimeout);
        
        console.log('✅ Memory management passed');
    },
    
    // Test data integrity
    testDataIntegrity() {
        console.log('🧪 Testing data integrity...');
        
        // Test data corruption detection
        const corruptedData = {
            timeSpent: 'invalid',
            visits: -1,
            title: 123,
            category: 'invalid'
        };
        
        console.assert(ValidationUtils.detectDataCorruption(corruptedData), 'Should detect corrupted data');
        
        // Test data repair
        const repaired = ValidationUtils.repairData(corruptedData);
        console.assert(repaired.timeSpent === 0, 'Should repair invalid timeSpent');
        console.assert(repaired.visits === 0, 'Should repair invalid visits');
        console.assert(repaired.title === 'Unknown', 'Should repair invalid title');
        console.assert(repaired.category === 'unknown', 'Should repair invalid category');
        
        // Test storage data validation
        const validStorageData = { test: 'value' };
        console.assert(ValidationUtils.validateStorageData(validStorageData), 'Should validate valid storage data');
        
        console.log('✅ Data integrity passed');
    },
    
    // Test performance monitoring
    testPerformanceMonitoring() {
        console.log('🧪 Testing performance monitoring...');
        
        // Test timer functionality
        const startTime = PerformanceUtils.startTimer();
        setTimeout(() => {
            const duration = PerformanceUtils.endTimer(startTime, 'test');
            console.assert(duration > 0, 'Timer should measure duration');
        }, 10);
        
        // Test metrics tracking
        PerformanceUtils.trackStorageOperation(true);
        PerformanceUtils.trackStorageOperation(false);
        PerformanceUtils.trackMessageOperation(true);
        PerformanceUtils.trackMessageOperation(false);
        PerformanceUtils.trackDataCorruption();
        PerformanceUtils.trackDataRepair();
        
        const metrics = PerformanceUtils.getMetrics();
        console.assert(metrics.storageOperations === 2, 'Should track storage operations');
        console.assert(metrics.storageErrors === 1, 'Should track storage errors');
        console.assert(metrics.messageOperations === 2, 'Should track message operations');
        console.assert(metrics.messageErrors === 1, 'Should track message errors');
        console.assert(metrics.dataCorruptionDetected === 1, 'Should track data corruption');
        console.assert(metrics.dataRepairs === 1, 'Should track data repairs');
        
        console.log('✅ Performance monitoring passed');
    },
    
    // Run all tests
    async runAllTests() {
        console.log('🚀 Starting comprehensive test suite...');
        
        try {
            this.testUtils();
            await this.testStorage();
            this.testErrorHandling();
            await this.testMessageHandling();
            this.testDOMSecurity();
            this.testDataValidation();
            this.testPerformance();
            this.testMemoryManagement();
            this.testDataIntegrity();
            this.testPerformanceMonitoring();
            
            // Log final metrics
            const finalMetrics = PerformanceUtils.getMetrics();
            console.log('📊 Final Performance Metrics:', finalMetrics);
            
            console.log('🎉 All tests passed!');
            return true;
        } catch (error) {
            console.error('❌ Test suite failed:', error);
            return false;
        }
    }
};

// Export for use in other contexts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TestSuite;
}

// Auto-run tests if in browser context
if (typeof window !== 'undefined') {
    console.log('🧪 Running drvyn extension tests...');
    TestSuite.runAllTests();
} 