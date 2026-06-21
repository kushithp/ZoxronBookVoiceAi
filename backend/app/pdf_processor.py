import os
import re
import fitz  # PyMuPDF
import base64
from typing import Dict, Any, List, Tuple, Optional

def extract_pdf_info(file_path: str) -> Dict[str, Any]:
    """
    Extracts metadata, cover page image, and chapter outlines from a PDF book.
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"PDF file not found at {file_path}")

    doc = fitz.open(file_path)
    total_pages = doc.page_count
    
    # 1. Basic Metadata Extraction
    metadata = doc.metadata or {}
    title = metadata.get("title") or os.path.basename(file_path).replace(".pdf", "")
    author = metadata.get("author") or "Unknown Author"
    
    # Clean up empty or generic titles
    if not title.strip() or title.lower() == "untitled":
        title = os.path.basename(file_path).replace(".pdf", "")

    # 2. Cover Image Generation (from first page)
    cover_image_b64 = None
    try:
        if total_pages > 0:
            first_page = doc.load_page(0)
            # Render page to a pixmap (image)
            pix = first_page.get_pixmap(dpi=150)
            img_bytes = pix.tobytes("png")
            cover_image_b64 = f"data:image/png;base64,{base64.b64encode(img_bytes).decode('utf-8')}"
    except Exception as e:
        print(f"Failed to generate cover image: {e}")

    # 3. Chapter Outline Detection
    chapters = []
    
    # Method A: Try to extract PDF built-in Table of Contents (TOC)
    toc = doc.get_toc()
    if toc:
        # toc is a list of [level, title, page_number]
        # We look for Level 1 items (chapters/major sections)
        level1_items = [item for item in toc if item[0] == 1]
        
        # If there are no level 1 items, take level 2
        if not level1_items:
            level1_items = [item for item in toc if item[0] == 2]
            
        if level1_items:
            for idx, item in enumerate(level1_items):
                level, title_text, start_page = item
                # PyMuPDF pages are 1-based in TOC, but 0-based in doc load
                start_page_idx = max(0, start_page - 1)
                
                # Determine end page
                if idx < len(level1_items) - 1:
                    end_page_idx = max(start_page_idx, level1_items[idx + 1][2] - 2)
                else:
                    end_page_idx = total_pages - 1
                
                chapters.append({
                    "chapter_number": idx + 1,
                    "title": title_text.strip(),
                    "start_page": start_page_idx,
                    "end_page": end_page_idx
                })

    # Method B: Heuristic-based detection (if TOC is empty or too short)
    if len(chapters) < 2:
        chapters = detect_chapters_heuristically(doc)

    # 4. Extract Text Content for Each Chapter
    extracted_chapters = []
    for ch in chapters:
        chapter_content = []
        for page_num in range(ch["start_page"], ch["end_page"] + 1):
            if page_num < total_pages:
                page = doc.load_page(page_num)
                # Clean up duplicate whitespace and newlines
                page_text = page.get_text("text")
                # Basic cleaning
                page_text = re.sub(r'\n+', '\n', page_text)
                chapter_content.append(page_text)
        
        full_content = "\n".join(chapter_content).strip()
        
        # Only add chapters that have meaningful text content
        if len(full_content) > 50:
            extracted_chapters.append({
                "chapter_number": ch["chapter_number"],
                "title": ch["title"],
                "start_page": ch["start_page"],
                "end_page": ch["end_page"],
                "content": full_content,
                "word_count": len(full_content.split())
            })
            
    # Re-index chapters in case some were filtered out
    for i, ch in enumerate(extracted_chapters):
        ch["chapter_number"] = i + 1

    # If still no chapters found, package the entire book as one chapter
    if not extracted_chapters:
        all_text = []
        for page_num in range(total_pages):
            page = doc.load_page(page_num)
            all_text.append(page.get_text("text"))
        
        full_content = "\n".join(all_text).strip()
        extracted_chapters.append({
            "chapter_number": 1,
            "title": "Full Book",
            "start_page": 0,
            "end_page": total_pages - 1,
            "content": full_content,
            "word_count": len(full_content.split())
        })

    doc.close()
    
    return {
        "title": title,
        "author": author,
        "cover_image": cover_image_b64,
        "chapters": extracted_chapters
    }

def detect_chapters_heuristically(doc: fitz.Document) -> List[Dict[str, Any]]:
    """
    Scans book pages to heuristically identify chapter divisions.
    """
    total_pages = doc.page_count
    chapter_markers = []
    
    # Regex patterns for chapter titles
    chapter_patterns = [
        re.compile(r'^\s*(?:chapter|ch\.)\s*(\d+|[ivxlcdm]+)\b', re.IGNORECASE),
        re.compile(r'^\s*(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s*$', re.IGNORECASE),
        re.compile(r'^\s*(?:prologue|epilogue|introduction|preface)\s*$', re.IGNORECASE),
    ]

    # Scan the first few lines of each page
    for page_num in range(total_pages):
        page = doc.load_page(page_num)
        text = page.get_text("text")
        lines = [line.strip() for line in text.split('\n') if line.strip()][:5]
        
        for line in lines:
            is_match = False
            for pattern in chapter_patterns:
                if pattern.match(line):
                    is_match = True
                    break
            
            if is_match:
                chapter_markers.append({
                    "title": line,
                    "page_num": page_num
                })
                break  # Stop checking lines on this page

    # Form chapter objects based on page cuts
    chapters = []
    
    # If no markers found, divide the book into roughly equal 20-page sections
    if not chapter_markers:
        chunk_size = 20
        num_sections = (total_pages + chunk_size - 1) // chunk_size
        for i in range(num_sections):
            start = i * chunk_size
            end = min(start + chunk_size - 1, total_pages - 1)
            chapters.append({
                "chapter_number": i + 1,
                "title": f"Section {i + 1}",
                "start_page": start,
                "end_page": end
            })
        return chapters

    # Filter out duplicate markers on adjacent pages (keep first)
    filtered_markers = []
    last_page = -10
    for marker in chapter_markers:
        if marker["page_num"] - last_page > 1:
            filtered_markers.append(marker)
            last_page = marker["page_num"]

    # If first marker doesn't start at page 0, insert a Preface/Introduction
    if filtered_markers and filtered_markers[0]["page_num"] > 0:
        filtered_markers.insert(0, {
            "title": "Introduction",
            "page_num": 0
        })

    for idx, marker in enumerate(filtered_markers):
        start = marker["page_num"]
        if idx < len(filtered_markers) - 1:
            end = filtered_markers[idx + 1]["page_num"] - 1
        else:
            end = total_pages - 1
            
        # Guarantee end page is valid
        end = max(start, end)
        
        chapters.append({
            "chapter_number": idx + 1,
            "title": marker["title"],
            "start_page": start,
            "end_page": end
        })

    return chapters

def split_into_paragraphs(text: str) -> List[str]:
    """
    Helper to split chapter text into logical paragraphs.
    """
    paragraphs = [p.strip() for p in text.split('\n\n') if p.strip()]
    if not paragraphs:
        # Fallback to single-newline split if no double-newlines
        paragraphs = [p.strip() for p in text.split('\n') if p.strip()]
    return paragraphs

def split_into_sentences(paragraph: str) -> List[str]:
    """
    Helper to split a paragraph into sentences.
    Uses regex that handles common abbreviation edge cases.
    """
    # Use separate fixed-width lookbehinds to prevent "look-behind requires fixed-width pattern" error
    sentence_end = re.compile(
        r'(?<!\bMr)(?<!\bSt)(?<!\bDr)(?<!\bMs)(?<!\bMrs)(?<!\bvs)(?<!\betc)(?<!\bVol)(?<!\be\.g)(?<!\bi\.e)'
        r'\b([.!?])\s+(?=[A-Z0-9])',
        re.IGNORECASE
    )
    
    # Place marker at sentence boundary
    marked_text = sentence_end.sub(r'\1<SPLIT>', paragraph)
    sentences = [s.strip() for s in marked_text.split('<SPLIT>') if s.strip()]
    return sentences
