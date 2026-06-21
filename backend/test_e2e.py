import os
import requests
import fitz

# Configuration
BACKEND_URL = "http://localhost:8000"
TEST_PDF_PATH = "test_book.pdf"
USER_EMAIL = "e2e_tester@example.com"
USER_PASSWORD = "e2e_password123"

def create_test_pdf():
    print("Creating test PDF using PyMuPDF...")
    doc = fitz.open()
    
    # Page 1: Introduction
    page1 = doc.new_page()
    page1.insert_text((50, 50), "Introduction\nThis is the introductory section of our test book. It has some basic setup text.", fontsize=12)
    
    # Page 2: Chapter 1
    page2 = doc.new_page()
    page2.insert_text((50, 50), "Chapter 1\nThis is chapter one of the book. It discusses the basics of python development and web design. This is a very interesting topic to listen to as an audiobook.", fontsize=12)
    
    # Page 3: Chapter 2
    page3 = doc.new_page()
    page3.insert_text((50, 50), "Chapter 2\nThis is chapter two. Here we discuss how Piper TTS converts written texts into clean, high-quality audio files dynamically.", fontsize=12)
    
    doc.save(TEST_PDF_PATH)
    doc.close()
    print(f"Test PDF created at {TEST_PDF_PATH}")

def run_tests():
    # 1. Register
    print("\n--- 1. Testing User Registration ---")
    reg_url = f"{BACKEND_URL}/api/auth/register"
    reg_data = {
        "email": USER_EMAIL,
        "password": USER_PASSWORD,
        "full_name": "E2E Tester"
    }
    
    # Clean up user in case already exists by testing login first
    login_url = f"{BACKEND_URL}/api/auth/login"
    login_data = {"email": USER_EMAIL, "password": USER_PASSWORD}
    
    token = None
    try:
        res = requests.post(reg_url, json=reg_data)
        if res.status_code == 200:
            token = res.json()["access_token"]
            print("Successfully registered new user!")
        else:
            print(f"Register status {res.status_code}: {res.text}. Trying login...")
            res_login = requests.post(login_url, json=login_data)
            if res_login.status_code == 200:
                token = res_login.json()["access_token"]
                print("Successfully logged in existing user!")
            else:
                print(f"Login failed: {res_login.text}")
                return
    except Exception as e:
        print(f"Auth request failed: {e}")
        return

    headers = {"Authorization": f"Bearer {token}"}
    
    # 2. Upload Book
    print("\n--- 2. Testing PDF Book Upload ---")
    upload_url = f"{BACKEND_URL}/api/books/upload"
    
    with open(TEST_PDF_PATH, "rb") as f:
        files = {"file": (TEST_PDF_PATH, f, "application/pdf")}
        res = requests.post(upload_url, headers=headers, files=files)
        
    if res.status_code != 200:
        print(f"Upload failed: {res.text}")
        return
        
    response_data = res.json()
    book = response_data["book"]
    book_id = book["id"]
    print(f"Book uploaded successfully! ID: {book_id}, Title: {book['title']}, Author: {book['author']}")
    
    # 3. Retrieve Chapters
    print("\n--- 3. Testing Chapters Outline Retrieval ---")
    chapters_url = f"{BACKEND_URL}/api/books/{book_id}/chapters"
    res = requests.get(chapters_url, headers=headers)
    if res.status_code != 200:
        print(f"Chapters retrieval failed: {res.text}")
        return
        
    chapters = res.json()
    print(f"Found {len(chapters)} chapters:")
    for ch in chapters:
        print(f"  - Chapter {ch['chapter_number']}: {ch['title']} ({ch['word_count']} words)")
        
    if not chapters:
        print("No chapters found in book.")
        return
        
    chapter_id = chapters[0]["id"]
    
    # 4. Get Chapter Details
    print("\n--- 4. Testing Chapter Details Retrieval ---")
    details_url = f"{BACKEND_URL}/api/books/{book_id}/chapters/{chapter_id}"
    res = requests.get(details_url, headers=headers)
    if res.status_code != 200:
        print(f"Chapter details retrieval failed: {res.text}")
        return
        
    details = res.json()
    print(f"Chapter details successfully loaded! Paragraph count: {len(details['paragraphs'])}")
    
    # 5. Trigger TTS audio generation
    print("\n--- 5. Testing TTS Audio Generation (Narrator Female) ---")
    audio_url = f"{BACKEND_URL}/api/books/{book_id}/chapters/{chapter_id}/audio?voice=narrator_female"
    res = requests.get(audio_url, headers=headers)
    if res.status_code != 200:
        print(f"Audio generation failed: {res.text}")
        return
        
    print(f"Audio file created/loaded successfully! Content type: {res.headers.get('Content-Type')}")
    
    # 6. Save Progress
    print("\n--- 6. Testing Progress Update ---")
    progress_url = f"{BACKEND_URL}/api/progress"
    progress_data = {
        "book_id": book_id,
        "current_chapter_id": chapter_id,
        "current_paragraph_index": 0,
        "current_sentence_index": 1,
        "audio_timestamp": 5.4,
        "listening_progress": 15.0
    }
    res = requests.post(progress_url, headers=headers, json=progress_data)
    if res.status_code != 200:
        print(f"Progress update failed: {res.text}")
        return
    print("Progress saved successfully!")
    
    # 7. Get Progress
    get_progress_url = f"{BACKEND_URL}/api/books/{book_id}/progress"
    res = requests.get(get_progress_url, headers=headers)
    if res.status_code != 200:
        print(f"Progress get failed: {res.text}")
        return
    print("Retrieved progress:", res.json())
    
    # 8. Clean up local test pdf
    if os.path.exists(TEST_PDF_PATH):
        os.remove(TEST_PDF_PATH)
        print("\nCleaned up local test PDF.")
        
    print("\n=== ALL BACKEND ENDPOINT TESTS PASSED SUCCESSFULLY! ===")

if __name__ == "__main__":
    create_test_pdf()
    run_tests()
