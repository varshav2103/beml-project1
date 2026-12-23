from app import create_app

app = create_app()

if __name__ == "__main__":
    # Runs strictly on localhost for Windows offline desktop operation
    app.run(host="127.0.0.1", port=5000, debug=False)
