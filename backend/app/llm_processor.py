import requests
from typing import Dict, Any, List, Optional
from app import config

def is_ollama_online() -> bool:
    try:
        response = requests.get(f"{config.OLLAMA_BASE_URL}/api/tags", timeout=2)
        return response.status_code == 200
    except Exception:
        return False

def call_ollama(prompt: str, system_prompt: str = "") -> Optional[str]:
    """
    Sends a generation request to the local Ollama service.
    """
    if not is_ollama_online():
        return None
        
    url = f"{config.OLLAMA_BASE_URL}/api/generate"
    payload = {
        "model": config.OLLAMA_MODEL,
        "prompt": prompt,
        "system": system_prompt,
        "stream": False
    }
    
    try:
        response = requests.post(url, json=payload, timeout=30)
        if response.status_code == 200:
            return response.json().get("response")
        return None
    except Exception as e:
        print(f"Ollama call failed: {e}")
        return None

def generate_summary(text: str, summary_type: str) -> str:
    """
    Generates an AI summary based on type: "30s", "2m", or "detailed".
    """
    word_limits = {
        "30s": "around 50-70 words, focused on a quick overview",
        "2m": "around 150-200 words, capturing major plot points/concepts",
        "detailed": "around 400-500 words, detailing main sections, character movements, or key arguments"
    }
    
    limit_desc = word_limits.get(summary_type, "a concise summary")
    
    system_prompt = (
        "You are an expert literary assistant. Summarize the provided text block. "
        "Focus only on facts mentioned in the text. Do not invent details."
    )
    
    prompt = (
        f"Write a {summary_type} summary of the following book content. "
        f"The summary should be {limit_desc}.\n\n"
        f"Content:\n{text[:6000]}" # Limit input tokens to fit smaller context windows
    )
    
    summary = call_ollama(prompt, system_prompt)
    if summary:
        return summary.strip()
        
    # Heuristic Fallback (Extractive summary)
    return generate_extractive_fallback_summary(text, summary_type)

def generate_extractive_fallback_summary(text: str, summary_type: str) -> str:
    """
    Generates a fallback summary by extracting key sentences from the text.
    """
    paragraphs = [p.strip() for p in text.split('\n') if p.strip()]
    if not paragraphs:
        return "No text available to summarize."
        
    # Get first sentence of first few paragraphs
    sentences = []
    for p in paragraphs[:10]:
        first_sentence = p.split('.')[0] + "."
        if len(first_sentence) > 10:
            sentences.append(first_sentence)
            
    summary_intro = "[Ollama Offline Fallback Summary]\n\n"
    if summary_type == "30s":
        return summary_intro + " ".join(sentences[:3])
    elif summary_type == "2m":
        return summary_intro + " ".join(sentences[:6])
    else:
        return summary_intro + " ".join(sentences[:10]) + "\n\n(Install Ollama locally and pull Llama 3 to enable full neural summaries)."

def ask_book_question(context_chunks: List[str], question: str) -> str:
    """
    Answers a question about the book content using RAG (retrieved context).
    """
    context_text = "\n---\n".join(context_chunks)
    
    system_prompt = (
        "You are BookVoice AI, an assistant that answers questions about a book. "
        "You are provided with several relevant passages from the book. "
        "Answer the question using ONLY the provided passages. "
        "If the answer cannot be found in the passages, say: "
        "'Based on the pages scanned, I couldn't find a direct answer. "
        "Try asking something else or check another chapter.' "
        "Do not use general knowledge outside the provided book context."
    )
    
    prompt = (
        f"Relevant Book Passages:\n{context_text}\n\n"
        f"Question: {question}\n\n"
        f"Answer:"
    )
    
    answer = call_ollama(prompt, system_prompt)
    if answer:
        return answer.strip()
        
    # Fallback response when Ollama is offline
    matching_chunk = "No direct passage could be scanned."
    for chunk in context_chunks:
        # Check if question keywords match any passage
        keywords = [w.lower() for w in question.split() if len(w) > 4]
        if any(kw in chunk.lower() for kw in keywords):
            matching_chunk = chunk
            break
            
    return (
        "🤖 **BookVoice AI (Ollama Offline)**\n\n"
        "Ollama is currently offline on `http://localhost:11434`. To enable full AI Q&A, please start Ollama and run `ollama pull llama3`.\n\n"
        f"**Relevant snippet found via text search:**\n"
        f"\"{matching_chunk[:400]}...\""
    )

def generate_embedding(text: str) -> Optional[List[float]]:
    """
    Generates embedding for text using Ollama's embedding API.
    """
    if not is_ollama_online():
        return None
        
    url = f"{config.OLLAMA_BASE_URL}/api/embeddings"
    payload = {
        "model": config.EMBEDDING_MODEL,
        "prompt": text
    }
    
    try:
        response = requests.post(url, json=payload, timeout=5)
        if response.status_code == 200:
            return response.json().get("embedding")
        return None
    except Exception as e:
        # Fallback to nomic if llama3 is used but doesn't support embedding
        # Let's try config.OLLAMA_MODEL as fallback
        try:
            payload["model"] = config.OLLAMA_MODEL
            response = requests.post(url, json=payload, timeout=5)
            if response.status_code == 200:
                return response.json().get("embedding")
        except Exception:
            pass
        print(f"Ollama embedding failed: {e}")
        return None
