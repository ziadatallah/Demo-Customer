#!/bin/bash
#
# ActaCert — Double-click to launch
#
# This opens a Terminal window, starts the web server, and
# opens your browser to the upload page.
#

# Navigate to the script's directory (wherever the ActaCert package lives)
DIR="$(cd "$(dirname "$0")" && pwd)"

# Remove the macOS download quarantine flag from the whole package, so the
# other launchers (Make_Customer_Edition, Make_Demo_Edition, Build,
# QUALIFY_RELEASE) open without the "Apple could not verify" warning.
if [ "$(uname)" = "Darwin" ]; then
    xattr -dr com.apple.quarantine "$DIR" 2>/dev/null || true
fi
clear
if grep -Eq '"edition"[[:space:]]*:[[:space:]]*"demo"' "$DIR/EDITION.json" 2>/dev/null; then
    printf '\033]0;Demo ActaCert\007'
    echo ""
    # printf pads each line to the box width, so the right border stays aligned when the name or version changes.
    echo "  +------------------------------------------+"
    printf '  |  %-40s|\n' "Demo ActaCert v6.0.13"
    printf '  |  %-40s|\n' "SOI 1 Demonstration App"
    echo "  +------------------------------------------+"
else
    echo ""
    echo "  +-------------------------------------------------------------+"
    printf '  |  %-59s|\n' "ActaCert v6.0.13"
    printf '  |  %-59s|\n' "Certification Document Generation Engine"
    echo "  +-------------------------------------------------------------+"
fi
echo ""
cd "$DIR/07_Web_Service"

# Check Node.js is installed
if ! command -v node &> /dev/null; then
    echo "  ✗ Node.js is not installed."
    echo "    Download it from https://nodejs.org (LTS version)"
    echo ""
    echo "  Press any key to exit..."
    read -n 1
    exit 1
fi

echo "  Node.js $(node -v)"

# Python 3 with openpyxl saves configuration workbooks and imports requirements (builds work without it).
if command -v python3 &> /dev/null && python3 -c "import openpyxl" &> /dev/null; then
    echo "  Python $(python3 -c 'import sys;print(sys.version.split()[0])') with openpyxl $(python3 -c 'import openpyxl;print(openpyxl.__version__)')"
else
    echo ""
    echo "  ! Python 3 with openpyxl was not found. Builds work, but saving the configuration"
    echo "    and importing requirements will fail until you install them:"
    echo "      Python 3 from https://www.python.org, then:  pip3 install openpyxl==3.1.5"
    echo "    Details: INSTALL.txt in this folder."
    echo ""
fi

# Install dependencies if needed (first run only)
if [ ! -d "node_modules" ]; then
    echo ""
    echo "  First run — installing dependencies..."
    npm install --production 2>&1 | tail -3
    echo ""
fi

# Stop any ActaCert server (from this or an older package) already using port 3000,
# so the browser always opens this version. Other programs on the port are left alone.
for PID in $(lsof -ti tcp:3000 -sTCP:LISTEN 2>/dev/null); do
    if ps -p "$PID" -o command= 2>/dev/null | grep -q "server.js"; then
        echo "  Stopping an ActaCert server that was already running (process $PID)..."
        kill "$PID" 2>/dev/null
        sleep 1
    else
        echo "  ! Port 3000 is in use by another program: $(ps -p "$PID" -o comm= 2>/dev/null)"
        echo "    Close it, then run START.command again."
        read -n 1 -s -r -p "  Press any key to exit..."
        exit 1
    fi
done

echo ""
echo "  Starting server..."
echo "  Browser will open to: http://localhost:3000"
echo ""
echo "  ─────────────────────────────────────────────"
echo "  Press Ctrl+C to stop the server."
echo "  ─────────────────────────────────────────────"
echo ""

# Open browser after a short delay (gives server time to start)
(sleep 2 && open "http://localhost:3000") &

# Start the server
node server.js
