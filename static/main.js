// Modern Drvyn Application
class DrvynApp {
    constructor() {
        this.currentPage = 'dashboard';
        this.init();
    }

    init() {
        this.setupNavigation();
        this.setupChat();
        this.setupCalendar();
        this.updateGreeting();
        this.setupEventListeners();
    }

    setupNavigation() {
        const navItems = document.querySelectorAll('.nav-item');
        navItems.forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const page = item.getAttribute('data-page');
                this.showPage(page);
            });
        });
    }

    showPage(pageName) {
        // Hide all pages
        const pages = document.querySelectorAll('.page-container');
        pages.forEach(page => page.classList.remove('active'));

        // Remove active class from all nav items
        const navItems = document.querySelectorAll('.nav-item');
        navItems.forEach(item => item.classList.remove('active'));

        // Show selected page
        const targetPage = document.getElementById(pageName);
        if (targetPage) {
            targetPage.classList.add('active');
        }

        // Add active class to clicked nav item
        const activeNavItem = document.querySelector(`[data-page="${pageName}"]`);
        if (activeNavItem) {
            activeNavItem.classList.add('active');
        }

        this.currentPage = pageName;
    }

    setupChat() {
        const chatInput = document.getElementById('chatInput');
        const sendBtn = document.getElementById('sendBtn');
        const chatMessages = document.getElementById('chatMessages');

        if (!chatInput || !sendBtn || !chatMessages) return;

        // Add initial message
        this.addChatMessage('bot', 'Hello! I\'m Drvyn AI, your personal productivity assistant. How can I help you today?');

        const sendMessage = () => {
            const message = chatInput.value.trim();
            if (message) {
                this.addChatMessage('user', message);
                chatInput.value = '';
                
                // Simulate bot response
                setTimeout(() => {
                    this.addChatMessage('bot', this.generateBotResponse(message));
                }, 1000);
            }
        };

        sendBtn.addEventListener('click', sendMessage);
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                sendMessage();
            }
        });
    }

    addChatMessage(type, text) {
        const chatMessages = document.getElementById('chatMessages');
        if (!chatMessages) return;

        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}-message`;
        
        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        avatar.textContent = type === 'user' ? 'U' : 'D';

        const content = document.createElement('div');
        content.className = 'message-content';

        const bubble = document.createElement('div');
        bubble.className = 'message-bubble';
        bubble.innerHTML = `<p>${text}</p>`;

        const time = document.createElement('div');
        time.className = 'message-time';
        time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        content.appendChild(bubble);
        content.appendChild(time);
        messageDiv.appendChild(avatar);
        messageDiv.appendChild(content);

        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    generateBotResponse(message) {
        const responses = [
            "I understand you want to be more productive. Let me help you with that!",
            "That's a great goal! I can help you schedule and track your tasks.",
            "I'm here to support your productivity journey. What specific area would you like to focus on?",
            "Let's work together to optimize your workflow and achieve your goals!",
            "I can help you with time management, task organization, and focus techniques."
        ];
        return responses[Math.floor(Math.random() * responses.length)];
    }

    setupCalendar() {
        const calendarEl = document.getElementById('calendar');
        if (!calendarEl) return;

        const calendar = new FullCalendar.Calendar(calendarEl, {
            initialView: 'dayGridMonth',
            headerToolbar: {
                left: 'prev,next today',
                center: 'title',
                right: 'dayGridMonth,timeGridWeek,timeGridDay'
            },
            themeSystem: 'bootstrap5',
            height: 'auto',
            events: [
                {
                    title: 'Team Meeting',
                    start: new Date().toISOString().split('T')[0] + 'T10:00:00',
                    end: new Date().toISOString().split('T')[0] + 'T11:00:00',
                    backgroundColor: '#667eea'
                },
                {
                    title: 'Focus Time',
                    start: new Date().toISOString().split('T')[0] + 'T14:00:00',
                    end: new Date().toISOString().split('T')[0] + 'T16:00:00',
                    backgroundColor: '#43e97b'
                }
            ],
            eventClick: function(info) {
                alert('Event: ' + info.event.title);
            }
        });

        calendar.render();
    }

    updateGreeting() {
        const hour = new Date().getHours();
        let greeting = 'Good Morning';
        
        if (hour >= 12 && hour < 17) {
            greeting = 'Good Afternoon';
        } else if (hour >= 17) {
            greeting = 'Good Evening';
        }

        // Update dashboard cards with dynamic data
        this.updateDashboardCards();
    }

    updateDashboardCards() {
        // Update focus score
        const focusScoreElement = document.querySelector('.dashboard-card:nth-child(2) .card-value');
        if (focusScoreElement) {
            const score = Math.floor(Math.random() * 30) + 70; // Random score between 70-100
            focusScoreElement.textContent = `${score}%`;
        }

        // Update tasks completed
        const tasksElement = document.querySelector('.dashboard-card:nth-child(3) .card-value');
        if (tasksElement) {
            const tasks = Math.floor(Math.random() * 8) + 5; // Random tasks between 5-12
            tasksElement.textContent = tasks;
        }

        // Update time saved
        const timeElement = document.querySelector('.dashboard-card:nth-child(4) .card-value');
        if (timeElement) {
            const hours = Math.floor(Math.random() * 3) + 1;
            const minutes = Math.floor(Math.random() * 60);
            timeElement.textContent = `${hours}.${minutes.toString().padStart(2, '0')}h`;
        }
    }

    setupEventListeners() {
        // Handle window resize
        window.addEventListener('resize', () => {
            this.handleResize();
        });

        // Handle keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            this.handleKeyboardShortcuts(e);
        });
    }

    handleResize() {
        // Handle responsive behavior
        const sidebar = document.querySelector('.sidebar');
        const mainContent = document.querySelector('.main-content');
        
        if (window.innerWidth <= 1024) {
            sidebar.style.transform = 'translateX(-100%)';
            mainContent.style.marginLeft = '0';
        } else {
            sidebar.style.transform = 'translateX(0)';
            mainContent.style.marginLeft = '280px';
        }
    }

    handleKeyboardShortcuts(e) {
        // Ctrl/Cmd + 1-5 for navigation
        if ((e.ctrlKey || e.metaKey) && e.key >= '1' && e.key <= '5') {
            e.preventDefault();
            const pages = ['dashboard', 'chat', 'schedule', 'analytics', 'settings'];
            const pageIndex = parseInt(e.key) - 1;
            if (pages[pageIndex]) {
                this.showPage(pages[pageIndex]);
            }
        }
    }

    // Utility methods
    showLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) {
            overlay.style.display = 'flex';
        }
    }

    hideLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) {
            overlay.style.display = 'none';
        }
    }

    showMessage(message, type = 'success') {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}`;
        messageDiv.textContent = message;
        
        document.body.appendChild(messageDiv);
        
        setTimeout(() => {
            messageDiv.remove();
        }, 3000);
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.drvynApp = new DrvynApp();
});

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = DrvynApp;
}