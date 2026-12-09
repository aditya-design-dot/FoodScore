import asyncio
import html
import re
from urllib.parse import urljoin
import httpx

USER_AGENT = "FoodScorePrototype/1.0 (contact@example.com)"

KNOWN_BRAND_STORES = {
    "yogabar": ["yogabars.in"],
    "yoga bar": ["yogabars.in"],
    "ritebite": ["maxprotein.in"],
    "max protein": ["maxprotein.in"],
    "pintola": ["pintola.in"],
    "farmley": ["farmley.com"],
    "snackible": ["snackible.com"],
    "slurrp": ["slurrpfarm.com"],
    "slurrp farm": ["slurrpfarm.com"],
    "happilo": ["happilo.com"],
    "eat anytime": ["eatanytime.in"],
    "open secret": ["opensecret.in"],
    "epigamia": ["epigamia.in"],
    "paper boat": ["paperboatdrinks.com"],
    "monsoon harvest": ["monsoonharvest.in"],
    "tagz": ["tagzfoods.com"],
    "beyond snack": ["beyondsnack.in"],
}

DEFAULT_CATEGORY_MRP = {
    "Instant Noodles & Pasta": 35.0,
    "Snacks & Chips": 40.0,
    "Biscuits & Bakery": 35.0,
    "Breakfast & Oats": 199.0,
    "Beverages": 40.0,
    "Dairy & Protein": 65.0,
}

CURRENCY_TO_INR = {
    "INR": 1.0,
    "USD": 84.0,
    "EUR": 90.0,
    "GBP": 105.0,
}

_BRAND_ASSETS_CACHE: dict[str, dict] = {}
_UPC_PHOTO_CACHE: dict[str, list[dict]] = {}


def _to_float(val) -> float:
    try:
        return round(float(val or 0), 1)
    except (ValueError, TypeError):
        return 0.0


def _clean_tokens(text: str) -> list[str]:
    return [
        w
        for w in re.findall(r"[a-z0-9]+", (text or "").lower())
        if len(w) >= 3
    ]


def _format_off_product(p: dict) -> dict | None:
    name = (p.get("product_name") or "").strip()
    if not name:
        return None

    brands_raw = p.get("brands") or ""
    if isinstance(brands_raw, list):
        brand = (brands_raw[0] if brands_raw else "").strip()
    else:
        brand = brands_raw.split(",")[0].strip()

    brand = re.sub(r"^[a-z]{2}:", "", brand, flags=re.IGNORECASE).strip()
    name = re.sub(r"^[a-z]{2}:", "", name, flags=re.IGNORECASE).strip()

    display_name = (
        f"{brand} - {name}"
        if brand and brand.lower() not in name.lower()
        else name
    )

    nutriments = p.get("nutriments", {}) or {}
    sodium_g = _to_float(nutriments.get("sodium_100g"))

    return {
        "name": display_name,
        "brand": brand,
        "barcode": str(p.get("code") or "").strip(),
        "official_link": (p.get("link") or "").strip(),
        "source": "Open Food Facts",
        "calories": _to_float(nutriments.get("energy-kcal_100g")),
        "protein": _to_float(nutriments.get("proteins_100g")),
        "carbs": _to_float(nutriments.get("carbohydrates_100g")),
        "fat": _to_float(nutriments.get("fat_100g")),
        "sugar": _to_float(nutriments.get("sugars_100g")),
        "fiber": _to_float(nutriments.get("fiber_100g")),
        "sodium": round(sodium_g * 1000, 1),  # g -> mg
        "image_url": "",  # Intentionally omitted: photos are sourced from brand/retailer packshots
    }


