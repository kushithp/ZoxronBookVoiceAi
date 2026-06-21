import os
import urllib.request
import zipfile
import subprocess
import shutil
import hashlib
import platform
import tarfile
from pathlib import Path
from typing import Dict, Any, Tuple, Optional

from app import config

# Voice category to Piper voice mapping
VOICES_MAP = {
    "narrator_male": {
        "name": "en_US-ryan-medium",
        "onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/ryan/medium/en_US-ryan-medium.onnx",
        "json": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/ryan/medium/en_US-ryan-medium.onnx.json"
    },
    "narrator_female": {
        "name": "en_US-lessac-medium",
        "onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/lessac/medium/en_US-lessac-medium.onnx",
        "json": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/lessac/medium/en_US-lessac-medium.onnx.json"
    },
    "calm_voice": {
        "name": "en_US-amy-medium",
        "onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/amy/medium/en_US-amy-medium.onnx",
        "json": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/amy/medium/en_US-amy-medium.onnx.json"
    },
    "deep_voice": {
        "name": "en_US-joe-medium",
        "onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/joe/medium/en_US-joe-medium.onnx",
        "json": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/joe/medium/en_US-joe-medium.onnx.json"
    },
    "friendly_voice": {
        "name": "en_US-kristin-medium",
        "onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/kristin/medium/en_US-kristin-medium.onnx",
        "json": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/kristin/medium/en_US-kristin-medium.onnx.json"
    },
    "energetic_voice": {
        "name": "en_US-ljspeech-medium",
        "onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/ljspeech/medium/en_US-ljspeech-medium.onnx",
        "json": "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/ljspeech/medium/en_US-ljspeech-medium.onnx.json"
    }
}

# Add alias fallbacks
VOICES_MAP["professional_male"] = VOICES_MAP["narrator_male"]
VOICES_MAP["professional_female"] = VOICES_MAP["narrator_female"]

def get_piper_exe_path() -> Path:
    system = platform.system()
    if system == "Windows":
        primary = config.PIPER_DIR / "piper.exe"
        nested = config.PIPER_DIR / "piper" / "piper.exe"
        if primary.exists():
            return primary
        return nested
    else:
        # Linux / macOS
        primary = config.PIPER_DIR / "piper" / "piper"
        nested = config.PIPER_DIR / "piper"
        if primary.exists():
            return primary
        return nested

import threading
download_lock = threading.Lock()

def ensure_piper_installed():
    """
    Checks if Piper is installed. If not, downloads and extracts the correct OS binary.
    """
    piper_exe = get_piper_exe_path()
    if piper_exe.exists():
        return True

    with download_lock:
        piper_exe = get_piper_exe_path()
        if piper_exe.exists():
            return True
            
        system = platform.system()
        print(f"Piper TTS not found for {system}. Initiating download...")
        
        if system == "Windows":
            zip_url = "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip"
            temp_file = config.BIN_DIR / "piper.zip"
        elif system == "Linux":
            zip_url = "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_amd64.tar.gz"
            temp_file = config.BIN_DIR / "piper.tar.gz"
        elif system == "Darwin":
            zip_url = "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_macos_x86_64.tar.gz"
            temp_file = config.BIN_DIR / "piper.tar.gz"
        else:
            print(f"Unsupported OS: {system}")
            return False
            
        try:
            # Clean up any residual files if they exist
            if temp_file.exists():
                try:
                    os.remove(temp_file)
                except Exception:
                    pass
            
            # Download archive
            urllib.request.urlretrieve(zip_url, temp_file)
            
            # Extract archive based on file type
            if temp_file.name.endswith(".zip"):
                with zipfile.ZipFile(temp_file, 'r') as zip_ref:
                    zip_ref.extractall(config.PIPER_DIR)
            elif temp_file.name.endswith(".tar.gz"):
                with tarfile.open(temp_file, 'r:gz') as tar_ref:
                    tar_ref.extractall(config.PIPER_DIR)
                    
            # Clean up temp file
            if temp_file.exists():
                os.remove(temp_file)
                
            # Make binary executable on Linux/macOS
            extracted_exe = get_piper_exe_path()
            if system != "Windows" and extracted_exe.exists():
                extracted_exe.chmod(extracted_exe.stat().st_mode | 0o111)
                
            print(f"Piper TTS binary for {system} downloaded and installed successfully.")
            return True
        except Exception as e:
            print(f"Error downloading Piper TTS binary: {e}")
            if temp_file.exists():
                try:
                    os.remove(temp_file)
                except Exception:
                    pass
            return False

