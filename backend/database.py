import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).parent / "foodscore.db"


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    conn = get_connection()
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            price REAL NOT NULL,
            description TEXT DEFAULT '',
            image_url TEXT DEFAULT '',
            nutrition_source TEXT NOT NULL DEFAULT 'Open Food Facts',
            calories REAL DEFAULT 0,
            protein REAL DEFAULT 0,
            carbs REAL DEFAULT 0,
            fat REAL DEFAULT 0,
            sugar REAL DEFAULT 0,
            fiber REAL DEFAULT 0,
            sodium REAL DEFAULT 0,
            nutrition_score REAL DEFAULT 0,
            community_score REAL DEFAULT 0,
            rating_count INTEGER DEFAULT 0,
            vote_score INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )

    # Safe migrations for existing foodscore.db
    for col_def in [
        "description TEXT DEFAULT ''",
        "vote_score INTEGER DEFAULT 0",
        "created_by_user_id INTEGER DEFAULT NULL",
        "created_by_name TEXT DEFAULT ''",
        "created_by_session_id TEXT DEFAULT ''",
        "barcode TEXT DEFAULT ''",
    ]:
        try:
            cur.execute(f"ALTER TABLE products ADD COLUMN {col_def}")
        except sqlite3.OperationalError:
            pass

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL UNIQUE,
            display_name TEXT NOT NULL,
            bio TEXT DEFAULT '',
            avatar_color TEXT DEFAULT 'sunset',
            password_hash TEXT NOT NULL,
            points INTEGER DEFAULT 0,
            products_added INTEGER DEFAULT 0,
            ratings_given INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS auth_tokens (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS ratings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            session_id TEXT NOT NULL,
            user_id INTEGER DEFAULT NULL,
            affordability INTEGER NOT NULL,
            availability INTEGER NOT NULL,
            taste INTEGER NOT NULL,
            convenience INTEGER NOT NULL,
            portion_size INTEGER NOT NULL,
            comment TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id) REFERENCES products(id)
        )
        """
    )

    try:
        cur.execute("ALTER TABLE ratings ADD COLUMN user_id INTEGER DEFAULT NULL")
    except sqlite3.OperationalError:
        pass

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS votes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            session_id TEXT NOT NULL,
            user_id INTEGER DEFAULT NULL,
            vote INTEGER NOT NULL CHECK(vote IN (-1, 1)),
            UNIQUE(product_id, session_id),
            FOREIGN KEY (product_id) REFERENCES products(id)
        )
        """
    )

    try:
        cur.execute("ALTER TABLE votes ADD COLUMN user_id INTEGER DEFAULT NULL")
    except sqlite3.OperationalError:
        pass

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            session_id TEXT PRIMARY KEY,
            points INTEGER DEFAULT 0,
            products_added INTEGER DEFAULT 0,
            ratings_given INTEGER DEFAULT 0
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            session_id TEXT NOT NULL,
            user_id INTEGER DEFAULT NULL,
            author_name TEXT NOT NULL DEFAULT 'Foodie Guest',
            body TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS store_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            item_id TEXT NOT NULL,
            item_name TEXT NOT NULL,
            item_type TEXT NOT NULL,
            muffins_spent INTEGER NOT NULL,
            voucher_code TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS follows (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            follower_user_id INTEGER NOT NULL,
            followed_user_id INTEGER NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(follower_user_id, followed_user_id),
            FOREIGN KEY (follower_user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (followed_user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )

    conn.commit()
    conn.close()