async def search_open_food_facts(query: str, limit: int = 12) -> list[dict]:
    q = query.strip()
    if not q:
        return []

    headers = {"User-Agent": USER_AGENT}
    raw_products: list[dict] = []

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            resp = await client.get(
                "https://world.openfoodfacts.org/cgi/search.pl",
                params={
                    "search_terms": q,
                    "search_simple": 1,
                    "action": "process",
                    "json": 1,
                    "page_size": limit,
                    "fields": "code,product_name,brands,nutriments,link",
                },
                headers=headers,
            )
            if resp.status_code == 200:
                raw_products = resp.json().get("products", [])
        except httpx.HTTPError:
            raw_products = []

        if not raw_products:
            try:
                resp = await client.get(
                    "https://search.openfoodfacts.org/search",
                    params={
                        "q": q,
                        "page_size": limit,
                        "fields": "code,product_name,brands,nutriments,link",
                    },
                    headers=headers,
                )
                if resp.status_code == 200:
                    raw_products = resp.json().get("hits", [])
            except httpx.HTTPError:
                raw_products = []

    results = []
    for p in raw_products:
        formatted = _format_off_product(p)
        if formatted:
            results.append(formatted)
    return results


def _candidate_brand_domains(query: str, brand: str) -> list[str]:
    combined = f"{brand} {query}".lower()
    domains: list[str] = []

    for key, store_domains in KNOWN_BRAND_STORES.items():
        if key in combined:
            for d in store_domains:
                if d not in domains:
                    domains.append(d)

    brand_slug = re.sub(r"[^a-z0-9]+", "", (brand or "").lower())
    if not brand_slug:
        words = _clean_tokens(query)
        brand_slug = words[0] if words else ""

    if len(brand_slug) >= 3:
        for guess in (f"{brand_slug}.in", f"{brand_slug}.com"):
            if guess not in domains:
                domains.append(guess)

    return domains[:4]


async def _fetch_shopify_packshots(
    client: httpx.AsyncClient, domain: str, query: str
) -> list[dict]:
    search_terms = [query]
    tokens = _clean_tokens(query)
    if len(tokens) > 2:
        search_terms.append(" ".join(tokens[1:3]))

    for term in search_terms:
        try:
            resp = await client.get(
                f"https://{domain}/search/suggest.json",
                params={
                    "q": term,
                    "resources[type]": "product",
                    "resources[limit]": 6,
                },
                headers={"User-Agent": USER_AGENT},
                timeout=5.0,
                follow_redirects=True,
            )
            if resp.status_code != 200 or "json" not in resp.headers.get(
                "content-type", ""
            ):
                continue

            products = (
                resp.json()
                .get("resources", {})
                .get("results", {})
                .get("products", [])
            )
            out = []
            for item in products:
                img = (
                    item.get("image")
                    or (item.get("featured_image") or {}).get("url")
                    or ""
                )
                if img.startswith("//"):
                    img = f"https:{img}"
                if not img.startswith("http"):
                    continue
                title = (item.get("title") or "").strip()
                raw_price = _to_float(item.get("price_min") or item.get("price"))
                is_combo = any(
                    word in title.lower()
                    for word in ("pack of", "combo", "bundle", "assorted", "3kg", "2kg")
                )
                mrp_val = raw_price if raw_price > 0 else 0.0
                out.append(
                    {
                        "url": img,
                        "title": title or query,
                        "source": f"Official Brand ({domain})",
                        "mrp": mrp_val,
                        "mrp_priority": 1 if is_combo else 3,
                        "_score": _match_score(title, query) + 20,
                    }
                )
            if out:
                return out
        except (httpx.HTTPError, ValueError):
            continue
    return []


def _match_score(candidate_title: str, query: str) -> int:
    q_tokens = set(_clean_tokens(query))
    t_tokens = set(_clean_tokens(candidate_title))
    if not q_tokens:
        return 0
    return len(q_tokens & t_tokens) * 3


