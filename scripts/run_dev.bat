@echo off
cd /d "%~dp0\.."
start "TripChaos Backend" cmd /k "backend\.venv\Scripts\uvicorn backend.app.main:app --reload --port 8000"
start "TripChaos Frontend" cmd /k "npm --prefix frontend run dev -- --port 5173"
