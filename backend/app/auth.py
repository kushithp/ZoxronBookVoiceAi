from datetime import datetime, timedelta
from typing import Dict, Any, Optional
import hashlib
import secrets
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from app import config, database

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password using SHA-256 with salt (stored as salt$hash)."""
    try:
        parts = hashed_password.split("$")
        if len(parts) != 2:
            return False
        salt, stored_hash = parts
        computed_hash = hashlib.sha256((salt + plain_password).encode("utf-8")).hexdigest()
        return computed_hash == stored_hash
    except Exception:
        return False

def get_password_hash(password: str) -> str:
    """Hash password using SHA-256 with a random salt. Returns salt$hash."""
    salt = secrets.token_hex(16)
    password_hash = hashlib.sha256((salt + password).encode("utf-8")).hexdigest()
    return f"{salt}${password_hash}"

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=config.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, config.JWT_SECRET, algorithm=config.JWT_ALGORITHM)
    return encoded_jwt

def decode_access_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, config.JWT_SECRET, algorithms=[config.JWT_ALGORITHM])
        return payload
    except jwt.PyJWTError:
        return None

def verify_firebase_token(id_token: str) -> Optional[Dict[str, Any]]:
    try:
        from firebase_admin import auth
        decoded_token = auth.verify_id_token(id_token)
        return decoded_token
    except Exception as e:
        print(f"Firebase token verification failed: {e}")
        return None

def get_current_user(token: str = Depends(oauth2_scheme)) -> Dict[str, Any]:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    if not token:
        raise credentials_exception
        
    if config.DB_MODE == "firebase":
        decoded_token = verify_firebase_token(token)
        if not decoded_token:
            raise credentials_exception
        
        # Format user object from Firebase token
        user_id = decoded_token.get("uid")
        user = database.get_user_by_id(user_id)
        if not user:
            # Create user document if it doesn't exist yet (first-time Google login, etc.)
            user = {
                "id": user_id,
                "email": decoded_token.get("email"),
                "full_name": decoded_token.get("name", ""),
            }
            database.save_user(user)
        return user
    else:
        # Local JWT validation
        payload = decode_access_token(token)
        if payload is None:
            raise credentials_exception
            
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
            
        user = database.get_user_by_id(user_id)
        if user is None:
            raise credentials_exception
            
        return user
