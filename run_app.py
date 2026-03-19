import http.server
import socketserver
import webbrowser
import threading
import time
import os
import functools

# Default port
PORT = 8080
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

def start_server(port_to_use):
    socketserver.TCPServer.allow_reuse_address = True
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=DIRECTORY)
    
    try:
        with socketserver.TCPServer(("", port_to_use), handler) as httpd:
            print(f"Server started at http://localhost:{port_to_use}")
            httpd.serve_forever()
    except OSError as e:
        if e.errno == 10048:
            print(f"\n[!] Port {port_to_use} is occupied.")
            return False
        else:
            raise e
    return True

if __name__ == "__main__":
    # Try PORT first
    actual_port = PORT
    server_thread = threading.Thread(target=start_server, args=(actual_port,), daemon=True)
    server_thread.start()
    
    # Check if it started or if we need fallback
    time.sleep(0.5)
    if not server_thread.is_alive():
        actual_port = 8081
        print(f"Trying fallback port {actual_port}...")
        server_thread = threading.Thread(target=start_server, args=(actual_port,), daemon=True)
        server_thread.start()
        time.sleep(0.5)
        if not server_thread.is_alive():
            print("Could not start server. Please close any other Python processes or software using ports 8080/8081.")
            os._exit(1)

    # Open browser
    print(f"Opening browser at http://localhost:{actual_port}")
    webbrowser.open(f"http://localhost:{actual_port}")
    
    # Keep the main thread alive
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nStopping server...")
