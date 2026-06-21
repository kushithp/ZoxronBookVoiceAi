import re
import numpy as np
from typing import List, Dict, Any, Tuple

from app import database, llm_processor, pdf_processor

def index_book(book_id: str):
    """
    Chunks all chapters of a book into paragraphs, generates embeddings,
    and stores them in the database for search/RAG.
    """
    chapters = database.get_chapters(book_id)
    embeddings_to_save = []
    
    for ch in chapters:
        chapter_id = ch["id"]
        # Split chapter into paragraphs
        paragraphs = pdf_processor.split_into_paragraphs(ch["content"])
        
        for idx, para in enumerate(paragraphs):
            # Skip very short paragraphs (like page numbers or headers)
            if len(para.split()) < 5:
                continue
                
            # Generate embedding
            emb = llm_processor.generate_embedding(para)
            
            # Save chunk data (embed will be None if offline, which is fine)
            embeddings_to_save.append({
                "book_id": book_id,
                "chapter_id": chapter_id,
                "paragraph_index": idx,
                "text": para,
                "embedding": emb or []  # Empty list if offline
            })
            
    database.save_embeddings(embeddings_to_save)
    print(f"Book {book_id} indexed. Total passages: {len(embeddings_to_save)}")

def search_similar_passages(book_id: str, query: str, limit: int = 4) -> List[Dict[str, Any]]:
    """
    Searches the book for paragraphs similar to the query.
    If Ollama is online, uses vector cosine similarity.
    If Ollama is offline, falls back to keyword-matching search.
    """
    passages = database.get_embeddings_for_book(book_id)
    if not passages:
        return []
        
    query_emb = llm_processor.generate_embedding(query)
    
    # 1. Vector Search (if query embedding is successfully generated)
    if query_emb and len(query_emb) > 0:
        scored_passages = []
        q_vec = np.array(query_emb)
        
        for p in passages:
            p_emb = p.get("embedding")
            if p_emb and len(p_emb) == len(query_emb):
                p_vec = np.array(p_emb)
                # Compute Cosine Similarity
                dot = np.dot(q_vec, p_vec)
                q_norm = np.linalg.norm(q_vec)
                p_norm = np.linalg.norm(p_vec)
                
                similarity = float(dot / (q_norm * p_norm)) if (q_norm > 0 and p_norm > 0) else 0.0
                scored_passages.append((similarity, p))
                
        # Sort by similarity descending
        scored_passages.sort(key=lambda x: x[0], reverse=True)
        return [item[1] for item in scored_passages[:limit]]
        
    # 2. Keyword Search Fallback (if Ollama is offline or embedding fails)
    return keyword_search(passages, query, limit)

def keyword_search(passages: List[Dict[str, Any]], query: str, limit: int = 4) -> List[Dict[str, Any]]:
    """
    Ranks passages based on term matching frequency (case-insensitive keyword matching).
    """
    # Clean and split query words (ignore short words/stop words)
    stop_words = {"the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for", "with", "is", "was", "are", "of", "that", "this"}
    query_words = [w.lower() for w in re.findall(r'\b\w+\b', query) if w.lower() not in stop_words]
    
    if not query_words:
        # If query is only stop words, take any words
        query_words = [w.lower() for w in re.findall(r'\b\w+\b', query)]
        
    scored_passages = []
    for p in passages:
        score = 0
        text_lower = p["text"].lower()
        
        for word in query_words:
            # Add points for every occurrence
            score += text_lower.count(word)
            
            # Bonus points for exact phrase matching
            if len(query_words) > 1 and query.lower() in text_lower:
                score += 5
                
        if score > 0:
            scored_passages.append((score, p))
            
    # Sort by keyword score descending
    scored_passages.sort(key=lambda x: x[0], reverse=True)
    
    # Return top matches
    if scored_passages:
        return [item[1] for item in scored_passages[:limit]]
        
    # If absolutely no match, return first few paragraphs
    return passages[:limit]
