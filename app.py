from flask import Flask, render_template, request, jsonify, session, send_from_directory
import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv
import openai
from uuid import uuid4
import os
import json
load_dotenv()
from pywebpush import webpush, WebPushException

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", str(uuid4()))
openai.api_key = os.getenv("OPENAI_API_KEY")

VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY")
VAPID_CLAIMS = {
    "sub": "mailto:anayttal@gmail.com"
}

user_sessions = {}

# Store extension data for each user
extension_data = {}

# Add CORS headers to all responses
@app.after_request
def after_request(response):
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
    return response

@app.route("/")
def index():
    return render_template("home.html")

@app.route("/app")
def app_route():
    return render_template("index.html")

@app.route("/terms")
def terms():
    return render_template("tos.html")

@app.route("/privacy")
def privacy():
    return render_template("pp.html")

# API endpoint to receive extension data
@app.route("/api/extension/data", methods=["POST"])
def receive_extension_data():
    try:
        user_id = session.get("user_id")
        if not user_id:
            user_id = str(uuid4())
            session["user_id"] = user_id
        
        data = request.json
        if not data:
            return jsonify({"error": "No data provided"}), 400
        
        # Store extension data for this user
        extension_data[user_id] = data
        
        return jsonify({"success": True, "message": "Data received successfully"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# API endpoint to get extension data
@app.route("/api/extension/data", methods=["GET"])
def get_extension_data():
    try:
        user_id = session.get("user_id")
        if not user_id:
            return jsonify({"error": "No user session"}), 401
        
        data = extension_data.get(user_id, {})
        return jsonify({"success": True, "data": data})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# API endpoint to update extension settings
@app.route("/api/extension/settings", methods=["POST"])
def update_extension_settings():
    try:
        user_id = session.get("user_id")
        if not user_id:
            user_id = str(uuid4())
            session["user_id"] = user_id
        
        data = request.json
        if not data:
            return jsonify({"error": "No data provided"}), 400
        
        # Initialize user data if not exists
        if user_id not in extension_data:
            extension_data[user_id] = {}
        
        # Handle different types of settings updates
        if "harshness" in data:
            extension_data[user_id]["harshness"] = data["harshness"]
        
        if "action" in data:
            if data["action"] == "addDistractingSite" and "site" in data:
                if "customDistractingSites" not in extension_data[user_id]:
                    extension_data[user_id]["customDistractingSites"] = []
                if data["site"] not in extension_data[user_id]["customDistractingSites"]:
                    extension_data[user_id]["customDistractingSites"].append(data["site"])
            
            elif data["action"] == "removeDistractingSite" and "site" in data:
                if "customDistractingSites" in extension_data[user_id]:
                    extension_data[user_id]["customDistractingSites"] = [
                        site for site in extension_data[user_id]["customDistractingSites"] 
                        if site != data["site"]
                    ]
        
        return jsonify({"success": True, "message": "Settings updated"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# API endpoint to get extension settings
@app.route("/api/extension/settings", methods=["GET"])
def get_extension_settings():
    try:
        # Use the most recent extension data instead of requiring a session
        if not extension_data:
            return jsonify({"error": "No extension data available"}), 404
        
        # Get the most recent data (for simplicity, use the first available)
        user_id = list(extension_data.keys())[0]
        data = extension_data[user_id]
        
        settings = {
            "harshness": data.get("harshness", "calm"),
            "customDistractingSites": data.get("customDistractingSites", [])
        }
        
        return jsonify({"success": True, "settings": settings})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# API endpoint to get analytics data
@app.route("/api/extension/analytics", methods=["GET"])
def get_analytics():
    try:
        # Use the most recent extension data instead of requiring a session
        if not extension_data:
            return jsonify({"error": "No extension data available"}), 404
        
        # Get the most recent data (for simplicity, use the first available)
        user_id = list(extension_data.keys())[0]
        data = extension_data[user_id]
        daily_stats = data.get("dailyStats", {})
        harshness = data.get("harshness", "calm")
        custom_sites = data.get("customDistractingSites", [])
        
        analytics = {
            "dailyStats": daily_stats,
            "harshness": harshness,
            "customDistractingSites": custom_sites,
            "focusScore": calculate_focus_score(daily_stats),
            "totalTime": calculate_total_time(daily_stats),
            "distractingTime": calculate_distracting_time(daily_stats)
        }
        
        return jsonify({"success": True, "analytics": analytics})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def calculate_focus_score(daily_stats):
    """Calculate focus score based on time spent on different categories"""
    if not daily_stats:
        return 0
    
    total_time = 0
    work_time = 0
    distracting_time = 0
    
    for site_data in daily_stats.values():
        if isinstance(site_data, dict) and "timeSpent" in site_data:
            time_spent = site_data.get("timeSpent", 0)
            category = site_data.get("category", "unknown")
            
            total_time += time_spent
            if category == "work":
                work_time += time_spent
            elif category == "distracting":
                distracting_time += time_spent
    
    if total_time == 0:
        return 100  # Start at 100% when no activity, matching extension logic
    
    # Focus score: (work_time / total_time) * 100
    focus_score = (work_time / total_time) * 100
    return round(focus_score, 1)

def calculate_total_time(daily_stats):
    """Calculate total time spent browsing"""
    if not daily_stats:
        return 0
    
    total_time = 0
    for site_data in daily_stats.values():
        if isinstance(site_data, dict) and "timeSpent" in site_data:
            total_time += site_data.get("timeSpent", 0)
    
    return total_time

def calculate_distracting_time(daily_stats):
    """Calculate time spent on distracting sites"""
    if not daily_stats:
        return 0
    
    distracting_time = 0
    for site_data in daily_stats.values():
        if isinstance(site_data, dict) and "timeSpent" in site_data:
            category = site_data.get("category", "unknown")
            if category == "distracting":
                distracting_time += site_data.get("timeSpent", 0)
    
    return distracting_time

prompt = """
You are Drvyn, a productivity assistant that schedules tasks into a calendar.

You will receive a list of tasks and instructions to add, remove, or update events. Respond ONLY with a JSON array where each element is an object with the following structure:

- "command": one of ["ADD", "REMOVE", "UPDATE", "MESSAGE"]
- For "ADD", "REMOVE", "UPDATE": include "start" (ISO datetime string), "end" (ISO datetime string), and "title" (task title).
- For "MESSAGE": include "text" with the message string.

Example response:

[
    {
        "command": "ADD",
        "start": "2025-07-21T10:00:00",
        "end": "2025-07-21T12:00:00",
        "title": "Math Test Prep"
    },
    {
        "command": "MESSAGE",
        "text": "Scheduled your tasks. Anything else?"
    }
]

Follow the scheduling rules:

- Schedule tasks ASAP using smart defaults (1 hour if duration unknown, tests 1-2 hours before test time).
- When removing, specify exact event times and titles.
- Reply ONLY with the JSON array, no extra explanation or text.
- If unsure about task details, ask follow-up questions with a MESSAGE command.
"""


@app.route("/ai", methods=["POST"])
def ai():
    user_id = session.get("user_id")
    if not user_id:
        user_id = str(uuid4())
        session["user_id"] = user_id

    if user_id not in user_sessions:
        user_sessions[user_id] = [
            {"role": "system", "content": prompt}
        ]

    user_input = request.json.get("input")
    user_sessions[user_id].append({"role": "user", "content": user_input})

    client = openai.OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=user_sessions[user_id],
        temperature=1,
        max_tokens=1000,
        top_p=0.95,
    )

    assistant_msg = response.choices[0].message.content.strip()

    try:
        parsed_commands = json.loads(assistant_msg)
    except Exception:
        parsed_commands = [{"command": "MESSAGE", "text": assistant_msg}]

    user_sessions[user_id].append({"role": "assistant", "content": assistant_msg})

    return jsonify({"commands": parsed_commands})

if __name__ == "__main__":
    app.run(debug=True, port=5001, host='0.0.0.0')