async def _fetch_og_image(
    client: httpx.AsyncClient, page_url: str, query: str
) -> list[dict]:
    if not page_url.startswith("http") or "openfoodfacts.org" in page_url:
        return []
    try:
        resp = await client.get(
            page_url,
            headers={"User-Agent": USER_AGENT},
            timeout=5.0,
            follow_redirects=True,
        )
        if resp.status_code != 200:
            return []
        m = re.search(
            r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']',
            resp.text,
            re.IGNORECASE,
        ) or re.search(
            r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']',
            resp.text,
            re.IGNORECASE,
        )
        if not m:
            return []
        img_url = urljoin(str(resp.url), html.unescape(m.group(1).strip()))
        if not img_url.startswith("http"):
            return []
        return [
            {
                "url": img_url,
                "title": query,
                "source": "Official Brand Page",
                "_score": 18,
            }
        ]
    except httpx.HTTPError:
        return []


async def _fetch_upc_packshots(
    client: httpx.AsyncClient, barcode: str, query: str
) -> list[dict]:
    clean_code = re.sub(r"\D+", "", barcode or "")
    if len(clean_code) < 8:
        return []
    if clean_code in _UPC_PHOTO_CACHE:
        return _UPC_PHOTO_CACHE[clean_code]

    try:
        resp = await client.get(
            "https://api.upcitemdb.com/prod/trial/lookup",
            params={"upc": clean_code},
            headers={"User-Agent": USER_AGENT},
            timeout=6.0,
        )
        if resp.status_code != 200:
            return []
        items = resp.json().get("items", [])
        out = []
        for it in items:
            title = (it.get("title") or query).strip()
            usd_price = _to_float(
                it.get("lowest_recorded_price") or it.get("highest_recorded_price")
            )
            inr_price = round(usd_price * 84.0) if 0 < usd_price < 50 else 0.0
            for img in it.get("images", [])[:4]:
                if isinstance(img, str) and img.startswith("http"):
                    out.append(
                        {
                            "url": img,
                            "title": title,
                            "source": "Brand Retailer Packshot",
                            "mrp": float(inr_price),
                            "mrp_priority": 1,
                            "_score": _match_score(title, query) + 12,
                        }
                    )
        _UPC_PHOTO_CACHE[clean_code] = out
        return out
    except (httpx.HTTPError, ValueError):
        return []


async def _fetch_wikimedia_packshots(
    client: httpx.AsyncClient, query: str
) -> list[dict]:
    tokens = _clean_tokens(query)
    if not tokens:
        return []
    search_q = " ".join(tokens[:4])
    try:
        resp = await client.get(
            "https://commons.wikimedia.org/w/api.php",
            params={
                "action": "query",
                "generator": "search",
                "gsrsearch": search_q,
                "gsrnamespace": 6,
                "gsrlimit": 6,
                "prop": "imageinfo",
                "iiprop": "url",
                "format": "json",
            },
            headers={"User-Agent": USER_AGENT},
            timeout=6.0,
        )
        if resp.status_code != 200:
            return []
        pages = resp.json().get("query", {}).get("pages", {})
        out = []
        for page in pages.values():
            title = (page.get("title") or "").replace("File:", "")
            info = (page.get("imageinfo") or [{}])[0]
            img_url = info.get("url") or ""
            lower_u = img_url.lower()
            if not img_url.startswith("http") or lower_u.endswith(".svg"):
                continue
            score = _match_score(title, query)
            if score >= 3:
                out.append(
                    {
                        "url": img_url,
                        "title": title,
                        "source": "Wikimedia Commons",
                        "_score": score,
                    }
                )
        return out
    except (httpx.HTTPError, ValueError):
        return []


