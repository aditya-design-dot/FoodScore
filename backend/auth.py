import base64
import hashlib
import hmac
import os
import re
import secrets
from typing import Optional

from fastapi import HTTPException

PBKDF2_ITERATIONS = 200_000
USERNAME_RE = re.compile(r"^[a-z0-9_]{3,24}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
AVATAR_COLORS = {"sunset", "ocean", "emerald", "violet", "amber"}


def normalize_username(username: str) -> str:
    clean = username.strip().lower().lstrip("@")
    if not USERNAME_RE.match(clean):
        raise HTTPException(
            status_code=400,
            detail="Username must be 3-24 characters using letters, numbers, or underscores.",
        )
    return clean


def normalize_email(email: str) -> str:
    clean = email.strip().lower()
    if not EMAIL_RE.match(clean):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    return clean


def hash_password(password: str) -> str:
    if len(password) < 6:
        raise HTTPException(
            status_code=400, detail="Password must be at least 6 characters long."
        )
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    hash_b64 = base64.b64encode(digest).decode("ascii")
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt_b64}${hash_b64}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iter_str, salt_b64, hash_b64 = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = base64.b64decode(salt_b64.encode("ascii"))
        expected = base64.b64decode(hash_b64.encode("ascii"))
    except (ValueError, TypeError):
        return False

    actual = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, iterations
    )
    return hmac.compare_digest(actual, expected)


def serialize_user(row) -> dict:
    return {
        "id": row["id"],
        "username": row["username"],
        "email": row["email"],
        "display_name": row["display_name"],
        "bio": row["bio"] or "",
        "avatar_color": row["avatar_color"] or "sunset",
        "points": row["points"] or 0,
        "products_added": row["products_added"] or 0,
        "ratings_given": row["ratings_given"] or 0,
        "created_at": row["created_at"],
    }


def extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def create_auth_token(conn, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute(
        "INSERT INTO auth_tokens (token, user_id) VALUES (?, ?)",
        (token, user_id),
    )
    return token


def get_user_by_token(conn, token: str):
    row = conn.execute(
        """
        SELECT u.*
        FROM auth_tokens t
        JOIN users u ON u.id = t.user_id
        WHERE t.token = ?
        """,
        (token,),
    ).fetchone()
    if row:
        conn.execute(
            "UPDATE auth_tokens SET last_used_at = CURRENT_TIMESTAMP WHERE token = ?",
            (token,),
        )
    return row


def require_authenticated_user(conn, authorization: Optional[str]):
    token = extract_bearer_token(authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")
    user = get_user_by_token(conn, token)
    if not user:
        raise HTTPException(
            status_code=401, detail="Session expired. Please sign in again."
        )
    return user, token


def resolve_actor(
    conn,
    authorization: Optional[str],
    x_session_id: str,
    strict_auth: bool = False,
):
    """Resolve the active actor to either an authenticated user or a guest session.

    Returns (user_row_or_none, actor_session_id, user_id_or_none).
    """
    token = extract_bearer_token(authorization)
    if token:
        user = get_user_by_token(conn, token)
        if user:
            return user, f"user:{user['id']}", user["id"]
        if strict_auth:
            raise HTTPException(
                status_code=401, detail="Session expired. Please sign in again."
            )
    elif authorization and strict_auth:
        raise HTTPException(status_code=401, detail="Invalid authorization header.")

    guest_id = (x_session_id or "anonymous").strip() or "anonymous"
    return None, guest_id, None


def merge_guest_session_to_user(conn, guest_session_id: str, user_id: int) -> dict:
    """Merge a guest browser session's muffins, ratings, and votes into a user account."""
    guest_id = (guest_session_id or "").strip()
    if not guest_id or guest_id == "anonymous" or guest_id.startswith("user:"):
        return {"claimed_points": 0, "claimed_ratings": 0, "claimed_votes": 0}

    user_actor_id = f"user:{user_id}"

    sess = conn.execute(
        "SELECT points, products_added, ratings_given FROM sessions WHERE session_id = ?",
        (guest_id,),
    ).fetchone()

    claimed_points = 0
    if sess:
        claimed_points = sess["points"] or 0
        conn.execute(
            """
            UPDATE users
            SET points = points + ?,
                products_added = products_added + ?,
                ratings_given = ratings_given + ?
            WHERE id = ?
            """,
            (
                sess["points"] or 0,
                sess["products_added"] or 0,
                sess["ratings_given"] or 0,
                user_id,
            ),
        )
        conn.execute("DELETE FROM sessions WHERE session_id = ?", (guest_id,))

    rating_cur = conn.execute(
        """
        UPDATE ratings
        SET user_id = ?, session_id = ?
        WHERE session_id = ? AND user_id IS NULL
        """,
        (user_id, user_actor_id, guest_id),
    )
    claimed_ratings = rating_cur.rowcount or 0

    conn.execute(
        """
        UPDATE comments
        SET user_id = ?, session_id = ?
        WHERE session_id = ? AND user_id IS NULL
        """,
        (user_id, user_actor_id, guest_id),
    )

    user_row = conn.execute(
        "SELECT username FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    username = user_row["username"] if user_row else ""
    conn.execute(
        """
        UPDATE products
        SET created_by_user_id = ?, created_by_name = ?, created_by_session_id = ?
        WHERE created_by_session_id = ? AND created_by_user_id IS NULL
        """,
        (user_id, username, user_actor_id, guest_id),
    )

    guest_votes = conn.execute(
        "SELECT id, product_id FROM votes WHERE session_id = ?",
        (guest_id,),
    ).fetchall()

    claimed_votes = 0
    affected_products = set()
    for gv in guest_votes:
        existing_user_vote = conn.execute(
            "SELECT id FROM votes WHERE product_id = ? AND session_id = ?",
            (gv["product_id"], user_actor_id),
        ).fetchone()
        if existing_user_vote:
            conn.execute("DELETE FROM votes WHERE id = ?", (gv["id"],))
            affected_products.add(gv["product_id"])
        else:
            conn.execute(
                "UPDATE votes SET session_id = ?, user_id = ? WHERE id = ?",
                (user_actor_id, user_id, gv["id"]),
            )
            claimed_votes += 1

    for pid in affected_products:
        score_row = conn.execute(
            "SELECT COALESCE(SUM(vote), 0) AS vote_score FROM votes WHERE product_id = ?",
            (pid,),
        ).fetchone()
        conn.execute(
            "UPDATE products SET vote_score = ? WHERE id = ?",
            (score_row["vote_score"], pid),
        )

    return {
        "claimed_points": claimed_points,
        "claimed_ratings": claimed_ratings,
        "claimed_votes": claimed_votes,
    }
