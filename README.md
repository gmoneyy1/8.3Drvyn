# Drvyn - Focus Tracker with Flask Website Integration

A comprehensive productivity tracking system consisting of a Chrome extension and Flask website that work together to help you stay focused and track your productivity.

## 🚀 **Features**

### **Chrome Extension**
- **Real-time website monitoring** - Tracks time spent on different websites
- **Smart categorization** - Automatically categorizes sites as work, distracting, shopping, or unknown
- **Focus interventions** - Gentle reminders and redirects to keep you focused
- **Customizable settings** - Add/remove distracting sites and adjust focus levels
- **Data export** - Export tracking data to the Flask website

### **Flask Website**
- **Beautiful dashboard** - Clean, modern interface with focus analytics
- **Extension integration** - Receives and displays data from the Chrome extension
- **Analytics dashboard** - Detailed productivity insights and time breakdown
- **Settings synchronization** - Bidirectional sync with extension settings
- **Responsive design** - Works on desktop and mobile devices

## 📁 **Project Structure**

```
Drvyn-dev/
├── app.py                          # Flask backend server
├── requirements.txt                 # Python dependencies
├── templates/                      # HTML templates
│   ├── index.html                  # Main dashboard
│   ├── home.html                   # Landing page
│   └── ...
├── static/                         # Frontend assets
│   ├── css/                        # Stylesheets
│   ├── images/                     # Images and icons
│   ├── main.js                     # Main JavaScript
│   └── extension-integration.js    # Extension data integration
├── drvynextension/                 # Chrome extension
│   ├── manifest.json               # Extension configuration
│   ├── background.js               # Service worker
│   ├── content.js                  # Content script
│   ├── popup.html                  # Extension popup UI
│   ├── popup.js                    # Popup functionality
│   └── ...
└── original-extension/             # Original extension reference
```

## 🛠️ **Installation & Setup**

### **1. Flask Website Setup**

```bash
# Clone the repository
git clone <your-repo-url>
cd Drvyn-dev

# Install Python dependencies
pip install -r requirements.txt

# Run the Flask server
python app.py
```

The website will be available at `http://localhost:5001`

### **2. Chrome Extension Setup**

1. **Open Chrome** and go to `chrome://extensions/`
2. **Enable "Developer mode"** (toggle in top right)
3. **Click "Load unpacked"**
4. **Select the `drvynextension` folder**
5. **The extension will appear in your toolbar**

### **3. Extension Integration**

1. **Open the Flask website** at `http://localhost:5001`
2. **Click "Export Data"** in the extension popup
3. **Data will automatically sync** to the website
4. **View analytics** on the website dashboard

## 🎯 **How It Works**

### **Data Flow**
1. **Extension tracks** your browsing activity in real-time
2. **Background script** records time spent on different websites
3. **Content script** provides focus reminders and interventions
4. **Data export** sends tracking data to Flask website
5. **Website displays** analytics and insights

### **Focus Levels**
- **Calm Mode** - Gentle reminders every minute on distracting sites
- **Normal Mode** - Redirects to focus-friendly pages when distracted
- **Extreme Mode** - Instantly closes distracting tabs

### **Website Integration**
- **Real-time sync** - Extension data appears on website immediately
- **Analytics dashboard** - Detailed productivity insights
- **Settings management** - Configure extension from website
- **Data persistence** - All data saved and accessible

## 🔧 **Technical Details**

### **Flask Backend**
- **RESTful APIs** for extension data exchange
- **CORS enabled** for cross-origin requests
- **In-memory storage** for demonstration (can be extended to database)
- **Production-ready** error handling and validation

### **Chrome Extension**
- **Manifest V3** architecture
- **Service worker** for background tracking
- **Content scripts** for page interaction
- **Storage API** for data persistence
- **Message passing** for communication

### **Frontend**
- **Vanilla JavaScript** (no frameworks)
- **Modern CSS** with responsive design
- **Real-time updates** via AJAX
- **Beautiful UI/UX** with animations

## 🧪 **Testing**

### **Extension Testing**
1. **Load extension** in Chrome
2. **Browse different websites** for 5+ minutes
3. **Open extension popup** - should show accurate time
4. **Test focus interventions** on distracting sites
5. **Export data** to Flask website

### **Website Testing**
1. **Start Flask server** (`python app.py`)
2. **Open website** at `http://localhost:5001`
3. **Export data** from extension
4. **View analytics** on dashboard
5. **Test settings** synchronization

## 🚨 **Known Issues**

### **Chrome Runtime Warnings**
Some websites (YouTube, Instagram, Google Docs, etc.) have strict Content Security Policies that prevent Chrome extension content scripts from running. This is **normal and expected**:

- ✅ **Time tracking still works** via background script
- ✅ **Features work** on sites that allow content scripts
- ✅ **Warnings are harmless** - just Chrome being transparent
- ✅ **Extension gracefully handles** blocked sites

### **Expected Warnings**
```
"Chrome runtime not available" on sites like:
- YouTube
- Instagram  
- Facebook
- Google Docs
- Twitter
- And other sites with strict CSP
```

## 📝 **Usage**

### **Getting Started**
1. **Install extension** in Chrome
2. **Start Flask server** (`python app.py`)
3. **Browse normally** - extension tracks in background
4. **Export data** when ready to view analytics
5. **Check dashboard** for productivity insights

### **Customization**
1. **Add distracting sites** in extension settings
2. **Adjust focus levels** based on your needs
3. **Configure interventions** for maximum productivity
4. **Sync settings** between extension and website

## 🤝 **Contributing**

1. **Fork the repository**
2. **Create a feature branch**
3. **Make your changes**
4. **Test thoroughly**
5. **Submit a pull request**

## 📄 **License**

This project is open source and available under the MIT License.

## 🙏 **Acknowledgments**

- Original extension concept and design
- Flask web framework
- Chrome Extension APIs
- Modern web development practices

---

**Built with ❤️ for productivity and focus** 