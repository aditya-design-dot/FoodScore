import re
import secrets
import sqlite3
from typing import Literal, Optional
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from auth import (
    AVATAR_COLORS,
    create_auth_token,
    hash_password,
    merge_guest_session_to_user,
    normalize_email,
    normalize_username,
    require_authenticated_user,
    resolve_actor,
    serialize_user,
    verify_password,
)
from database import get_connection, init_db
from scoring import calculate_nutrition_score, calculate_community_score
from nutrition_sources import (
    search_open_food_facts,
    search_brand_assets,
)

app = FastAPI(title="FoodScore API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

init_db()


def normalize_name(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", name.strip().lower())


def core_product_name(name: str) -> str:
    """Strip optional 'Brand - ' prefix for stricter duplicate checking."""
    parts = name.split(" - ", 1)
    tail = parts[1] if len(parts) == 2 else parts[0]
    return normalize_name(tail)


class ProductCreate(BaseModel):
    name: str
    category: str
    price: Optional[float] = Field(default=None, ge=0)
    description: str = ""
    image_url: str = ""
    barcode: str = ""
    nutrition_source: str = "Open Food Facts"
    calories: float = 0
    protein: float = 0
    carbs: float = 0
    fat: float = 0
    sugar: float = 0
    fiber: float = 0
    sodium: float = 0


class RatingCreate(BaseModel):
    affordability: int = Field(default=0, ge=0, le=5)
    availability: int = Field(ge=1, le=5)
    taste: int = Field(ge=1, le=5)
    convenience: int = Field(ge=1, le=5)
    portion_size: int = Field(ge=1, le=5)
    comment: str = ""


class CommentCreate(BaseModel):
    body: str


class StoreRedeemRequest(BaseModel):
    item_id: str


class VoteCreate(BaseModel):
    vote: Literal[-1, 1]


STORE_ITEMS = [
    {
        "id": "food-makhana",
        "name": "Gourmet Peri-Peri Makhana Jar",
        "item_type": "Food Product",
        "muffins_cost": 120,
        "badge": "Snack Jar",
        "description": "Crunchy roasted foxnuts dusted with tangy peri-peri spice.",
    },
    {
        "id": "food-protein-trio",
        "name": "Artisan Protein Bar Trio",
        "item_type": "Food Product",
        "muffins_cost": 220,
        "badge": "3-Pack",
        "description": "Sample box of three top community-rated dark chocolate protein bars.",
    },
    {
        "id": "food-breakfast",
        "name": "Morning Oats & Nut Butter Kit",
        "item_type": "Food Product",
        "muffins_cost": 320,
        "badge": "Breakfast Kit",
        "description": "High-protein rolled oats paired with crunchy unsweetened peanut butter.",
    },
    {
        "id": "food-sampler",
        "name": "Foodie Mystery Tasting Crate",
        "item_type": "Food Product",
        "muffins_cost": 450,
        "badge": "Curated Box",
        "description": "5 trending packaged snacks handpicked from this week's FoodScore chart.",
    },
    {
        "id": "gc-blinkit",
        "name": "₹100 Blinkit Snack Voucher",
        "item_type": "Gift Card",
        "muffins_cost": 350,
        "badge": "₹100 Card",
        "description": "Demo gift card code for quick grocery & late-night snack runs.",
    },
    {
        "id": "gc-instamart",
        "name": "₹150 Swiggy Instamart Card",
        "item_type": "Gift Card",
        "muffins_cost": 500,
        "badge": "₹150 Card",
        "description": "Demo digital voucher redeemable on instant pantry staples.",
    },
    {
        "id": "gc-bigbasket",
        "name": "₹250 BigBasket Pantry Card",
        "item_type": "Gift Card",
        "muffins_cost": 800,
        "badge": "₹250 Card",
        "description": "Demo gift card for weekly oats, dairy, and healthy snack hauls.",
    },
    {
        "id": "gc-zomato",
        "name": "₹500 Zomato Foodie Pass",
        "item_type": "Gift Card",
        "muffins_cost": 1500,
        "badge": "₹500 Card",
        "description": "Demo foodie reward pass for weekend treats and dining.",
    },
]
STORE_ITEMS_BY_ID = {item["id"]: item for item in STORE_ITEMS}


class RegisterRequest(BaseModel):
    username: str
    email: str
    display_name: str
    password: str
    avatar_color: str = "sunset"
    claim_guest: bool = True


class LoginRequest(BaseModel):
    identifier: str
    password: str
    claim_guest: bool = False


class ProfileUpdateRequest(BaseModel):
    display_name: Optional[str] = None
    username: Optional[str] = None
    email: Optional[str] = None
    bio: Optional[str] = None
    avatar_color: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class DeleteAccountRequest(BaseModel):
    password: str


def award_muffins(conn, session_id: str, muffins: int, added: int = 0, rated: int = 0):
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO sessions (session_id, points, products_added, ratings_given)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(session_id) DO UPDATE SET
            points = points + excluded.points,
            products_added = products_added + excluded.products_added,
            ratings_given = ratings_given + excluded.ratings_given
        """,
        (session_id, muffins, added, rated),
    )


def award_muffins_for_actor(
    conn,
    actor_session_id: str,
    user_id: Optional[int],
    muffins: int,
    added: int = 0,
    rated: int = 0,
):
    if user_id is not None:
        conn.execute(
            """
            UPDATE users
            SET points = points + ?,
                products_added = products_added + ?,
                ratings_given = ratings_given + ?
            WHERE id = ?
            """,
            (muffins, added, rated, user_id),
        )
    else:
        award_muffins(conn, actor_session_id, muffins, added=added, rated=rated)


def get_user_with_vote_counts(conn, user_row) -> dict:
    data = serialize_user(user_row)
    vote_counts = conn.execute(
        """
        SELECT
            COALESCE(SUM(CASE WHEN vote = 1 THEN 1 ELSE 0 END), 0) AS upvotes_cast,
            COALESCE(SUM(CASE WHEN vote = -1 THEN 1 ELSE 0 END), 0) AS downvotes_cast
        FROM votes
        WHERE user_id = ?
        """,
        (user_row["id"],),
    ).fetchone()
    followers_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM follows WHERE followed_user_id = ?",
        (user_row["id"],),
    ).fetchone()
    following_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM follows WHERE follower_user_id = ?",
        (user_row["id"],),
    ).fetchone()
    data["upvotes_cast"] = vote_counts["upvotes_cast"] if vote_counts else 0
    data["downvotes_cast"] = vote_counts["downvotes_cast"] if vote_counts else 0
    data["followers_count"] = followers_row["cnt"] if followers_row else 0
    data["following_count"] = following_row["cnt"] if following_row else 0
    return data


@app.post("/api/auth/register")
def register_account(
    payload: RegisterRequest, x_session_id: str = Header(default="anonymous")
):
    username = normalize_username(payload.username)
    email = normalize_email(payload.email)
    display_name = payload.display_name.strip()
    if len(display_name) < 2 or len(display_name) > 40:
        raise HTTPException(
            status_code=400, detail="Display name must be between 2 and 40 characters."
        )
    avatar_color = (
        payload.avatar_color if payload.avatar_color in AVATAR_COLORS else "sunset"
    )
    password_hash = hash_password(payload.password)

    conn = get_connection()
    existing_user = conn.execute(
        "SELECT id, username, email FROM users WHERE username = ? OR email = ?",
        (username, email),
    ).fetchone()
    if existing_user:
        conn.close()
        if existing_user["username"] == username:
            raise HTTPException(
                status_code=409, detail=f'Username "@{username}" is already taken.'
            )
        raise HTTPException(
            status_code=409, detail=f'Email "{email}" is already registered.'
        )

    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO users (username, email, display_name, bio, avatar_color, password_hash)
        VALUES (?, ?, ?, '', ?, ?)
        """,
        (username, email, display_name, avatar_color, password_hash),
    )
    user_id = cur.lastrowid

    claim_summary = {"claimed_points": 0, "claimed_ratings": 0, "claimed_votes": 0}
    if payload.claim_guest:
        claim_summary = merge_guest_session_to_user(conn, x_session_id, user_id)

    token = create_auth_token(conn, user_id)
    conn.commit()
    user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    user_data = get_user_with_vote_counts(conn, user_row)
    conn.close()
    return {"token": token, "user": user_data, "claimed": claim_summary}


@app.post("/api/auth/login")
def login_account(
    payload: LoginRequest, x_session_id: str = Header(default="anonymous")
):
    identifier = payload.identifier.strip().lower().lstrip("@")
    if not identifier or not payload.password:
        raise HTTPException(
            status_code=400, detail="Username or email and password are required."
        )

    conn = get_connection()
    user_row = conn.execute(
        "SELECT * FROM users WHERE username = ? OR email = ?",
        (identifier, payload.identifier.strip().lower()),
    ).fetchone()
    if not user_row or not verify_password(payload.password, user_row["password_hash"]):
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid credentials.")

    claim_summary = {"claimed_points": 0, "claimed_ratings": 0, "claimed_votes": 0}
    if payload.claim_guest:
        claim_summary = merge_guest_session_to_user(conn, x_session_id, user_row["id"])

    token = create_auth_token(conn, user_row["id"])
    conn.commit()
    refreshed = conn.execute(
        "SELECT * FROM users WHERE id = ?", (user_row["id"],)
    ).fetchone()
    user_data = get_user_with_vote_counts(conn, refreshed)
    conn.close()
    return {"token": token, "user": user_data, "claimed": claim_summary}


@app.post("/api/auth/logout")
def logout_account(authorization: Optional[str] = Header(default=None)):
    conn = get_connection()
    _, token = require_authenticated_user(conn, authorization)
    conn.execute("DELETE FROM auth_tokens WHERE token = ?", (token,))
    conn.commit()
    conn.close()
    return {"ok": True}


@app.get("/api/auth/me")
def get_my_account(authorization: Optional[str] = Header(default=None)):
    conn = get_connection()
    user_row, _ = require_authenticated_user(conn, authorization)
    user_data = get_user_with_vote_counts(conn, user_row)
    conn.commit()
    conn.close()
    return {"user": user_data}


@app.patch("/api/auth/me")
def update_my_profile(
    payload: ProfileUpdateRequest, authorization: Optional[str] = Header(default=None)
):
    conn = get_connection()
    user_row, _ = require_authenticated_user(conn, authorization)

    updates = {}
    if payload.display_name is not None:
        clean_dn = payload.display_name.strip()
        if len(clean_dn) < 2 or len(clean_dn) > 40:
            conn.close()
            raise HTTPException(
                status_code=400,
                detail="Display name must be between 2 and 40 characters.",
            )
        updates["display_name"] = clean_dn

    if payload.username is not None:
        try:
            clean_un = normalize_username(payload.username)
        except HTTPException:
            conn.close()
            raise
        conflict = conn.execute(
            "SELECT id FROM users WHERE username = ? AND id != ?",
            (clean_un, user_row["id"]),
        ).fetchone()
        if conflict:
            conn.close()
            raise HTTPException(
                status_code=409, detail=f'Username "@{clean_un}" is already taken.'
            )
        updates["username"] = clean_un

    if payload.email is not None:
        try:
            clean_em = normalize_email(payload.email)
        except HTTPException:
            conn.close()
            raise
        conflict = conn.execute(
            "SELECT id FROM users WHERE email = ? AND id != ?",
            (clean_em, user_row["id"]),
        ).fetchone()
        if conflict:
            conn.close()
            raise HTTPException(
                status_code=409, detail=f'Email "{clean_em}" is already registered.'
            )
        updates["email"] = clean_em

    if payload.bio is not None:
        clean_bio = payload.bio.strip()
        if len(clean_bio) > 200:
            conn.close()
            raise HTTPException(
                status_code=400, detail="Bio cannot exceed 200 characters."
            )
        updates["bio"] = clean_bio

    if payload.avatar_color is not None:
        if payload.avatar_color not in AVATAR_COLORS:
            conn.close()
            raise HTTPException(status_code=400, detail="Invalid avatar color theme.")
        updates["avatar_color"] = payload.avatar_color

    if updates:
        set_clause = ", ".join(f"{col} = ?" for col in updates.keys())
        values = list(updates.values()) + [user_row["id"]]
        try:
            conn.execute(f"UPDATE users SET {set_clause} WHERE id = ?", values)
        except sqlite3.IntegrityError:
            conn.close()
            raise HTTPException(
                status_code=409, detail="Username or email is already in use."
            )
        if "username" in updates:
            conn.execute(
                "UPDATE products SET created_by_name = ? WHERE created_by_user_id = ?",
                (updates["username"], user_row["id"]),
            )

    conn.commit()
    refreshed = conn.execute(
        "SELECT * FROM users WHERE id = ?", (user_row["id"],)
    ).fetchone()
    user_data = get_user_with_vote_counts(conn, refreshed)
    conn.close()
    return {"user": user_data}


@app.post("/api/auth/change-password")
def change_my_password(
    payload: ChangePasswordRequest, authorization: Optional[str] = Header(default=None)
):
    conn = get_connection()
    user_row, current_token = require_authenticated_user(conn, authorization)
    if not verify_password(payload.current_password, user_row["password_hash"]):
        conn.close()
        raise HTTPException(status_code=400, detail="Current password is incorrect.")

    try:
        new_hash = hash_password(payload.new_password)
    except HTTPException:
        conn.close()
        raise

    conn.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        (new_hash, user_row["id"]),
    )
    conn.execute(
        "DELETE FROM auth_tokens WHERE user_id = ? AND token != ?",
        (user_row["id"], current_token),
    )
    conn.commit()
    conn.close()
    return {"ok": True}