def ensure_voice_downloaded(voice_category: str) -> Tuple[Optional[Path], Optional[Path]]:
    """
    Ensures that the ONNX model and JSON config for a given voice category exist.
    Downloads them on-demand if missing.
    """
    category = voice_category.lower()
    if category not in VOICES_MAP:
        category = "narrator_female" # Default voice

    voice_info = VOICES_MAP[category]
    voice_name = voice_info["name"]
    
    voice_dir = config.PIPER_DIR / "voices"
    voice_dir.mkdir(parents=True, exist_ok=True)
    
    onnx_path = voice_dir / f"{voice_name}.onnx"
    json_path = voice_dir / f"{voice_name}.onnx.json"
    
    with download_lock:
        if onnx_path.exists() and json_path.exists():
            return onnx_path, json_path
            
        print(f"Voice model '{voice_name}' not found. Downloading on-demand...")
        try:
            # Download ONNX
            urllib.request.urlretrieve(voice_info["onnx"], onnx_path)
            # Download JSON config
            urllib.request.urlretrieve(voice_info["json"], json_path)
            print(f"Voice model '{voice_name}' downloaded successfully.")
            return onnx_path, json_path
        except Exception as e:
            print(f"Error downloading voice files for {voice_name}: {e}")
            # Clean up half-downloaded files
            if onnx_path.exists(): os.remove(onnx_path)
            if json_path.exists(): os.remove(json_path)
            return None, None

def generate_speech(text: str, chapter_id: str, voice_category: str = "narrator_female") -> str:
    """
    Generates a speech audio file for a given text block.
    Returns the absolute path to the cached audio file.
    """
    # 1. Check Cache First
    # Create unique filename based on chapter and voice name
    voice_info = VOICES_MAP.get(voice_category.lower(), VOICES_MAP["narrator_female"])
    voice_name = voice_info["name"]
    
    # Hash the text to ensure uniqueness if text changes
    text_hash = hashlib.md5(text.encode('utf-8')).hexdigest()[:8]
    cached_filename = f"ch_{chapter_id}_{voice_name}_{text_hash}.wav"
    cached_path = config.AUDIO_CACHE_DIR / cached_filename
    
    if cached_path.exists() and cached_path.stat().st_size > 0:
        return str(cached_path)

    # 2. Ensure Piper CLI and Voice files are present
    piper_installed = ensure_piper_installed()
    onnx_path, json_path = ensure_voice_downloaded(voice_category)
    
    if not piper_installed or not onnx_path:
        # Fallback: if Piper setup fails (e.g. offline), we will generate a dummy audio file
        # so the app doesn't crash, or raise an error.
        print("TTS Generation Fallback: Mocking audio output.")
        return create_mock_audio(cached_path)
        
    # 3. Invoke Piper executable via subprocess
    # Remove any corrupted/empty/partial file from a previous run before executing Piper
    if cached_path.exists():
        try:
            os.remove(cached_path)
        except Exception:
            pass

    piper_exe = get_piper_exe_path()
    cmd = [
        str(piper_exe),
        "--model", str(onnx_path),
        "--config", str(json_path),
        "--output_file", str(cached_path)
    ]
    
    try:
        # Feed the chapter text directly via stdin
        process = subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8"
        )
        
        stdout, stderr = process.communicate(input=text)
        
        if process.returncode != 0:
            print(f"Piper error (Exit {process.returncode}): {stderr}")
            # Fallback to mock audio
            return create_mock_audio(cached_path)
            
        return str(cached_path)
    except Exception as e:
        print(f"Subprocess call to Piper failed: {e}")
        return create_mock_audio(cached_path)

def create_mock_audio(output_path: Path) -> str:
    """
    Creates a tiny, silent or beep WAV file as a fallback 
    so the app remains testable even if offline or binary execution fails.
    """
    import wave
    import struct
    
    # Check if file exists and is not empty, don't overwrite if it does
    if output_path.exists() and output_path.stat().st_size > 0:
        return str(output_path)
        
    # If a 0-byte or corrupted file exists, delete it first to write clean wave data
    if output_path.exists():
        try:
            os.remove(output_path)
        except Exception:
            pass
        
    # Write a simple 1-second silent WAV
    sample_rate = 16000
    duration = 1.0  # seconds
    
    with wave.open(str(output_path), 'w') as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        
        # 1 second of silence (zeros)
        for _ in range(int(sample_rate * duration)):
            data = struct.pack('<h', 0)
            wav.writeframesraw(data)
            
    return str(output_path)