async def _fetch_open_prices_mrp(
    client: httpx.AsyncClient, barcode: str
) -> dict | None:
    clean_code = re.sub(r"\D+", "", barcode or "")
    if len(clean_code) < 8:
        return None
    try:
        resp = await client.get(
            "https://prices.openfoodfacts.org/api/v1/prices",
            params={"product_code": clean_code, "page_size": 5},
            headers={"User-Agent": USER_AGENT},
            timeout=5.0,
        )
        if resp.status_code != 200:
            return None
        items = resp.json().get("items", [])
        for it in items:
            price = _to_float(it.get("price"))
            curr = (it.get("currency") or "").upper()
            if price > 0 and curr in CURRENCY_TO_INR:
                inr_val = round(price * CURRENCY_TO_INR[curr])
                if 5 <= inr_val <= 5000:
                    return {
                        "mrp": float(inr_val),
                        "source": f"Open Prices ({curr})",
                        "priority": 3 if curr == "INR" else 2,
                    }
    except (httpx.HTTPError, ValueError):
        pass
    return None


async def search_brand_assets(
    query: str,
    brand: str = "",
    barcode: str = "",
    official_link: str = "",
    category: str = "",
) -> dict:
    clean_q = re.sub(r"[-_/]+", " ", (query or "").strip())
    fallback_mrp = DEFAULT_CATEGORY_MRP.get(category, 45.0)
    if not clean_q and not barcode:
        return {
            "photos": [],
            "mrp": fallback_mrp,
            "mrp_source": "Category Standard MRP",
        }

    cache_key = f"{clean_q.lower()}|{brand.lower()}|{barcode}|{category}"
    if cache_key in _BRAND_ASSETS_CACHE:
        return _BRAND_ASSETS_CACHE[cache_key]

    domains = _candidate_brand_domains(clean_q, brand)

    async with httpx.AsyncClient(timeout=8.0) as client:
        tasks = [_fetch_shopify_packshots(client, d, clean_q) for d in domains]
        if official_link:
            tasks.append(_fetch_og_image(client, official_link, clean_q))
        if barcode:
            tasks.append(_fetch_upc_packshots(client, barcode, clean_q))
        tasks.append(_fetch_wikimedia_packshots(client, clean_q))
        open_prices_task = (
            _fetch_open_prices_mrp(client, barcode)
            if barcode
            else asyncio.sleep(0, result=None)
        )

        batches, open_price = await asyncio.gather(
            asyncio.gather(*tasks, return_exceptions=True),
            open_prices_task,
        )

    candidates: list[dict] = []
    for batch in batches:
        if isinstance(batch, list):
            candidates.extend(batch)

    candidates.sort(key=lambda item: item.get("_score", 0), reverse=True)

    seen_urls: set[str] = set()
    final_photos: list[dict] = []
    mrp_candidates: list[tuple[int, float, str]] = []

    for item in candidates:
        if item.get("mrp", 0) > 0:
            mrp_candidates.append(
                (
                    item.get("mrp_priority", 1),
                    float(item["mrp"]),
                    item["source"],
                )
            )
        url = item["url"]
        if url in seen_urls:
            continue
        seen_urls.add(url)
        final_photos.append(
            {
                "url": url,
                "title": item["title"],
                "source": item["source"],
            }
        )
        if len(final_photos) >= 6:
            break

    if isinstance(open_price, dict) and open_price.get("mrp", 0) > 0:
        mrp_candidates.append(
            (open_price["priority"], open_price["mrp"], open_price["source"])
        )

    if mrp_candidates:
        mrp_candidates.sort(key=lambda x: (x[0], -x[1]), reverse=True)
        resolved_mrp = round(mrp_candidates[0][1], 0)
        mrp_source = mrp_candidates[0][2]
    else:
        resolved_mrp = fallback_mrp
        mrp_source = "Category Standard MRP"

    result = {
        "photos": final_photos,
        "mrp": resolved_mrp,
        "mrp_source": mrp_source,
    }
    _BRAND_ASSETS_CACHE[cache_key] = result
    return result


async def search_brand_photos(
    query: str,
    brand: str = "",
    barcode: str = "",
    official_link: str = "",
) -> list[dict]:
    assets = await search_brand_assets(
        query, brand=brand, barcode=barcode, official_link=official_link
    )
    return assets["photos"]