@app.post("/api/auth/claim-guest")
def claim_guest_progress(
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    user_row, _ = require_authenticated_user(conn, authorization)
    summary = merge_guest_session_to_user(conn, x_session_id, user_row["id"])
    conn.commit()
    refreshed = conn.execute(
        "SELECT * FROM users WHERE id = ?", (user_row["id"],)
    ).fetchone()
    user_data = get_user_with_vote_counts(conn, refreshed)
    conn.close()
    return {"user": user_data, "claimed": summary}


@app.delete("/api/auth/me")
def delete_my_account(
    payload: DeleteAccountRequest, authorization: Optional[str] = Header(default=None)
):
    conn = get_connection()
    user_row, _ = require_authenticated_user(conn, authorization)
    if not verify_password(payload.password, user_row["password_hash"]):
        conn.close()
        raise HTTPException(status_code=400, detail="Password is incorrect.")

    user_id = user_row["id"]
    user_actor_id = f"user:{user_id}"

    affected_products = [
        r["product_id"]
        for r in conn.execute(
            "SELECT DISTINCT product_id FROM votes WHERE user_id = ? OR session_id = ?",
            (user_id, user_actor_id),
        ).fetchall()
    ]

    conn.execute(
        "DELETE FROM votes WHERE user_id = ? OR session_id = ?",
        (user_id, user_actor_id),
    )
    for pid in affected_products:
        score_row = conn.execute(
            "SELECT COALESCE(SUM(vote), 0) AS vote_score FROM votes WHERE product_id = ?",
            (pid,),
        ).fetchone()
        conn.execute(
            "UPDATE products SET vote_score = ? WHERE id = ?",
            (score_row["vote_score"], pid),
        )

    conn.execute(
        "UPDATE products SET created_by_user_id = NULL, created_by_name = '' WHERE created_by_user_id = ?",
        (user_id,),
    )
    conn.execute(
        "UPDATE ratings SET user_id = NULL, session_id = 'deleted_user' WHERE user_id = ?",
        (user_id,),
    )
    conn.execute(
        "UPDATE comments SET user_id = NULL, author_name = 'Former Foodie' WHERE user_id = ?",
        (user_id,),
    )
    conn.execute("DELETE FROM auth_tokens WHERE user_id = ?", (user_id,))
    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()
    return {"ok": True}


def _build_actor_activity(
    conn, actor_session_id: str, user_id: Optional[int]
) -> dict:
    if user_id is not None:
        products = [
            dict(r)
            for r in conn.execute(
                """
                SELECT * FROM products
                WHERE created_by_user_id = ?
                ORDER BY created_at DESC, id DESC
                """,
                (user_id,),
            ).fetchall()
        ]
        ratings = [
            dict(r)
            for r in conn.execute(
                """
                SELECT
                    r.*,
                    p.name AS product_name,
                    p.category AS product_category,
                    p.image_url AS product_image_url,
                    p.nutrition_score AS product_nutrition_score,
                    p.community_score AS product_community_score
                FROM ratings r
                JOIN products p ON p.id = r.product_id
                WHERE r.user_id = ?
                ORDER BY r.created_at DESC
                """,
                (user_id,),
            ).fetchall()
        ]
        votes = [
            dict(r)
            for r in conn.execute(
                """
                SELECT v.vote, p.*
                FROM votes v
                JOIN products p ON p.id = v.product_id
                WHERE v.user_id = ?
                ORDER BY v.id DESC
                """,
                (user_id,),
            ).fetchall()
        ]
        following = [
            dict(r)
            for r in conn.execute(
                """
                SELECT
                    u.id,
                    u.username,
                    u.display_name,
                    u.avatar_color,
                    u.bio,
                    (SELECT COUNT(*) FROM follows WHERE followed_user_id = u.id) AS followers_count
                FROM follows f
                JOIN users u ON u.id = f.followed_user_id
                WHERE f.follower_user_id = ?
                ORDER BY f.created_at DESC
                """,
                (user_id,),
            ).fetchall()
        ]
    else:
        products = [
            dict(r)
            for r in conn.execute(
                """
                SELECT * FROM products
                WHERE created_by_user_id IS NULL AND created_by_session_id = ?
                ORDER BY created_at DESC, id DESC
                """,
                (actor_session_id,),
            ).fetchall()
        ]
        ratings = [
            dict(r)
            for r in conn.execute(
                """
                SELECT
                    r.*,
                    p.name AS product_name,
                    p.category AS product_category,
                    p.image_url AS product_image_url,
                    p.nutrition_score AS product_nutrition_score,
                    p.community_score AS product_community_score
                FROM ratings r
                JOIN products p ON p.id = r.product_id
                WHERE r.user_id IS NULL AND r.session_id = ?
                ORDER BY r.created_at DESC
                """,
                (actor_session_id,),
            ).fetchall()
        ]
        votes = [
            dict(r)
            for r in conn.execute(
                """
                SELECT v.vote, p.*
                FROM votes v
                JOIN products p ON p.id = v.product_id
                WHERE v.user_id IS NULL AND v.session_id = ?
                ORDER BY v.id DESC
                """,
                (actor_session_id,),
            ).fetchall()
        ]
        following = []

    return {
        "products": products,
        "ratings": ratings,
        "votes": votes,
        "following": following,
    }


@app.get("/api/auth/activity")
def get_my_activity(authorization: Optional[str] = Header(default=None)):
    conn = get_connection()
    user_row, _ = require_authenticated_user(conn, authorization)
    activity = _build_actor_activity(conn, f"user:{user_row['id']}", user_row["id"])
    conn.close()
    return activity


@app.get("/api/session/activity")
def get_session_activity(
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    _, actor_session_id, user_id = resolve_actor(conn, authorization, x_session_id)
    activity = _build_actor_activity(conn, actor_session_id, user_id)
    conn.commit()
    conn.close()
    return activity


@app.post("/api/users/{target_user_id}/follow")
def toggle_follow_user(
    target_user_id: int,
    authorization: Optional[str] = Header(default=None),
):
    conn = get_connection()
    try:
        user_row, _ = require_authenticated_user(conn, authorization)
        if user_row["id"] == target_user_id:
            raise HTTPException(
                status_code=400, detail="You cannot follow your own account."
            )
        target = conn.execute(
            "SELECT id, username, display_name FROM users WHERE id = ?",
            (target_user_id,),
        ).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Account not found.")

        existing = conn.execute(
            "SELECT id FROM follows WHERE follower_user_id = ? AND followed_user_id = ?",
            (user_row["id"], target_user_id),
        ).fetchone()
        if existing:
            conn.execute("DELETE FROM follows WHERE id = ?", (existing["id"],))
            following = False
        else:
            conn.execute(
                "INSERT INTO follows (follower_user_id, followed_user_id) VALUES (?, ?)",
                (user_row["id"], target_user_id),
            )
            following = True

        followers_count = conn.execute(
            "SELECT COUNT(*) AS cnt FROM follows WHERE followed_user_id = ?",
            (target_user_id,),
        ).fetchone()["cnt"]
        conn.commit()
        return {
            "following": following,
            "followers_count": followers_count,
            "target_user_id": target_user_id,
        }
    finally:
        conn.close()


@app.get("/api/session")
def get_session_stats(
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    user_row, actor_session_id, _ = resolve_actor(conn, authorization, x_session_id)
    guest_row = conn.execute(
        "SELECT points, products_added, ratings_given FROM sessions WHERE session_id = ?",
        (x_session_id,),
    ).fetchone()
    guest_points = guest_row["points"] if guest_row else 0

    if user_row:
        user_data = get_user_with_vote_counts(conn, user_row)
        conn.commit()
        conn.close()
        return {
            "session_id": actor_session_id,
            "points": user_data["points"],
            "products_added": user_data["products_added"],
            "ratings_given": user_data["ratings_given"],
            "authenticated": True,
            "user": user_data,
            "guest_points": guest_points,
        }

    conn.close()
    if not guest_row:
        return {
            "session_id": x_session_id,
            "points": 0,
            "products_added": 0,
            "ratings_given": 0,
            "authenticated": False,
            "user": None,
            "guest_points": 0,
        }
    return {
        "session_id": x_session_id,
        "points": guest_row["points"],
        "products_added": guest_row["products_added"],
        "ratings_given": guest_row["ratings_given"],
        "authenticated": False,
        "user": None,
        "guest_points": guest_points,
    }


def _attach_product_discussions(conn, product_dicts: list[dict]) -> list[dict]:
    if not product_dicts:
        return product_dicts
    ids = [p["id"] for p in product_dicts]
    placeholders = ",".join("?" for _ in ids)

    comment_rows = conn.execute(
        f"""
        SELECT c.*, u.username AS author_username
        FROM comments c
        LEFT JOIN users u ON u.id = c.user_id
        WHERE c.product_id IN ({placeholders})
        ORDER BY c.created_at DESC, c.id DESC
        """,
        ids,
    ).fetchall()

    comments_by_pid: dict[int, list[dict]] = {pid: [] for pid in ids}
    for cr in comment_rows:
        comments_by_pid[cr["product_id"]].append(dict(cr))

    for p in product_dicts:
        p["comments"] = comments_by_pid.get(p["id"], [])
        p["comment_count"] = len(p["comments"])
    return product_dicts


def _enrich_products(
    conn, product_dicts: list[dict], viewer_user_id: Optional[int] = None
) -> list[dict]:
    if not product_dicts:
        return product_dicts

    uploader_ids = list(
        {
            p["created_by_user_id"]
            for p in product_dicts
            if p.get("created_by_user_id") is not None
        }
    )

    users_map: dict[int, dict] = {}
    followers_count_map: dict[int, int] = {}
    following_set: set[int] = set()

    if uploader_ids:
        placeholders = ",".join("?" for _ in uploader_ids)
        for ur in conn.execute(
            f"SELECT id, username, display_name, avatar_color FROM users WHERE id IN ({placeholders})",
            uploader_ids,
        ).fetchall():
            users_map[ur["id"]] = dict(ur)

        for fr in conn.execute(
            f"SELECT followed_user_id, COUNT(*) AS cnt FROM follows WHERE followed_user_id IN ({placeholders}) GROUP BY followed_user_id",
            uploader_ids,
        ).fetchall():
            followers_count_map[fr["followed_user_id"]] = fr["cnt"]

        if viewer_user_id is not None:
            for fl in conn.execute(
                f"SELECT followed_user_id FROM follows WHERE follower_user_id = ? AND followed_user_id IN ({placeholders})",
                [viewer_user_id, *uploader_ids],
            ).fetchall():
                following_set.add(fl["followed_user_id"])

    for p in product_dicts:
        uid = p.get("created_by_user_id")
        if uid is not None and uid in users_map:
            u = users_map[uid]
            p["created_by_name"] = u["username"]
            p["created_by_display_name"] = u["display_name"]
            p["created_by_avatar_color"] = u["avatar_color"] or "sunset"
            p["created_by_is_guest"] = False
            p["uploader_followers_count"] = followers_count_map.get(uid, 0)
            p["is_following_uploader"] = uid in following_set
        elif p.get("created_by_session_id"):
            p["created_by_display_name"] = "Guest Foodie"
            p["created_by_avatar_color"] = "sunset"
            p["created_by_is_guest"] = True
            p["uploader_followers_count"] = 0
            p["is_following_uploader"] = False
        else:
            p["created_by_display_name"] = "FoodScore Curated"
            p["created_by_avatar_color"] = "amber"
            p["created_by_is_guest"] = False
            p["uploader_followers_count"] = 0
            p["is_following_uploader"] = False

    return product_dicts


@app.get("/api/products")
def list_products(
    q: str = "",
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    _, actor_session_id, viewer_user_id = resolve_actor(
        conn, authorization, x_session_id
    )
    if q.strip():
        like = f"%{q.strip().lower()}%"
        rows = conn.execute(
            """
            SELECT
                p.*,
                COALESCE(v.vote, 0) AS user_vote,
                COALESCE((SELECT COUNT(*) FROM votes WHERE product_id = p.id AND vote = 1), 0) AS upvotes,
                COALESCE((SELECT COUNT(*) FROM votes WHERE product_id = p.id AND vote = -1), 0) AS downvotes
            FROM products p
            LEFT JOIN votes v
              ON p.id = v.product_id AND v.session_id = ?
            WHERE LOWER(p.name) LIKE ? OR LOWER(p.category) LIKE ? OR LOWER(p.description) LIKE ?
            ORDER BY p.created_at DESC, p.id DESC
            """,
            (actor_session_id, like, like, like),
        ).fetchall()
    else:
        rows = conn.execute(
            """
            SELECT
                p.*,
                COALESCE(v.vote, 0) AS user_vote,
                COALESCE((SELECT COUNT(*) FROM votes WHERE product_id = p.id AND vote = 1), 0) AS upvotes,
                COALESCE((SELECT COUNT(*) FROM votes WHERE product_id = p.id AND vote = -1), 0) AS downvotes
            FROM products p
            LEFT JOIN votes v
              ON p.id = v.product_id AND v.session_id = ?
            ORDER BY p.created_at DESC, p.id DESC
            """,
            (actor_session_id,),
        ).fetchall()
    result = _attach_product_discussions(conn, [dict(r) for r in rows])
    result = _enrich_products(conn, result, viewer_user_id)
    conn.commit()
    conn.close()
    return result


@app.get("/api/trending")
def list_trending(
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    _, actor_session_id, viewer_user_id = resolve_actor(
        conn, authorization, x_session_id
    )
    rows = conn.execute(
        """
        SELECT
            p.*,
            COALESCE(v.vote, 0) AS user_vote,
            COALESCE((SELECT COUNT(*) FROM votes WHERE product_id = p.id AND vote = 1), 0) AS upvotes,
            COALESCE((SELECT COUNT(*) FROM votes WHERE product_id = p.id AND vote = -1), 0) AS downvotes
        FROM products p
        LEFT JOIN votes v
          ON p.id = v.product_id AND v.session_id = ?
        ORDER BY p.vote_score DESC, p.created_at DESC
        LIMIT 30
        """,
        (actor_session_id,),
    ).fetchall()
    result = _enrich_products(conn, [dict(r) for r in rows], viewer_user_id)
    conn.commit()
    conn.close()
    return result


@app.get("/api/products/{product_id}")
def get_product_detail(
    product_id: int,
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    _, _, viewer_user_id = resolve_actor(conn, authorization, x_session_id)
    product = conn.execute(
        "SELECT * FROM products WHERE id = ?", (product_id,)
    ).fetchone()
    if not product:
        conn.close()
        raise HTTPException(status_code=404, detail="Product not found")

    ratings = conn.execute(
        """
        SELECT
            r.*,
            u.username AS author_username,
            u.display_name AS author_display_name
        FROM ratings r
        LEFT JOIN users u ON u.id = r.user_id
        WHERE r.product_id = ?
        ORDER BY r.created_at DESC
        """,
        (product_id,),
    ).fetchall()

    comments = conn.execute(
        """
        SELECT c.*, u.username AS author_username
        FROM comments c
        LEFT JOIN users u ON u.id = c.user_id
        WHERE c.product_id = ?
        ORDER BY c.created_at DESC, c.id DESC
        """,
        (product_id,),
    ).fetchall()

    enriched = _enrich_products(conn, [dict(product)], viewer_user_id)[0]
    conn.commit()
    conn.close()
    return {
        "product": enriched,
        "ratings": [dict(r) for r in ratings],
        "comments": [dict(c) for c in comments],
    }


@app.post("/api/products")
async def create_product(
    payload: ProductCreate,
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Product name cannot be empty.")

    target_norm = normalize_name(clean_name)
    target_core = core_product_name(clean_name)
    clean_barcode = re.sub(r"\D+", "", payload.barcode or "")

    resolved_price = payload.price
    if resolved_price is None or resolved_price <= 0:
        assets = await search_brand_assets(
            clean_name, barcode=clean_barcode, category=payload.category
        )
        resolved_price = assets.get("mrp") or 45.0

    conn = get_connection()
    try:
        user_row, actor_session_id, user_id = resolve_actor(
            conn, authorization, x_session_id, strict_auth=True
        )
        existing_rows = conn.execute(
            "SELECT id, name, barcode FROM products"
        ).fetchall()
        for row in existing_rows:
            if clean_barcode and row["barcode"] and row["barcode"] == clean_barcode:
                raise HTTPException(
                    status_code=409,
                    detail=f'"{row["name"]}" with this barcode is already added in FoodScore.',
                )
            existing_norm = normalize_name(row["name"])
            existing_core = core_product_name(row["name"])
            if existing_norm == target_norm or (
                len(target_core) >= 5 and existing_core == target_core
            ):
                raise HTTPException(
                    status_code=409,
                    detail=f'"{row["name"]}" is already added in FoodScore.',
                )

        n_score = calculate_nutrition_score(
            payload.calories,
            payload.protein,
            payload.fat,
            payload.sugar,
            payload.fiber,
            payload.sodium,
        )
        created_by_name = user_row["username"] if user_row else ""
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO products (
                name, category, price, description, image_url, barcode, nutrition_source,
                calories, protein, carbs, fat, sugar, fiber, sodium,
                nutrition_score, community_score, rating_count, vote_score,
                created_by_user_id, created_by_name, created_by_session_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?)
            """,
            (
                clean_name,
                payload.category,
                resolved_price,
                payload.description.strip(),
                payload.image_url,
                clean_barcode,
                payload.nutrition_source,
                payload.calories,
                payload.protein,
                payload.carbs,
                payload.fat,
                payload.sugar,
                payload.fiber,
                payload.sodium,
                n_score,
                user_id,
                created_by_name,
                actor_session_id,
            ),
        )
        product_id = cur.lastrowid
        award_muffins_for_actor(
            conn, actor_session_id, user_id, muffins=25, added=1
        )
        conn.commit()
        product = conn.execute(
            "SELECT * FROM products WHERE id = ?", (product_id,)
        ).fetchone()
        enriched = _enrich_products(conn, [dict(product)], user_id)[0]
        return {"product": enriched, "muffins_earned": 25}
    finally:
        conn.close()


@app.delete("/api/products/{product_id}")
def delete_product(
    product_id: int,
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    try:
        user_row, actor_session_id, user_id = resolve_actor(
            conn, authorization, x_session_id, strict_auth=True
        )
        product = conn.execute(
            "SELECT * FROM products WHERE id = ?", (product_id,)
        ).fetchone()
        if not product:
            raise HTTPException(status_code=404, detail="Product not found.")

        is_user_owner = (
            user_id is not None and product["created_by_user_id"] == user_id
        )
        is_guest_owner = (
            user_id is None
            and product["created_by_user_id"] is None
            and product["created_by_session_id"] == actor_session_id
            and actor_session_id != "anonymous"
        )
        if not (is_user_owner or is_guest_owner):
            raise HTTPException(
                status_code=403,
                detail="You can only delete products uploaded from your account or guest session.",
            )

        conn.execute("DELETE FROM votes WHERE product_id = ?", (product_id,))
        conn.execute("DELETE FROM ratings WHERE product_id = ?", (product_id,))
        conn.execute("DELETE FROM comments WHERE product_id = ?", (product_id,))
        conn.execute("DELETE FROM products WHERE id = ?", (product_id,))

        if user_id is not None:
            conn.execute(
                """
                UPDATE users
                SET products_added = MAX(0, products_added - 1),
                    points = MAX(0, points - 25)
                WHERE id = ?
                """,
                (user_id,),
            )
        else:
            conn.execute(
                """
                UPDATE sessions
                SET products_added = MAX(0, products_added - 1),
                    points = MAX(0, points - 25)
                WHERE session_id = ?
                """,
                (actor_session_id,),
            )
        conn.commit()
        return {"ok": True, "deleted_id": product_id}
    finally:
        conn.close()


@app.post("/api/products/{product_id}/vote")
def vote_product(
    product_id: int,
    payload: VoteCreate,
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    try:
        _, actor_session_id, user_id = resolve_actor(
            conn, authorization, x_session_id, strict_auth=True
        )
        exists = conn.execute(
            "SELECT id FROM products WHERE id = ?", (product_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Product not found")

        existing = conn.execute(
            "SELECT vote FROM votes WHERE product_id = ? AND session_id = ?",
            (product_id, actor_session_id),
        ).fetchone()

        if existing and existing["vote"] == payload.vote:
            conn.execute(
                "DELETE FROM votes WHERE product_id = ? AND session_id = ?",
                (product_id, actor_session_id),
            )
            new_user_vote = 0
        else:
            conn.execute(
                """
                INSERT INTO votes (product_id, session_id, user_id, vote)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(product_id, session_id) DO UPDATE SET
                    vote = excluded.vote,
                    user_id = excluded.user_id
                """,
                (product_id, actor_session_id, user_id, payload.vote),
            )
            new_user_vote = payload.vote

        counts = conn.execute(
            """
            SELECT
                COALESCE(SUM(CASE WHEN vote = 1 THEN 1 ELSE 0 END), 0) AS upvotes,
                COALESCE(SUM(CASE WHEN vote = -1 THEN 1 ELSE 0 END), 0) AS downvotes,
                COALESCE(SUM(vote), 0) AS vote_score
            FROM votes
            WHERE product_id = ?
            """,
            (product_id,),
        ).fetchone()

        conn.execute(
            "UPDATE products SET vote_score = ? WHERE id = ?",
            (counts["vote_score"], product_id),
        )
        conn.commit()
        return {
            "upvotes": counts["upvotes"],
            "downvotes": counts["downvotes"],
            "vote_score": counts["vote_score"],
            "user_vote": new_user_vote,
        }
    finally:
        conn.close()


@app.post("/api/products/{product_id}/ratings")
def add_rating(
    product_id: int,
    payload: RatingCreate,
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    try:
        user_row, actor_session_id, user_id = resolve_actor(
            conn, authorization, x_session_id, strict_auth=True
        )
        exists = conn.execute(
            "SELECT id FROM products WHERE id = ?", (product_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Product not found")

        clean_comment = (payload.comment or "").strip()
        conn.execute(
            """
            INSERT INTO ratings (
                product_id, session_id, user_id, affordability, availability,
                taste, convenience, portion_size, comment
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                product_id,
                actor_session_id,
                user_id,
                payload.affordability,
                payload.availability,
                payload.taste,
                payload.convenience,
                payload.portion_size,
                clean_comment,
            ),
        )

        if clean_comment:
            author_name = (
                user_row["display_name"] if user_row else "Foodie Guest"
            )
            conn.execute(
                """
                INSERT INTO comments (product_id, session_id, user_id, author_name, body)
                VALUES (?, ?, ?, ?, ?)
                """,
                (product_id, actor_session_id, user_id, author_name, clean_comment),
            )

        all_ratings = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM ratings WHERE product_id = ?", (product_id,)
            ).fetchall()
        ]
        new_community_score = calculate_community_score(all_ratings)

        conn.execute(
            "UPDATE products SET community_score = ?, rating_count = ? WHERE id = ?",
            (new_community_score, len(all_ratings), product_id),
        )
        award_muffins_for_actor(
            conn, actor_session_id, user_id, muffins=50, rated=1
        )
        conn.commit()
        return {
            "community_score": new_community_score,
            "rating_count": len(all_ratings),
            "muffins_earned": 50,
        }
    finally:
        conn.close()


@app.post("/api/products/{product_id}/comments")
def add_comment(
    product_id: int,
    payload: CommentCreate,
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    body = payload.body.strip()
    if not body:
        raise HTTPException(status_code=400, detail="Comment cannot be empty.")
    if len(body) > 300:
        raise HTTPException(
            status_code=400, detail="Comment cannot exceed 300 characters."
        )

    conn = get_connection()
    try:
        user_row, actor_session_id, user_id = resolve_actor(
            conn, authorization, x_session_id, strict_auth=True
        )
        exists = conn.execute(
            "SELECT id FROM products WHERE id = ?", (product_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Product not found")

        author_name = user_row["display_name"] if user_row else "Foodie Guest"
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO comments (product_id, session_id, user_id, author_name, body)
            VALUES (?, ?, ?, ?, ?)
            """,
            (product_id, actor_session_id, user_id, author_name, body),
        )
        comment_id = cur.lastrowid
        conn.commit()
        row = conn.execute(
            """
            SELECT c.*, u.username AS author_username
            FROM comments c
            LEFT JOIN users u ON u.id = c.user_id
            WHERE c.id = ?
            """,
            (comment_id,),
        ).fetchone()
        return {"comment": dict(row)}
    finally:
        conn.close()


@app.get("/api/store/items")
def list_store_items():
    return {"items": STORE_ITEMS}


@app.get("/api/store/orders")
def list_store_orders(authorization: Optional[str] = Header(default=None)):
    conn = get_connection()
    try:
        user_row, _ = require_authenticated_user(conn, authorization)
        rows = conn.execute(
            """
            SELECT * FROM store_orders
            WHERE user_id = ?
            ORDER BY created_at DESC, id DESC
            """,
            (user_row["id"],),
        ).fetchall()
        return {"orders": [dict(r) for r in rows]}
    finally:
        conn.close()


@app.post("/api/store/redeem")
def redeem_store_item(
    payload: StoreRedeemRequest,
    authorization: Optional[str] = Header(default=None),
):
    item = STORE_ITEMS_BY_ID.get(payload.item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Store item not found.")

    conn = get_connection()
    try:
        user_row, _ = require_authenticated_user(conn, authorization)
        current_points = user_row["points"] or 0
        cost = item["muffins_cost"]
        if current_points < cost:
            raise HTTPException(
                status_code=400,
                detail=f"You need {cost - current_points} more muffins to redeem {item['name']}.",
            )

        voucher_code = f"FS-{secrets.token_hex(3).upper()}"
        conn.execute(
            "UPDATE users SET points = points - ? WHERE id = ?",
            (cost, user_row["id"]),
        )
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO store_orders (
                user_id, item_id, item_name, item_type, muffins_spent, voucher_code
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                user_row["id"],
                item["id"],
                item["name"],
                item["item_type"],
                cost,
                voucher_code,
            ),
        )
        order_id = cur.lastrowid
        conn.commit()
        order = conn.execute(
            "SELECT * FROM store_orders WHERE id = ?", (order_id,)
        ).fetchone()
        refreshed = conn.execute(
            "SELECT * FROM users WHERE id = ?", (user_row["id"],)
        ).fetchone()
        return {
            "order": dict(order),
            "user": get_user_with_vote_counts(conn, refreshed),
        }
    finally:
        conn.close()


@app.get("/api/rankings")
def get_rankings(
    authorization: Optional[str] = Header(default=None),
    x_session_id: str = Header(default="anonymous"),
):
    conn = get_connection()
    _, _, viewer_user_id = resolve_actor(conn, authorization, x_session_id)
    rows = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM products ORDER BY nutrition_score DESC, name ASC"
        ).fetchall()
    ]
    result = _enrich_products(conn, rows, viewer_user_id)
    conn.commit()
    conn.close()
    return result


@app.get("/api/nutrition/search")
async def search_nutrition(q: str = ""):
    return await search_open_food_facts(q)


@app.get("/api/brand-images/search")
async def search_brand_images(
    q: str = "",
    brand: str = "",
    barcode: str = "",
    official_link: str = "",
    category: str = "",
):
    return await search_brand_assets(
        q,
        brand=brand,
        barcode=barcode,
        official_link=official_link,
        category=category,
    )