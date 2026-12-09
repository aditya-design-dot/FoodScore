import { useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  getActiveToken,
  getSavedAccounts,
  removeSavedAccount,
  saveAccountSession,
  setActiveToken,
  switchToGuest,
  updateSavedAccountUser,
} from "./api";
import {
  AccountHeaderMenu,
  AccountManagerView,
  AuthFormCard,
  AvatarBadge,
} from "./components/AccountManager";
import { StoreView } from "./components/StoreView";

const CATEGORIES = [
  "Instant Noodles & Pasta",
  "Snacks & Chips",
  "Biscuits & Bakery",
  "Breakfast & Oats",
  "Beverages",
  "Dairy & Protein",
];

const INITIAL_FOOD_STATE = {
  name: "",
  category: "Instant Noodles & Pasta",
  price: "",
  mrp_source: "",
  description: "",
  image_url: "",
  barcode: "",
  nutrition_source: "Open Food Facts",
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  sugar: 0,
  fiber: 0,
  sodium: 0,
};

const INITIAL_RATING_STATE = {
  taste: 4,
  availability: 4,
  convenience: 4,
  portion_size: 4,
  comment: "",
};

const RATING_FIELDS = [
  ["taste", "Taste"],
  ["availability", "Availability"],
  ["convenience", "Convenience"],
  ["portion_size", "Portion Size"],
];

function formatTitle(text = "") {
  return text.replace(/\b\w/g, (char) => char.toUpperCase());
}

function normalizeName(text = "") {
  return text.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function coreProductName(text = "") {
  const parts = text.split(" - ");
  const tail = parts.length > 1 ? parts.slice(1).join(" - ") : parts[0];
  return normalizeName(tail);
}

function computeValueScore(product) {
  const baseScore =
    product.rating_count > 0
      ? (product.nutrition_score + product.community_score) / 2
      : product.nutrition_score;
  const mrp = Math.max(Number(product.price) || 1, 1);
  return (baseScore / mrp) * 10;
}

function getYouTubeSearchUrl(name = "") {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    name.trim()
  )}`;
}

function YouTubeIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M23.5 6.2a3 3 0 00-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 00.5 6.2 31.2 31.2 0 000 12a31.2 31.2 0 00.5 5.8 3 3 0 002.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 002.1-2.1A31.2 31.2 0 0024 12a31.2 31.2 0 00-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z" />
    </svg>
  );
}

/* Custom Muffin Icon */
function MuffinIcon({ className = "w-5 h-5" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none">
      <path
        d="M5 11.5C3.8 11.5 3 10.5 3.3 9.3C3.7 7.6 5.2 6.5 6.8 6.5C7.6 4.5 9.6 3.2 12 3.2C14.4 3.2 16.4 4.5 17.2 6.5C18.8 6.5 20.3 7.6 20.7 9.3C21 10.5 20.2 11.5 19 11.5H5Z"
        fill="url(#muffinGrad)"
      />
      <circle cx="9.2" cy="7.3" r="0.9" fill="#3a2315" />
      <circle cx="13.8" cy="6.6" r="0.9" fill="#3a2315" />
      <circle cx="15.8" cy="9.2" r="0.85" fill="#3a2315" />
      <circle cx="11.5" cy="9.4" r="0.85" fill="#3a2315" />
      <path
        d="M5.8 13H18.2L16.6 20.2C16.4 20.9 15.8 21.4 15.1 21.4H8.9C8.2 21.4 7.6 20.9 7.4 20.2L5.8 13Z"
        fill="#f59e0b"
        fillOpacity="0.9"
      />
      <path
        d="M9.5 13V21.4M14.5 13V21.4"
        stroke="#925013"
        strokeWidth="1.2"
        strokeOpacity="0.55"
      />
      <defs>
        <linearGradient
          id="muffinGrad"
          x1="3"
          y1="3"
          x2="21"
          y2="12"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#f59e0b" />
          <stop offset="0.55" stopColor="#e85d35" />
          <stop offset="1" stopColor="#d9465a" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/* Left-Edge Floating Icons */
function HomeIcon({ active }) {
  return (
    <svg
      className="w-5 h-5"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5.5v-6.5h-5V21H4a1 1 0 01-1-1v-9.5z"
      />
    </svg>
  );
}

function SearchIcon({ active }) {
  return (
    <svg
      className="w-5 h-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? "2.5" : "2"}
      viewBox="0 0 24 24"
    >
      <circle cx="11" cy="11" r="7" />
      <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function TrendingIcon({ active }) {
  return (
    <svg
      className="w-5 h-5"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 2c1.5 3.5 5 5.5 5 10a5 5 0 11-10 0c0-2 .8-3.8 2-5 .2 1.8 1.2 2.8 2.2 3C10.5 7.5 11.2 4.5 12 2z"
      />
    </svg>
  );
}

function AddIcon({ active }) {
  return (
    <svg
      className="w-5 h-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? "2.5" : "2"}
      viewBox="0 0 24 24"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <path strokeLinecap="round" d="M12 8v8M8 12h8" />
    </svg>
  );
}

function RankingIcon({ active }) {
  return (
    <svg
      className="w-5 h-5"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4zM7 6H4v2a3 3 0 003 3M17 6h3v2a3 3 0 01-3 3"
      />
    </svg>
  );
}

function StoreIcon({ active }) {
  return (
    <svg
      className="w-5 h-5"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 7h16l-1.5 12.5a1 1 0 01-1 .87H6.5a1 1 0 01-1-.87L4 7zm4 0V5a4 4 0 018 0v2"
      />
    </svg>
  );
}

function AccountIcon({ active }) {
  return (
    <svg
      className="w-5 h-5"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 7.5a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.5 19.5a7.5 7.5 0 0115 0"
      />
    </svg>
  );
}

function FoodCueCard({ product, onSelect, onVote, showVotes = true }) {
  const userVote = product.user_vote || 0;
  const upvotes = product.upvotes || 0;
  const downvotes = product.downvotes || 0;

  return (
    <div
      onClick={() => onSelect(product.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onSelect(product.id)}
      className="group relative aspect-[9/16] w-full rounded-2xl overflow-hidden bg-[#fffdf9] border border-[#e9ddd0] cursor-pointer shadow-sm transition-transform duration-200 hover:-translate-y-1 hover:shadow-md hover:border-[#e85d35]/70 flex flex-col"
    >
      {/* Uniform Studio Packshot Stage */}
      <div className="relative flex-1 bg-white flex items-center justify-center p-3.5 overflow-hidden">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={formatTitle(product.name)}
            className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="text-[#a59688] text-xs font-semibold text-center px-2">
            No Brand Photo
          </div>
        )}

        {/* Top Overlay: Upvote/Downvote Counts, YouTube link & MRP */}
        <div
          className={`absolute top-2.5 left-2.5 right-2.5 flex items-center gap-1.5 ${
            showVotes ? "justify-between" : "justify-end"
          }`}
        >
          {showVotes && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1 bg-[#fffdf9]/95 backdrop-blur-md border border-[#e9ddd0] rounded-full px-1.5 py-0.5 shadow-sm"
            >
              <button
                type="button"
                onClick={() => onVote(product.id, 1)}
                aria-label="Upvote"
                className={`flex items-center gap-0.5 px-1 py-0.5 rounded-full transition ${
                  userVote === 1
                    ? "text-[#e85d35] bg-[#fef2ed]"
                    : "text-[#5e4f44] hover:text-[#e85d35]"
                }`}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 4l8 8h-5v8H9v-8H4l8-8z" />
                </svg>
                <span className="text-xs font-extrabold">{upvotes}</span>
              </button>

              <span className="text-[#e9ddd0] text-xs">|</span>

              <button
                type="button"
                onClick={() => onVote(product.id, -1)}
                aria-label="Downvote"
                className={`flex items-center gap-0.5 px-1 py-0.5 rounded-full transition ${
                  userVote === -1
                    ? "text-[#4f78a8] bg-[#eef4fb]"
                    : "text-[#5e4f44] hover:text-[#4f78a8]"
                }`}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 20l-8-8h5V4h6v8h5l-8 8z" />
                </svg>
                <span className="text-xs font-extrabold">{downvotes}</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <a
              href={getYouTubeSearchUrl(product.name)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={`Search "${formatTitle(product.name)}" on YouTube`}
              aria-label={`Search ${formatTitle(product.name)} on YouTube`}
              className="w-7 h-7 rounded-full bg-[#fffdf9]/95 backdrop-blur-md border border-[#e9ddd0] text-[#7a685b] hover:text-[#e12d2d] hover:border-[#e12d2d]/40 flex items-center justify-center transition shadow-sm"
            >
              <YouTubeIcon className="w-3.5 h-3.5" />
            </a>

            <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-[#fffdf9]/95 backdrop-blur-md text-[#2b211b] border border-[#e9ddd0] shadow-sm">
              MRP ₹{product.price}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Info Footer */}
      <div className="p-2.5 bg-[#fffdf9] border-t border-[#efe5d8] flex flex-col gap-2">
        <h3 className="text-sm font-extrabold text-[#2b211b] leading-tight line-clamp-2 min-h-[2.25rem]">
          {formatTitle(product.name)}
        </h3>

        <div className="grid grid-cols-2 gap-1.5">
          <div className="min-w-0 rounded-xl bg-[#f6efe4] py-1.5 px-1 text-center">
            <div className="text-[9px] uppercase tracking-tight leading-none text-[#7a685b] font-bold">
              Nutrition
            </div>
            <div className="text-base font-extrabold text-[#268755] leading-tight mt-0.5">
              {product.nutrition_score}
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-[#f6efe4] py-1.5 px-1 text-center">
            <div className="text-[9px] uppercase tracking-tight leading-none text-[#7a685b] font-bold">
              Community
            </div>
            <div className="flex items-baseline justify-center gap-0.5 leading-tight mt-0.5">
              <span className="text-base font-extrabold text-[#e85d35]">
                {product.rating_count > 0 ? product.community_score : "—"}
              </span>
              {product.rating_count > 0 && (
                <span className="text-[10px] font-semibold text-[#7a685b]">
                  ({product.rating_count})
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function UploaderBadge({ product, currentUser, onToggleFollow }) {
  const hasUserAccount = Boolean(product.created_by_user_id);
  const isSelf =
    hasUserAccount && currentUser?.id === product.created_by_user_id;
  const displayName =
    product.created_by_display_name ||
    (product.created_by_name ? `@${product.created_by_name}` : "FoodScore Curated");
  const isGuest = Boolean(product.created_by_is_guest);
  const followers = product.uploader_followers_count || 0;
  const isFollowing = Boolean(product.is_following_uploader);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 mt-2.5 pt-2.5 border-t border-[#f3eadf]">
      <div className="flex items-center gap-2 min-w-0">
        <AvatarBadge
          name={displayName}
          color={product.created_by_avatar_color || "amber"}
          size="sm"
          isGuest={isGuest || !hasUserAccount}
        />
        <div className="min-w-0 text-xs leading-tight">
          <div className="text-[#5e4f44] font-semibold truncate">
            Added by{" "}
            <span className="font-extrabold text-[#2b211b]">{displayName}</span>
            {hasUserAccount && product.created_by_name && (
              <span className="text-[#e85d35] font-bold ml-1">
                @{product.created_by_name}
              </span>
            )}
          </div>
          {hasUserAccount && (
            <div className="text-[11px] text-[#8f7d70] font-semibold">
              {followers} {followers === 1 ? "follower" : "followers"}
            </div>
          )}
        </div>
      </div>

      {hasUserAccount &&
        (isSelf ? (
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#f6efe4] text-[#7a685b]">
            You
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFollow(product.created_by_user_id);
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold transition shrink-0 ${
              isFollowing
                ? "bg-[#f6efe4] border border-[#e2d4c4] text-[#2b211b] hover:border-[#c94037] hover:text-[#c94037]"
                : "bg-[#e85d35] text-white hover:bg-[#d44c26] shadow-sm"
            }`}
          >
            {isFollowing ? "Following" : "+ Follow"}
          </button>
        ))}
    </div>
  );
}

function ReelSlide({
  product,
  currentUser,
  sessionId,
  onVote,
  onSubmitRating,
  onSubmitComment,
  onDeleteProduct,
  onToggleFollow,
  onOpenDetail,
}) {
  const [panelTab, setPanelTab] = useState("rate");
  const [ratingForm, setRatingForm] = useState(INITIAL_RATING_STATE);
  const [submittingRating, setSubmittingRating] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const userVote = product.user_vote || 0;
  const upvotes = product.upvotes || 0;
  const downvotes = product.downvotes || 0;
  const comments = product.comments || [];
  const isOwner =
    (Boolean(currentUser?.id) &&
      currentUser.id === product.created_by_user_id) ||
    (!product.created_by_user_id &&
      Boolean(sessionId) &&
      product.created_by_session_id === sessionId);

  const handleRate = async (e) => {
    e.preventDefault();
    setSubmittingRating(true);
    try {
      await onSubmitRating(product.id, ratingForm);
      setRatingForm(INITIAL_RATING_STATE);
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      await onSubmitComment(product.id, commentText);
      setCommentText("");
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-118px)] snap-start snap-always flex items-center justify-center py-3">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* LEFT: Foodie Reel Showcase Card */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="w-full max-w-[330px] aspect-[9/16] rounded-3xl overflow-hidden bg-[#fffdf9] border border-[#e9ddd0] shadow-lg flex flex-col">
            <div
              onClick={() => onOpenDetail(product.id)}
              className="relative flex-1 bg-white flex items-center justify-center p-5 cursor-pointer overflow-hidden"
            >
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={formatTitle(product.name)}
                  className="w-full h-full object-contain transition-transform duration-300 hover:scale-105"
                />
              ) : (
                <span className="text-xs text-[#a59688]">No Brand Photo</span>
              )}

              {/* Top Overlay Controls */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-1 bg-[#fffdf9]/95 backdrop-blur-md border border-[#e9ddd0] rounded-full px-2 py-0.5 shadow-sm">
                  <button
                    type="button"
                    onClick={() => onVote(product.id, 1)}
                    aria-label="Upvote"
                    className={`flex items-center gap-1 px-1 py-0.5 rounded-full transition ${
                      userVote === 1
                        ? "text-[#e85d35] bg-[#fef2ed]"
                        : "text-[#5e4f44] hover:text-[#e85d35]"
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 4l8 8h-5v8H9v-8H4l8-8z" />
                    </svg>
                    <span className="text-xs font-extrabold">{upvotes}</span>
                  </button>

                  <span className="text-[#e9ddd0] text-xs">|</span>

                  <button
                    type="button"
                    onClick={() => onVote(product.id, -1)}
                    aria-label="Downvote"
                    className={`flex items-center gap-1 px-1 py-0.5 rounded-full transition ${
                      userVote === -1
                        ? "text-[#4f78a8] bg-[#eef4fb]"
                        : "text-[#5e4f44] hover:text-[#4f78a8]"
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 20l-8-8h5V4h6v8h5l-8 8z" />
                    </svg>
                    <span className="text-xs font-extrabold">{downvotes}</span>
                  </button>
                </div>

                <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#fffdf9]/95 border border-[#e9ddd0] text-[#2b211b] shadow-sm">
                  MRP ₹{product.price}
                </span>
              </div>
            </div>

            {/* Bottom Reel Card Info */}
            <div className="p-3.5 bg-[#fffdf9] border-t border-[#efe5d8] space-y-2.5">
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#7a685b]">
                  <span>{product.category}</span>
                  <span>
                    {product.created_by_name
                      ? `@${product.created_by_name}`
                      : product.created_by_display_name || "FoodScore"}
                  </span>
                </div>
                <h2
                  onClick={() => onOpenDetail(product.id)}
                  className="font-editorial text-lg font-bold text-[#2b211b] leading-snug line-clamp-2 cursor-pointer hover:text-[#e85d35] transition mt-0.5"
                >
                  {formatTitle(product.name)}
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#f6efe4] py-1.5 px-2 text-center">
                  <div className="text-[9px] uppercase font-bold text-[#7a685b]">
                    Nutrition
                  </div>
                  <div className="text-lg font-extrabold text-[#268755]">
                    {product.nutrition_score}
                  </div>
                </div>
                <div className="rounded-xl bg-[#f6efe4] py-1.5 px-2 text-center">
                  <div className="text-[9px] uppercase font-bold text-[#7a685b]">
                    Community
                  </div>
                  <div className="text-lg font-extrabold text-[#e85d35]">
                    {product.rating_count > 0 ? product.community_score : "—"}
                    {product.rating_count > 0 && (
                      <span className="text-[10px] font-semibold text-[#7a685b] ml-1">
                        ({product.rating_count})
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Interactive Rate, Review & Comments Panel */}
        <div className="lg:col-span-7 bg-[#fffdf9] border border-[#e9ddd0] rounded-3xl p-5 md:p-6 shadow-sm flex flex-col max-h-[580px]">
          {/* Product Header */}
          <div className="pb-4 border-b border-[#efe5d8]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#7a685b]">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#f6efe4] text-[#2b211b]">
                    {product.category}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#fef6e6] text-[#b4690e]">
                    MRP ₹{product.price}
                  </span>
                </div>
                <h3 className="font-editorial text-2xl font-bold text-[#2b211b] mt-2">
                  {formatTitle(product.name)}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={getYouTubeSearchUrl(product.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fcf8f2] border border-[#e9ddd0] text-xs font-bold text-[#2b211b] hover:border-[#e12d2d]/50 hover:text-[#e12d2d] transition"
                >
                  <YouTubeIcon className="w-3.5 h-3.5 text-[#e12d2d]" />
                  YouTube ↗
                </a>

                {isOwner &&
                  (confirmDelete ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(product.id)}
                        className="px-2.5 py-1.5 rounded-full bg-[#c94037] text-white text-xs font-bold"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="text-xs font-semibold text-[#7a685b] px-1"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="px-3 py-1.5 rounded-full border border-[#f5c2bc] bg-[#fdecea] text-xs font-bold text-[#c94037] hover:bg-[#fadbd7] transition"
                    >
                      Delete
                    </button>
                  ))}
              </div>
            </div>

            {product.description && (
              <p className="text-xs text-[#5e4f44] mt-2 leading-relaxed">
                {product.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 mt-3 text-[11px] font-bold text-[#7a685b]">
              <span>{product.calories} kcal</span>
              <span>·</span>
              <span>{product.protein}g protein</span>
              <span>·</span>
              <span>{product.sugar}g sugar</span>
              <span>·</span>
              <span>{product.fiber}g fiber</span>
              <button
                type="button"
                onClick={() => onOpenDetail(product.id)}
                className="ml-auto text-[#e85d35] hover:underline"
              >
                Full nutrition →
              </button>
            </div>

            <UploaderBadge
              product={product}
              currentUser={currentUser}
              onToggleFollow={onToggleFollow}
            />
          </div>

          {/* Underline Tabs: Rate & Review vs Comments */}
          <div className="flex items-center gap-6 border-b border-[#efe5d8] mt-1">
            <button
              type="button"
              onClick={() => setPanelTab("rate")}
              className={`py-2.5 text-xs font-extrabold border-b-2 -mb-px transition flex items-center gap-1.5 ${
                panelTab === "rate"
                  ? "border-[#e85d35] text-[#2b211b]"
                  : "border-transparent text-[#7a685b] hover:text-[#2b211b]"
              }`}
            >
              Rate &amp; Review
              <span className="text-[#d98218]">(+50 🧁)</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelTab("comments")}
              className={`py-2.5 text-xs font-extrabold border-b-2 -mb-px transition ${
                panelTab === "comments"
                  ? "border-[#e85d35] text-[#2b211b]"
                  : "border-transparent text-[#7a685b] hover:text-[#2b211b]"
              }`}
            >
              Comments ({comments.length})
            </button>
          </div>

          {/* Panel Body */}
          {panelTab === "rate" ? (
            <form
              onSubmit={handleRate}
              className="pt-4 space-y-3 overflow-y-auto pr-1 flex-1"
            >
              <div className="space-y-2.5">
                {RATING_FIELDS.map(([field, label]) => (
                  <div
                    key={field}
                    className="flex items-center justify-between gap-4 px-3.5 py-2 rounded-2xl bg-[#fcf8f2] border border-[#efe5d8]"
                  >
                    <span className="text-xs font-extrabold text-[#5e4f44]">
                      {label}
                    </span>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((num) => {
                        const selected = ratingForm[field] === num;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() =>
                              setRatingForm({ ...ratingForm, [field]: num })
                            }
                            className={`w-8 h-8 rounded-xl text-xs font-extrabold border transition ${
                              selected
                                ? "bg-[#e85d35] text-white border-transparent shadow-sm scale-105"
                                : "bg-[#fffdf9] text-[#7a685b] border-[#e2d4c4] hover:border-[#e85d35]/60 hover:text-[#2b211b]"
                            }`}
                          >
                            {num}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5e4f44] mb-1">
                  Quick Review Note (optional — also posts to comments)
                </label>
                <input
                  type="text"
                  maxLength={250}
                  placeholder="How did it taste? Worth grabbing again?"
                  value={ratingForm.comment}
                  onChange={(e) =>
                    setRatingForm({ ...ratingForm, comment: e.target.value })
                  }
                  className="w-full px-3.5 py-2 bg-[#fcf8f2] border border-[#e9ddd0] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingRating}
                className="w-full py-2.5 rounded-xl font-bold text-sm text-white bg-[#e85d35] hover:bg-[#d44c26] transition flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {submittingRating ? "Submitting..." : "Submit Review (+50"}
                {!submittingRating && <MuffinIcon className="w-4 h-4" />}
                {!submittingRating && ")"}
              </button>
            </form>
          ) : (
            <div className="pt-4 flex flex-col flex-1 min-h-0">
              <form onSubmit={handleComment} className="flex gap-2 mb-3">
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Write a foodie comment on this snack..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className="flex-1 px-3.5 py-2 bg-[#fcf8f2] border border-[#e9ddd0] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                />
                <button
                  type="submit"
                  disabled={postingComment || !commentText.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition disabled:opacity-40"
                >
                  {postingComment ? "..." : "Post"}
                </button>
              </form>

              <div className="flex-1 overflow-y-auto divide-y divide-[#efe5d8] pr-1 min-h-[160px]">
                {comments.length === 0 ? (
                  <p className="text-xs text-[#8f7d70] py-8 text-center">
                    No comments yet — be the first to share your thoughts!
                  </p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="py-2.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-[#2b211b]">
                          {c.author_name || "Foodie Guest"}
                        </span>
                        {c.author_username && (
                          <span className="text-[#e85d35] font-semibold">
                            @{c.author_username}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#4f4238] mt-0.5 leading-snug">
                        {c.body}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("home");
  const [products, setProducts] = useState([]);
  const [trending, setTrending] = useState([]);
  const [session, setSession] = useState({
    points: 0,
    products_added: 0,
    ratings_given: 0,
    authenticated: false,
    user: null,
    guest_points: 0,
  });
  const [savedAccounts, setSavedAccounts] = useState(() => getSavedAccounts());
  const [activeToken, setActiveTokenState] = useState(() => getActiveToken());
  const [authModalMode, setAuthModalMode] = useState(null);
  const [toast, setToast] = useState({ message: "", isError: false });

  // Home Reels State
  const reelsContainerRef = useRef(null);
  const [activeReelIndex, setActiveReelIndex] = useState(0);

  // Search Logged Products State
  const [loggedSearch, setLoggedSearch] = useState("");
  const [loggedCategory, setLoggedCategory] = useState("All");

  // Trending Sort & Filter State
  const [trendSort, setTrendSort] = useState("vote_score");
  const [trendCategory, setTrendCategory] = useState("All");

  // Rankings Sort & Filter State
  const [rankSort, setRankSort] = useState("nutrition_score");
  const [rankCategory, setRankCategory] = useState("All");

  // Rating Popup Modal State (for Search/Trending/Rankings/Account clicks)
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [ratingForm, setRatingForm] = useState(INITIAL_RATING_STATE);
  const [modalComment, setModalComment] = useState("");
  const [confirmModalDelete, setConfirmModalDelete] = useState(false);

  // Add Food State
  const [nutritionQuery, setNutritionQuery] = useState("");
  const [nutritionMatches, setNutritionMatches] = useState([]);
  const [searchingNutrition, setSearchingNutrition] = useState(false);
  const [brandPhotos, setBrandPhotos] = useState([]);
  const [searchingBrandPhotos, setSearchingBrandPhotos] = useState(false);
  const [newFood, setNewFood] = useState(INITIAL_FOOD_STATE);

  const notify = (message, isError = false) => {
    setToast({ message, isError });
    setTimeout(() => setToast({ message: "", isError: false }), 3200);
  };

  const refreshAll = async () => {
    const [prods, trend, sess] = await Promise.all([
      api.getProducts(),
      api.getTrending(),
      api.getSession(),
    ]);
    setProducts(prods);
    setTrending(trend);
    setSession(sess);

    const currentToken = getActiveToken();
    if (currentToken && !sess.authenticated) {
      const remaining = removeSavedAccount(currentToken);
      setSavedAccounts(remaining);
      setActiveTokenState("");
    } else if (sess.authenticated && sess.user) {
      const updated = updateSavedAccountUser(sess.user);
      setSavedAccounts(updated);
      setActiveTokenState(currentToken);
    }
  };

  useEffect(() => {
    refreshAll();
  }, [tab]);

  // Keep activeReelIndex clamped if products change
  useEffect(() => {
    if (activeReelIndex >= products.length && products.length > 0) {
      setActiveReelIndex(products.length - 1);
    }
  }, [products.length, activeReelIndex]);

  const scrollToReel = (index) => {
    const container = reelsContainerRef.current;
    if (!container || products.length === 0) return;
    const clamped = Math.max(0, Math.min(products.length - 1, index));
    const slide = container.children[clamped];
    if (slide) {
      slide.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveReelIndex(clamped);
    }
  };

  // Keyboard Up/Down navigation on Home Reels
  useEffect(() => {
    if (tab !== "home" || selectedDetail || authModalMode) return;
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        scrollToReel(activeReelIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        scrollToReel(activeReelIndex - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tab, activeReelIndex, products.length, selectedDetail, authModalMode]);

  const handleReelsScroll = () => {
    const container = reelsContainerRef.current;
    if (!container || products.length === 0) return;
    const slideHeight = container.clientHeight || 1;
    const idx = Math.round(container.scrollTop / slideHeight);
    if (idx !== activeReelIndex && idx >= 0 && idx < products.length) {
      setActiveReelIndex(idx);
    }
  };

  // Duplicate detection sets (normalized full name, core name, and barcode)
  const existingNameSet = useMemo(
    () => new Set(products.map((p) => normalizeName(p.name))),
    [products]
  );

  const existingCoreNameSet = useMemo(
    () =>
      new Set(
        products
          .map((p) => coreProductName(p.name))
          .filter((n) => n.length >= 5)
      ),
    [products]
  );

  const existingBarcodeSet = useMemo(
    () =>
      new Set(
        products.map((p) => (p.barcode || "").trim()).filter(Boolean)
      ),
    [products]
  );

  const isDuplicateDraft = useMemo(() => {
    const norm = normalizeName(newFood.name);
    const core = coreProductName(newFood.name);
    const barcode = (newFood.barcode || "").trim();
    if (barcode && existingBarcodeSet.has(barcode)) return true;
    if (!norm) return false;
    return (
      existingNameSet.has(norm) ||
      (core.length >= 5 && existingCoreNameSet.has(core))
    );
  }, [
    newFood.name,
    newFood.barcode,
    existingNameSet,
    existingCoreNameSet,
    existingBarcodeSet,
  ]);

  const searchedProducts = useMemo(() => {
    const q = loggedSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat =
        loggedCategory === "All" || p.category === loggedCategory;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, loggedSearch, loggedCategory]);

  const sortedTrending = useMemo(() => {
    let list = [...trending];
    if (trendCategory !== "All") {
      list = list.filter((p) => p.category === trendCategory);
    }
    list.sort((a, b) => {
      if (trendSort === "vote_score") {
        const va = a.vote_score ?? (a.upvotes || 0) - (a.downvotes || 0);
        const vb = b.vote_score ?? (b.upvotes || 0) - (b.downvotes || 0);
        return vb - va;
      }
      if (trendSort === "price_asc") return a.price - b.price;
      if (trendSort === "price_desc") return b.price - a.price;
      if (trendSort === "value")
        return computeValueScore(b) - computeValueScore(a);
      if (trendSort === "nutrition_score")
        return b.nutrition_score - a.nutrition_score;
      if (trendSort === "community_score")
        return b.community_score - a.community_score;
      return 0;
    });
    return list;
  }, [trending, trendSort, trendCategory]);

  const rankedProducts = useMemo(() => {
    let list = [...products];
    if (rankCategory !== "All") {
      list = list.filter((p) => p.category === rankCategory);
    }
    list.sort((a, b) => {
      if (rankSort === "nutrition_score")
        return b.nutrition_score - a.nutrition_score;
      if (rankSort === "community_score")
        return b.community_score - a.community_score;
      if (rankSort === "rating_count") return b.rating_count - a.rating_count;
      if (rankSort === "price_asc") return a.price - b.price;
      if (rankSort === "value")
        return computeValueScore(b) - computeValueScore(a);
      return 0;
    });
    return list;
  }, [products, rankSort, rankCategory]);

  const openDetail = async (id) => {
    const data = await api.getProductDetail(id);
    setRatingForm(INITIAL_RATING_STATE);
    setModalComment("");
    setConfirmModalDelete(false);
    setSelectedDetail(data);
  };

  const handleVote = async (productId, vote) => {
    try {
      await api.voteProduct(productId, vote);
      await refreshAll();
    } catch (err) {
      notify(err.message || "Could not record vote.", true);
    }
  };

  const handleRatingSubmit = async (productId, payload) => {
    try {
      const res = await api.addRating(productId, payload);
      notify(`+${res.muffins_earned} muffins earned!`);
      await refreshAll();
      if (selectedDetail?.product?.id === productId) {
        await openDetail(productId);
      }
    } catch (err) {
      notify(err.message || "Could not submit rating.", true);
      throw err;
    }
  };

  const handleCommentSubmit = async (productId, body) => {
    try {
      await api.addComment(productId, body);
      notify("Comment posted!");
      await refreshAll();
      if (selectedDetail?.product?.id === productId) {
        await openDetail(productId);
      }
    } catch (err) {
      notify(err.message || "Could not post comment.", true);
      throw err;
    }
  };

  const handleDeleteProduct = async (productId) => {
    try {
      await api.deleteProduct(productId);
      notify("Product deleted from FoodScore.");
      if (selectedDetail?.product?.id === productId) {
        setSelectedDetail(null);
      }
      await refreshAll();
    } catch (err) {
      notify(err.message || "Could not delete product.", true);
    }
  };

  const handleToggleFollow = async (targetUserId) => {
    if (!session.user) {
      notify("Sign in to follow foodies!", true);
      setAuthModalMode("login");
      return;
    }
    try {
      const res = await api.toggleFollow(targetUserId);
      notify(
        res.following
          ? "Following this foodie!"
          : "Unfollowed account."
      );
      await refreshAll();
      if (
        selectedDetail?.product?.created_by_user_id === targetUserId
      ) {
        await openDetail(selectedDetail.product.id);
      }
    } catch (err) {
      notify(err.message || "Could not update follow status.", true);
    }
  };

  const submitModalRating = async (e) => {
    e.preventDefault();
    await handleRatingSubmit(selectedDetail.product.id, ratingForm);
    setRatingForm(INITIAL_RATING_STATE);
  };

  const submitModalComment = async (e) => {
    e.preventDefault();
    if (!modalComment.trim()) return;
    await handleCommentSubmit(selectedDetail.product.id, modalComment);
    setModalComment("");
  };

  const searchNutritionSource = async (e) => {
    e.preventDefault();
    if (!nutritionQuery.trim()) return;
    setSearchingNutrition(true);
    try {
      const results = await api.searchNutrition(nutritionQuery);
      setNutritionMatches(results);
    } finally {
      setSearchingNutrition(false);
    }
  };

  const fetchBrandPhotos = async ({
    q,
    brand = "",
    barcode = "",
    official_link = "",
    category = newFood.category,
  }) => {
    if (!q?.trim()) return;
    setSearchingBrandPhotos(true);
    try {
      const res = await api.searchBrandPhotos({
        q,
        brand,
        barcode,
        official_link,
        category,
      });
      const photos = res?.photos || [];
      setBrandPhotos(photos);
      setNewFood((prev) => ({
        ...prev,
        image_url: photos.length > 0 ? photos[0].url : prev.image_url,
        price: res?.mrp ? String(res.mrp) : prev.price,
        mrp_source: res?.mrp_source || prev.mrp_source,
      }));
    } catch {
      setBrandPhotos([]);
    } finally {
      setSearchingBrandPhotos(false);
    }
  };

  const selectNutritionMatch = (item) => {
    const formattedName = formatTitle(item.name);
    setBrandPhotos([]);
    setNewFood((prev) => ({
      ...prev,
      name: formattedName,
      image_url: "",
      price: "",
      mrp_source: "Fetching MRP...",
      barcode: item.barcode || "",
      nutrition_source: item.source,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      sugar: item.sugar,
      fiber: item.fiber,
      sodium: item.sodium,
    }));
    fetchBrandPhotos({
      q: item.name,
      brand: item.brand || "",
      barcode: item.barcode || "",
      official_link: item.official_link || "",
      category: newFood.category,
    });
  };

  const submitNewFood = async (e) => {
    e.preventDefault();
    if (isDuplicateDraft) {
      notify(`"${formatTitle(newFood.name)}" is already in FoodScore.`, true);
      return;
    }
    try {
      const payload = {
        ...newFood,
        name: formatTitle(newFood.name),
        price: newFood.price ? Number(newFood.price) : null,
      };
      delete payload.mrp_source;
      const res = await api.createProduct(payload);
      notify(`Added "${res.product.name}"! +${res.muffins_earned} muffins`);
      setNewFood(INITIAL_FOOD_STATE);
      setBrandPhotos([]);
      setNutritionMatches([]);
      setNutritionQuery("");
      setActiveReelIndex(0);
      setTab("home");
      await refreshAll();
    } catch (err) {
      notify(err.message || "Could not add product.", true);
    }
  };

  const handleAuthSuccess = async (res) => {
    const updated = saveAccountSession(res.token, res.user);
    setSavedAccounts(updated);
    setActiveTokenState(res.token);
    setAuthModalMode(null);
    const claimedPts = res.claimed?.claimed_points || 0;
    notify(
      claimedPts > 0
        ? `Signed in as @${res.user.username} (+${claimedPts} guest muffins merged!)`
        : `Signed in as @${res.user.username}`
    );
    await refreshAll();
  };

  const handleSwitchAccount = async (acc) => {
    setActiveToken(acc.token);
    setActiveTokenState(acc.token);
    try {
      await api.getMe(acc.token);
      notify(`Switched to @${acc.user?.username}`);
      await refreshAll();
    } catch (err) {
      const remaining = removeSavedAccount(acc.token);
      setSavedAccounts(remaining);
      setActiveTokenState("");
      notify(err.message || "Saved session expired. Please sign in again.", true);
      await refreshAll();
    }
  };

  const handleSwitchToGuest = async () => {
    switchToGuest();
    setActiveTokenState("");
    notify("Switched to Guest mode");
    await refreshAll();
  };

  const handleLogoutCurrent = async () => {
    const token = getActiveToken();
    try {
      if (token) await api.logout(token);
    } catch {
      // ignore if already expired
    }
    const remaining = removeSavedAccount(token);
    setSavedAccounts(remaining);
    setActiveTokenState("");
    notify("Signed out");
    await refreshAll();
  };

  const handleRemoveSavedAccount = async (acc) => {
    try {
      await api.logout(acc.token);
    } catch {
      // ignore expired tokens
    }
    const remaining = removeSavedAccount(acc.token);
    setSavedAccounts(remaining);
    setActiveTokenState(getActiveToken());
    notify(`Removed @${acc.user?.username} from this browser`);
    await refreshAll();
  };

  const handleProfileUpdated = async (updatedUser) => {
    const updated = updateSavedAccountUser(updatedUser);
    setSavedAccounts(updated);
    await refreshAll();
  };

  const handleAccountDeleted = async () => {
    const token = getActiveToken();
    const remaining = removeSavedAccount(token);
    setSavedAccounts(remaining);
    setActiveTokenState("");
    notify("Account deleted permanently");
    await refreshAll();
  };

  const navItems = [
    { key: "home", label: "Reels", Icon: HomeIcon },
    { key: "search", label: "Search", Icon: SearchIcon },
    { key: "trending", label: "Trending", Icon: TrendingIcon },
    { key: "add", label: "Add", Icon: AddIcon },
    { key: "rankings", label: "Rankings", Icon: RankingIcon },
    { key: "store", label: "Store", Icon: StoreIcon },
    { key: "account", label: "Account", Icon: AccountIcon },
  ];

  const isSelectedDetailOwner =
    (Boolean(session.user?.id) &&
      session.user.id === selectedDetail?.product?.created_by_user_id) ||
    (!selectedDetail?.product?.created_by_user_id &&
      Boolean(session.session_id) &&
      selectedDetail?.product?.created_by_session_id === session.session_id);

  return (
    <div className="min-h-screen bg-[#fcf8f2] text-[#2b211b] relative overflow-x-hidden">
      {/* Soft Foodie Tabletop Background Texture */}
      <div
        className="fixed inset-0 z-0 pointer-events-none opacity-[0.05] bg-cover bg-center bg-fixed"
        style={{ backgroundImage: "url('/bg-pattern.png')" }}
      />

      {/* Main App Shell */}
      <div
        className={`relative z-10 min-h-screen transition duration-300 ${
          selectedDetail || authModalMode
            ? "blur-sm scale-[0.99] pointer-events-none select-none"
            : ""
        }`}
      >
        {/* Top Header */}
        <header className="w-full px-6 pt-3 pb-1 flex items-center justify-between gap-4">
          <button
            onClick={() => setTab("home")}
            className="focus:outline-none hover:opacity-90 transition"
          >
            <img
              src="/logo.png"
              alt="FoodScore"
              className="h-24 md:h-28 -my-5 w-auto object-contain"
            />
          </button>

          <div className="flex items-center gap-3">
            <AccountHeaderMenu
              user={session.user}
              savedAccounts={savedAccounts}
              activeToken={activeToken}
              onOpenAccountTab={() => setTab("account")}
              onOpenAuthModal={(mode) => setAuthModalMode(mode)}
              onSwitchAccount={handleSwitchAccount}
              onSwitchToGuest={handleSwitchToGuest}
            />

            <button
              type="button"
              onClick={() => setTab("store")}
              title="Spend muffins in the Rewards Store"
              className="flex items-center gap-2 bg-[#fffdf9]/95 backdrop-blur-md border border-[#e9ddd0] hover:border-[#e85d35]/60 px-4 py-1.5 rounded-full shadow-sm transition"
            >
              <span className="text-lg font-extrabold text-[#d98218]">
                {session.points}
              </span>
              <MuffinIcon className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Left Navigation Rail */}
        <aside className="fixed left-4 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2.5">
          {navItems.map(({ key, label, Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                onClick={() => setTab(key)}
                title={label}
                className={`w-14 h-12 rounded-2xl flex flex-col items-center justify-center gap-0.5 backdrop-blur-md transition ${
                  active
                    ? "bg-[#e85d35] text-white shadow-[0_6px_16px_rgba(232,93,53,0.3)]"
                    : "bg-[#fffdf9]/90 border border-[#e9ddd0] text-[#7a685b] hover:text-[#2b211b] hover:bg-[#f6efe4]"
                }`}
              >
                <Icon active={active} />
                <span className="text-[10px] font-bold">{label}</span>
              </button>
            );
          })}
        </aside>

        {/* Page Content */}
        <main className="pl-24 pr-6 pt-2 pb-8">
          <div className="max-w-[1440px] mx-auto">
            {/* HOME REELS VIEW */}
            {tab === "home" && (
              <div className="relative">
                {products.length === 0 ? (
                  <div className="bg-[#fffdf9] border border-[#e9ddd0] rounded-3xl p-12 text-center max-w-md mx-auto mt-16 shadow-sm">
                    <p className="text-[#7a685b] text-sm mb-5">
                      No packaged foods yet. Add the first product from Open Food Facts!
                    </p>
                    <button
                      onClick={() => setTab("add")}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition"
                    >
                      + Add Product (+25 <MuffinIcon className="w-4 h-4" />)
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    {/* Scrollable Reels Feed */}
                    <div
                      ref={reelsContainerRef}
                      onScroll={handleReelsScroll}
                      className="h-[calc(100vh-118px)] overflow-y-auto snap-y snap-mandatory reels-scroll pr-10"
                    >
                      {products.map((p) => (
                        <ReelSlide
                          key={p.id}
                          product={p}
                          currentUser={session.user}
                          sessionId={session.session_id}
                          onVote={handleVote}
                          onSubmitRating={handleRatingSubmit}
                          onSubmitComment={handleCommentSubmit}
                          onDeleteProduct={handleDeleteProduct}
                          onToggleFollow={handleToggleFollow}
                          onOpenDetail={openDetail}
                        />
                      ))}
                    </div>

                    {/* Floating Reel Up/Down Scroll Controls */}
                    <div className="fixed right-5 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => scrollToReel(activeReelIndex - 1)}
                        disabled={activeReelIndex === 0}
                        aria-label="Previous food reel"
                        className="w-10 h-10 rounded-full bg-[#fffdf9] border border-[#e9ddd0] text-[#2b211b] hover:border-[#e85d35] hover:text-[#e85d35] shadow-sm flex items-center justify-center transition disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 15l7-7 7 7"
                          />
                        </svg>
                      </button>

                      <span className="text-[11px] font-extrabold text-[#7a685b] bg-[#fffdf9] border border-[#e9ddd0] px-2 py-0.5 rounded-full">
                        {activeReelIndex + 1}/{products.length}
                      </span>

                      <button
                        type="button"
                        onClick={() => scrollToReel(activeReelIndex + 1)}
                        disabled={activeReelIndex >= products.length - 1}
                        aria-label="Next food reel"
                        className="w-10 h-10 rounded-full bg-[#fffdf9] border border-[#e9ddd0] text-[#2b211b] hover:border-[#e85d35] hover:text-[#e85d35] shadow-sm flex items-center justify-center transition disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M19 9l-7 7-7-7"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SEARCH LOGGED PRODUCTS VIEW */}
            {tab === "search" && (
              <div>
                <div className="flex flex-wrap items-center gap-3 mb-6 max-w-3xl">
                  <div className="relative flex-1 min-w-[240px]">
                    <input
                      type="text"
                      autoFocus
                      placeholder="Search logged products by name, category, or notes..."
                      value={loggedSearch}
                      onChange={(e) => setLoggedSearch(e.target.value)}
                      className="w-full pl-11 pr-4 py-3 bg-[#fffdf9] border border-[#e9ddd0] rounded-2xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                    />
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7a685b] pointer-events-none">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                      >
                        <circle cx="11" cy="11" r="7" />
                        <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                      </svg>
                    </span>
                  </div>

                  <select
                    value={loggedCategory}
                    onChange={(e) => setLoggedCategory(e.target.value)}
                    className="px-4 py-3 bg-[#fffdf9] border border-[#e9ddd0] rounded-2xl text-sm font-semibold text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                  >
                    <option value="All">All Categories</option>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {searchedProducts.length === 0 ? (
                  <p className="text-[#7a685b] text-sm mt-8">
                    No logged products match &quot;{loggedSearch}&quot;.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                    {searchedProducts.map((p) => (
                      <FoodCueCard
                        key={p.id}
                        product={p}
                        onSelect={openDetail}
                        showVotes={false}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TRENDING VIEW (Spotlight + Ranked Feed + MRP & Value Sorts) */}
            {tab === "trending" && (
              <div className="max-w-5xl mx-auto pt-2">
                <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#e9ddd0]">
                  <div>
                    <h1 className="font-editorial text-3xl font-bold text-[#2b211b]">
                      Trending Picks
                    </h1>
                    <p className="text-sm text-[#7a685b] mt-1">
                      Community favorites ranked by votes, MRP, or overall value
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-5">
                    <select
                      value={trendCategory}
                      onChange={(e) => setTrendCategory(e.target.value)}
                      className="pb-1.5 bg-transparent border-b border-[#e2d4c4] text-sm font-bold text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                    >
                      <option value="All">All Categories</option>
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>

                    <select
                      value={trendSort}
                      onChange={(e) => setTrendSort(e.target.value)}
                      className="pb-1.5 bg-transparent border-b border-[#e2d4c4] text-sm font-bold text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                    >
                      <option value="vote_score">Sort: Most Upvoted</option>
                      <option value="value">Sort: Best Value (Score / MRP)</option>
                      <option value="price_asc">Sort: MRP (Low to High)</option>
                      <option value="price_desc">Sort: MRP (High to Low)</option>
                      <option value="nutrition_score">Sort: Nutrition Score</option>
                      <option value="community_score">Sort: Community Score</option>
                    </select>
                  </div>
                </div>

                {sortedTrending.length === 0 ? (
                  <p className="text-[#7a685b] text-sm mt-10">
                    No trending products match this filter.
                  </p>
                ) : (
                  <div className="mt-6 space-y-8">
                    {/* #1 Spotlight Feature */}
                    {(() => {
                      const top = sortedTrending[0];
                      const netVotes =
                        top.vote_score ?? (top.upvotes || 0) - (top.downvotes || 0);
                      const valScore = computeValueScore(top).toFixed(1);
                      return (
                        <div
                          onClick={() => openDetail(top.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => e.key === "Enter" && openDetail(top.id)}
                          className="group grid grid-cols-1 md:grid-cols-12 gap-6 items-center pb-8 border-b border-[#e9ddd0] cursor-pointer"
                        >
                          <div className="md:col-span-5 relative aspect-[4/3] rounded-2xl overflow-hidden bg-white border border-[#e9ddd0] p-4 flex items-center justify-center shadow-sm">
                            {top.image_url ? (
                              <img
                                src={top.image_url}
                                alt={formatTitle(top.name)}
                                className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs text-[#a59688]">
                                No Brand Photo
                              </div>
                            )}
                            <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-[#e85d35] text-white text-xs font-extrabold shadow-sm">
                              #1 Pick
                            </span>
                          </div>

                          <div className="md:col-span-7 space-y-4">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#7a685b] font-semibold">
                              <span className="text-[#d98218] font-bold">
                                {top.category}
                              </span>
                              <span>·</span>
                              <span className="text-[#2b211b] font-bold">
                                MRP ₹{top.price}
                              </span>
                              <span>·</span>
                              <span>
                                {netVotes >= 0 ? `+${netVotes}` : netVotes} net votes
                              </span>
                              <span>·</span>
                              <span className="text-[#268755]">
                                Value {valScore}
                              </span>
                            </div>

                            <h2 className="font-editorial text-2xl md:text-3xl font-bold text-[#2b211b] group-hover:text-[#e85d35] transition">
                              {formatTitle(top.name)}
                            </h2>

                            {top.description && (
                              <p className="text-sm text-[#5e4f44] leading-relaxed line-clamp-2">
                                {top.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-baseline gap-6 pt-1">
                              <div>
                                <span className="text-2xl font-extrabold text-[#268755]">
                                  {top.nutrition_score}
                                </span>{" "}
                                <span className="text-xs text-[#7a685b] font-semibold">
                                  nutrition
                                </span>
                              </div>
                              <div>
                                <span className="text-2xl font-extrabold text-[#e85d35]">
                                  {top.rating_count > 0 ? top.community_score : "—"}
                                </span>{" "}
                                <span className="text-xs text-[#7a685b] font-semibold">
                                  community{" "}
                                  {top.rating_count > 0 && `(${top.rating_count})`}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 pt-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDetail(top.id);
                                }}
                                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition shadow-sm"
                              >
                                View Nutrition &amp; Rate
                              </button>
                              <a
                                href={getYouTubeSearchUrl(top.name)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#2b211b] bg-[#fffdf9] border border-[#e9ddd0] hover:border-[#e12d2d]/50 hover:text-[#e12d2d] transition"
                              >
                                <YouTubeIcon className="w-4 h-4 text-[#e12d2d]" />
                                Search on YouTube ↗
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* #2+ Ranked List */}
                    {sortedTrending.length > 1 && (
                      <div className="divide-y divide-[#efe5d8]">
                        {sortedTrending.slice(1).map((p, idx) => {
                          const rank = idx + 2;
                          const netVotes =
                            p.vote_score ?? (p.upvotes || 0) - (p.downvotes || 0);
                          const valScore = computeValueScore(p).toFixed(1);
                          return (
                            <div
                              key={p.id}
                              onClick={() => openDetail(p.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => e.key === "Enter" && openDetail(p.id)}
                              className="group flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 py-4 px-2 -mx-2 rounded-xl hover:bg-[#f6efe4]/70 cursor-pointer transition"
                            >
                              <div className="flex items-center gap-4 min-w-0 flex-1">
                                <span className="w-8 text-lg font-editorial font-bold text-[#8f7d70] shrink-0">
                                  {String(rank).padStart(2, "0")}
                                </span>

                                <div className="w-14 h-14 rounded-xl bg-white border border-[#e9ddd0] p-1 overflow-hidden shrink-0 flex items-center justify-center">
                                  {p.image_url ? (
                                    <img
                                      src={p.image_url}
                                      alt={formatTitle(p.name)}
                                      className="w-full h-full object-contain"
                                    />
                                  ) : null}
                                </div>

                                <div className="min-w-0">
                                  <h3 className="text-base font-bold text-[#2b211b] group-hover:text-[#e85d35] truncate transition">
                                    {formatTitle(p.name)}
                                  </h3>
                                  <div className="text-xs text-[#7a685b] truncate mt-0.5 font-semibold">
                                    {p.category} · MRP ₹{p.price} ·{" "}
                                    <span className="text-[#2b211b]">
                                      {netVotes >= 0 ? `+${netVotes}` : netVotes} votes
                                    </span>{" "}
                                    · Value {valScore}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-5 shrink-0 pl-12 sm:pl-0">
                                <div className="text-right">
                                  <div className="text-[10px] uppercase tracking-wider text-[#7a685b] font-bold">
                                    Nutrition
                                  </div>
                                  <div className="text-sm font-extrabold text-[#268755]">
                                    {p.nutrition_score}
                                  </div>
                                </div>

                                <div className="text-right">
                                  <div className="text-[10px] uppercase tracking-wider text-[#7a685b] font-bold">
                                    Community
                                  </div>
                                  <div className="text-sm font-extrabold text-[#e85d35]">
                                    {p.rating_count > 0 ? p.community_score : "—"}
                                  </div>
                                </div>

                                <a
                                  href={getYouTubeSearchUrl(p.name)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title={`Search "${formatTitle(p.name)}" on YouTube`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-[#2b211b] bg-[#fffdf9] border border-[#e9ddd0] hover:border-[#e12d2d]/50 hover:text-[#e12d2d] transition"
                                >
                                  <YouTubeIcon className="w-3.5 h-3.5 text-[#e12d2d]" />
                                  <span className="hidden md:inline">YouTube</span>
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ADD FOOD VIEW */}
            {tab === "add" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-6xl mx-auto">
                {/* Step 1: Search Open Food Facts */}
                <div className="bg-[#fffdf9] border border-[#e9ddd0] rounded-3xl p-6 shadow-sm">
                  <h2 className="font-editorial text-xl font-bold text-[#2b211b] mb-1">
                    1. Search Open Food Facts
                  </h2>
                  <p className="text-xs text-[#7a685b] mb-4">
                    Search packaged or instant food products to auto-fill nutrition data. Duplicate items are blocked automatically.
                  </p>

                  <form onSubmit={searchNutritionSource} className="flex gap-2 mb-4">
                    <input
                      type="text"
                      placeholder="e.g., Maggi, Lay's, Britannia, Quaker Oats..."
                      value={nutritionQuery}
                      onChange={(e) => setNutritionQuery(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 bg-[#fcf8f2] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition"
                    >
                      {searchingNutrition ? "Searching..." : "Lookup"}
                    </button>
                  </form>

                  <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                    {nutritionMatches.map((item, idx) => {
                      const norm = normalizeName(item.name);
                      const core = coreProductName(item.name);
                      const alreadyLogged =
                        existingNameSet.has(norm) ||
                        (core.length >= 5 && existingCoreNameSet.has(core)) ||
                        (item.barcode && existingBarcodeSet.has(item.barcode));
                      return (
                        <div
                          key={idx}
                          className="border border-[#efe5d8] bg-[#fcf8f2] rounded-xl p-3 flex items-center justify-between gap-3 hover:border-[#e85d35]/50 transition"
                        >
                          <div>
                            <div className="font-bold text-sm text-[#2b211b]">
                              {formatTitle(item.name)}
                            </div>
                            <div className="text-xs text-[#7a685b] mt-0.5">
                              {item.calories} kcal · {item.protein}g protein ·{" "}
                              {item.sugar}g sugar
                            </div>
                          </div>
                          {alreadyLogged ? (
                            <span className="px-2.5 py-1 text-[11px] font-bold bg-[#efe5d8] text-[#7a685b] rounded-lg shrink-0">
                              Already Added
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => selectNutritionMatch(item)}
                              className="px-3 py-1.5 text-xs font-bold bg-[#f6efe4] hover:bg-[#e85d35] text-[#2b211b] hover:text-white rounded-lg shrink-0 transition"
                            >
                              Select
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Confirm & Submit Product */}
                <form
                  onSubmit={submitNewFood}
                  className="bg-[#fffdf9] border border-[#e9ddd0] rounded-3xl p-6 space-y-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-xl font-bold text-[#2b211b] flex items-center gap-2">
                      2. Product Details
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-[#fef6e6] border border-[#f5dfa8] text-[#d98218]">
                        +25 <MuffinIcon className="w-3.5 h-3.5" />
                      </span>
                    </h2>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-[#f6efe4] text-[#5e4f44] font-semibold">
                      {newFood.nutrition_source}
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5e4f44] mb-1">
                      Product Name
                    </label>
                    <input
                      required
                      value={newFood.name}
                      onChange={(e) =>
                        setNewFood({
                          ...newFood,
                          name: e.target.value,
                          barcode: "",
                        })
                      }
                      className={`w-full px-3.5 py-2 bg-[#fcf8f2] border rounded-xl text-sm text-[#2b211b] focus:outline-none ${
                        isDuplicateDraft
                          ? "border-[#c94037]"
                          : "border-[#e2d4c4] focus:border-[#e85d35]"
                      }`}
                    />
                    {isDuplicateDraft && (
                      <p className="text-xs font-semibold text-[#c94037] mt-1">
                        Duplicate blocked: this product is already logged in FoodScore.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-xs font-bold text-[#5e4f44] mb-1">
                        Category
                      </label>
                      <select
                        value={newFood.category}
                        onChange={(e) => {
                          const nextCat = e.target.value;
                          setNewFood({ ...newFood, category: nextCat });
                          if (newFood.name.trim()) {
                            fetchBrandPhotos({
                              q: newFood.name,
                              category: nextCat,
                            });
                          }
                        }}
                        className="w-full px-3 py-2 bg-[#fcf8f2] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-[#5e4f44]">
                          Auto-Fetched MRP
                        </label>
                        {newFood.name.trim() && (
                          <button
                            type="button"
                            disabled={searchingBrandPhotos}
                            onClick={() =>
                              fetchBrandPhotos({
                                q: newFood.name,
                                category: newFood.category,
                              })
                            }
                            className="text-[11px] font-bold text-[#e85d35] hover:underline disabled:opacity-40"
                          >
                            {searchingBrandPhotos ? "Fetching..." : "Refresh MRP"}
                          </button>
                        )}
                      </div>
                      <div className="px-3.5 py-2 bg-[#f6efe4] border border-[#e2d4c4] rounded-xl flex items-center justify-between gap-2 min-h-[38px]">
                        <span className="text-sm font-extrabold text-[#2b211b]">
                          {searchingBrandPhotos
                            ? "Fetching..."
                            : newFood.price
                            ? `MRP ₹${newFood.price}`
                            : "Auto on select"}
                        </span>
                        {newFood.mrp_source && (
                          <span className="text-[10px] font-bold text-[#7a685b] truncate max-w-[140px]">
                            {newFood.mrp_source}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#5e4f44] mb-1">
                      Description / Notes
                    </label>
                    <textarea
                      rows="2"
                      placeholder="Add a short description or note about this product..."
                      value={newFood.description}
                      onChange={(e) =>
                        setNewFood({ ...newFood, description: e.target.value })
                      }
                      className="w-full px-3.5 py-2 bg-[#fcf8f2] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-bold text-[#5e4f44]">
                        Brand Packshot Image URL
                      </label>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={!newFood.name.trim() || searchingBrandPhotos}
                          onClick={() => fetchBrandPhotos({ q: newFood.name })}
                          className="text-[11px] font-bold text-[#e85d35] hover:underline disabled:opacity-40"
                        >
                          {searchingBrandPhotos
                            ? "Finding brand photo..."
                            : "Find Brand Photo"}
                        </button>
                        {newFood.name.trim() && (
                          <a
                            href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
                              `${newFood.name} official product packshot`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-[#7a685b] hover:text-[#2b211b]"
                          >
                            Search Images ↗
                          </a>
                        )}
                      </div>
                    </div>

                    <input
                      value={newFood.image_url}
                      placeholder="Auto-filled from brand storefront or paste official packshot URL..."
                      onChange={(e) =>
                        setNewFood({ ...newFood, image_url: e.target.value })
                      }
                      className="w-full px-3.5 py-2 bg-[#fcf8f2] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                    />

                    {(newFood.image_url || brandPhotos.length > 0) && (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        {newFood.image_url && (
                          <div className="w-16 h-16 rounded-xl bg-white border border-[#e9ddd0] p-1.5 flex items-center justify-center shrink-0">
                            <img
                              src={newFood.image_url}
                              alt="Selected packshot"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        )}
                        {brandPhotos.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {brandPhotos.map((photo, i) => {
                              const active = newFood.image_url === photo.url;
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  title={`${photo.source}: ${photo.title}`}
                                  onClick={() =>
                                    setNewFood((prev) => ({
                                      ...prev,
                                      image_url: photo.url,
                                    }))
                                  }
                                  className={`w-12 h-12 rounded-lg bg-white p-1 flex items-center justify-center border-2 transition ${
                                    active
                                      ? "border-[#e85d35] scale-105"
                                      : "border-[#e9ddd0] opacity-75 hover:opacity-100"
                                  }`}
                                >
                                  <img
                                    src={photo.url}
                                    alt={photo.title}
                                    className="w-full h-full object-contain"
                                  />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-2.5 pt-2 border-t border-[#efe5d8]">
                    {[
                      ["calories", "Calories"],
                      ["protein", "Protein (g)"],
                      ["carbs", "Carbs (g)"],
                      ["fat", "Fat (g)"],
                      ["sugar", "Sugar (g)"],
                      ["fiber", "Fiber (g)"],
                      ["sodium", "Sodium (mg)"],
                    ].map(([field, label]) => (
                      <div key={field}>
                        <label className="block text-[11px] font-semibold text-[#7a685b] mb-1">
                          {label}
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={newFood[field]}
                          onChange={(e) =>
                            setNewFood({
                              ...newFood,
                              [field]: Number(e.target.value),
                            })
                          }
                          className="w-full px-2 py-1.5 bg-[#fcf8f2] border border-[#e2d4c4] rounded-lg text-sm text-[#2b211b]"
                        />
                      </div>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={isDuplicateDraft}
                    className={`w-full py-2.5 rounded-xl font-bold text-sm transition flex items-center justify-center gap-1.5 ${
                      isDuplicateDraft
                        ? "bg-[#efe5d8] text-[#a59688] cursor-not-allowed"
                        : "bg-[#e85d35] hover:bg-[#d44c26] text-white shadow-sm"
                    }`}
                  >
                    Submit Product (+25 <MuffinIcon className="w-4 h-4" />)
                  </button>
                </form>
              </div>
            )}

            {/* RANKINGS VIEW (Open Editorial Ledger) */}
            {tab === "rankings" && (
              <div className="max-w-5xl mx-auto pt-2">
                <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#e9ddd0]">
                  <div>
                    <h1 className="font-editorial text-3xl font-bold text-[#2b211b]">
                      Rankings
                    </h1>
                    <p className="text-sm text-[#7a685b] mt-1">
                      Compare packaged foods by nutrition, community rating, MRP, or value
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-5">
                    <select
                      value={rankCategory}
                      onChange={(e) => setRankCategory(e.target.value)}
                      className="pb-1.5 bg-transparent border-b border-[#e2d4c4] text-sm font-bold text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                    >
                      <option value="All">All Categories</option>
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>

                    <select
                      value={rankSort}
                      onChange={(e) => setRankSort(e.target.value)}
                      className="pb-1.5 bg-transparent border-b border-[#e2d4c4] text-sm font-bold text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                    >
                      <option value="nutrition_score">Sort: Nutrition Score</option>
                      <option value="community_score">Sort: Community Score</option>
                      <option value="rating_count">Sort: Most Rated</option>
                      <option value="price_asc">Sort: MRP (Low to High)</option>
                      <option value="value">Sort: Best Value</option>
                    </select>
                  </div>
                </div>

                {rankedProducts.length === 0 ? (
                  <p className="py-12 text-center text-[#7a685b] text-sm">
                    No products match this filter.
                  </p>
                ) : (
                  <div className="divide-y divide-[#efe5d8]">
                    {rankedProducts.map((p, i) => (
                      <div
                        key={p.id}
                        onClick={() => openDetail(p.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === "Enter" && openDetail(p.id)}
                        className="group flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 py-4 px-2 -mx-2 rounded-xl hover:bg-[#f6efe4]/70 cursor-pointer transition"
                      >
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          <span className="w-7 text-sm font-extrabold text-[#8f7d70] shrink-0">
                            {i + 1}
                          </span>

                          <div className="w-11 h-11 rounded-lg bg-white border border-[#e9ddd0] p-1 overflow-hidden shrink-0 flex items-center justify-center">
                            {p.image_url ? (
                              <img
                                src={p.image_url}
                                alt={formatTitle(p.name)}
                                className="w-full h-full object-contain"
                              />
                            ) : null}
                          </div>

                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#2b211b] group-hover:text-[#e85d35] truncate transition">
                              {formatTitle(p.name)}
                            </div>
                            <div className="text-xs text-[#7a685b] truncate font-semibold">
                              {p.category} · MRP ₹{p.price}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-6 shrink-0 pl-11 sm:pl-0">
                          <div className="text-right w-16">
                            <div className="text-[10px] uppercase tracking-wider text-[#7a685b] font-bold">
                              Nutrition
                            </div>
                            <div className="text-sm font-extrabold text-[#268755]">
                              {p.nutrition_score}
                            </div>
                          </div>

                          <div className="text-right w-16">
                            <div className="text-[10px] uppercase tracking-wider text-[#7a685b] font-bold">
                              Community
                            </div>
                            <div className="text-sm font-extrabold text-[#e85d35]">
                              {p.rating_count > 0 ? p.community_score : "—"}
                            </div>
                          </div>

                          <a
                            href={getYouTubeSearchUrl(p.name)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title={`Search "${formatTitle(p.name)}" on YouTube`}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5e4f44] hover:text-[#e12d2d] transition"
                          >
                            <YouTubeIcon className="w-4 h-4 text-[#e12d2d]" />
                            <span className="hidden md:inline">YouTube</span>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* MUFFINS STORE VIEW */}
            {tab === "store" && (
              <StoreView
                session={session}
                onOpenAccount={() => setTab("account")}
                onOpenAuthModal={(mode) => setAuthModalMode(mode)}
                onOrderCompleted={handleProfileUpdated}
                notify={notify}
                MuffinIcon={MuffinIcon}
              />
            )}

            {/* ACCOUNT MANAGER VIEW */}
            {tab === "account" && (
              <AccountManagerView
                session={session}
                savedAccounts={savedAccounts}
                activeToken={activeToken}
                onAuthSuccess={handleAuthSuccess}
                onSwitchAccount={handleSwitchAccount}
                onRemoveSavedAccount={handleRemoveSavedAccount}
                onLogoutCurrent={handleLogoutCurrent}
                onSwitchToGuest={handleSwitchToGuest}
                onOpenAuthModal={(mode) => setAuthModalMode(mode)}
                onProfileUpdated={handleProfileUpdated}
                onAccountDeleted={handleAccountDeleted}
                onDeleteProduct={handleDeleteProduct}
                onToggleFollow={handleToggleFollow}
                onSelectProduct={openDetail}
                notify={notify}
              />
            )}
          </div>
        </main>
      </div>

      {/* Toast Notification */}
      {toast.message && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl text-sm font-bold shadow-xl flex items-center gap-2 ${
            toast.isError
              ? "bg-[#c94037] text-white"
              : "bg-[#2b211b] text-[#fcf8f2]"
          }`}
        >
          <span>{toast.message}</span>
          {!toast.isError && <MuffinIcon className="w-4 h-4" />}
        </div>
      )}

      {/* PRODUCT DETAIL, RATING & COMMENTS MODAL */}
      {selectedDetail && (
        <div
          onClick={() => setSelectedDetail(null)}
          className="fixed inset-0 z-40 bg-[#2b211b]/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#fffdf9] border border-[#e9ddd0] rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#efe5d8] pb-4 gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#f6efe4] text-[#5e4f44]">
                    {selectedDetail.product.nutrition_source}
                  </span>
                  <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-[#fef6e6] text-[#b4690e]">
                    MRP ₹{selectedDetail.product.price}
                  </span>
                  <a
                    href={getYouTubeSearchUrl(selectedDetail.product.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#fcf8f2] border border-[#e9ddd0] text-[#2b211b] hover:border-[#e12d2d]/50 hover:text-[#e12d2d] transition"
                  >
                    <YouTubeIcon className="w-3.5 h-3.5 text-[#e12d2d]" />
                    Search on YouTube ↗
                  </a>

                  {isSelectedDetailOwner &&
                    (confirmModalDelete ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteProduct(selectedDetail.product.id)
                          }
                          className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#c94037] text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmModalDelete(false)}
                          className="text-[11px] font-semibold text-[#7a685b]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmModalDelete(true)}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#fdecea] text-[#c94037] hover:bg-[#fadbd7] transition"
                      >
                        Delete Product
                      </button>
                    ))}
                </div>
                <h2 className="font-editorial text-2xl font-bold text-[#2b211b] mt-2.5">
                  {formatTitle(selectedDetail.product.name)}
                </h2>
                <p className="text-sm font-semibold text-[#7a685b]">
                  {selectedDetail.product.category}
                </p>
                {selectedDetail.product.description && (
                  <p className="text-sm text-[#4f4238] mt-2 leading-relaxed">
                    {selectedDetail.product.description}
                  </p>
                )}
                <UploaderBadge
                  product={selectedDetail.product}
                  currentUser={session.user}
                  onToggleFollow={handleToggleFollow}
                />
              </div>
              <button
                onClick={() => setSelectedDetail(null)}
                className="text-[#7a685b] hover:text-[#2b211b] text-2xl font-bold px-2 leading-none"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-5">
              {/* Nutrition Table */}
              <div>
                <h3 className="font-bold text-sm text-[#2b211b] mb-3">
                  Nutrition per 100g{" "}
                  <span className="text-[#268755] font-extrabold">
                    ({selectedDetail.product.nutrition_score}/100)
                  </span>
                </h3>
                <table className="w-full text-sm border border-[#e9ddd0] rounded-2xl overflow-hidden bg-[#fcf8f2]">
                  <tbody className="divide-y divide-[#efe5d8]">
                    {[
                      ["Calories", `${selectedDetail.product.calories} kcal`],
                      ["Protein", `${selectedDetail.product.protein} g`],
                      ["Carbohydrates", `${selectedDetail.product.carbs} g`],
                      ["Fat", `${selectedDetail.product.fat} g`],
                      ["Sugar", `${selectedDetail.product.sugar} g`],
                      ["Fiber", `${selectedDetail.product.fiber} g`],
                      ["Sodium", `${selectedDetail.product.sodium} mg`],
                    ].map(([k, v]) => (
                      <tr key={k}>
                        <td className="px-3.5 py-2 text-[#7a685b] font-semibold">
                          {k}
                        </td>
                        <td className="px-3.5 py-2 text-right font-bold text-[#2b211b]">
                          {v}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Community Rating Form (No Price/Affordability Input) */}
              <form onSubmit={submitModalRating} className="space-y-3.5">
                <h3 className="font-bold text-sm text-[#2b211b] flex items-center gap-2">
                  Rate &amp; Review
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-[#fef6e6] text-[#d98218]">
                    +50 <MuffinIcon className="w-3.5 h-3.5" />
                  </span>
                </h3>

                <div className="space-y-2.5">
                  {RATING_FIELDS.map(([field, label]) => (
                    <div
                      key={field}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-2xl bg-[#fcf8f2] border border-[#efe5d8]"
                    >
                      <span className="text-xs font-extrabold text-[#5e4f44]">
                        {label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((num) => {
                          const selected = ratingForm[field] === num;
                          return (
                            <button
                              key={num}
                              type="button"
                              onClick={() =>
                                setRatingForm({ ...ratingForm, [field]: num })
                              }
                              className={`w-8 h-8 rounded-xl text-xs font-extrabold border transition ${
                                selected
                                  ? "bg-[#e85d35] text-white border-transparent shadow-sm scale-105"
                                  : "bg-[#fffdf9] text-[#7a685b] border-[#e2d4c4] hover:border-[#e85d35]/60 hover:text-[#2b211b]"
                              }`}
                            >
                              {num}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <input
                    type="text"
                    maxLength={250}
                    placeholder="Optional short review note..."
                    value={ratingForm.comment}
                    onChange={(e) =>
                      setRatingForm({ ...ratingForm, comment: e.target.value })
                    }
                    className="w-full px-3.5 py-2 bg-[#fcf8f2] border border-[#e9ddd0] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl font-bold text-sm text-white bg-[#e85d35] hover:bg-[#d44c26] transition flex items-center justify-center gap-1.5 shadow-sm"
                >
                  Submit Rating (+50 <MuffinIcon className="w-4 h-4" />)
                </button>
              </form>
            </div>

            {/* Comments Section in Modal */}
            <div className="pt-4 border-t border-[#efe5d8]">
              <h3 className="font-bold text-sm text-[#2b211b] mb-3">
                Community Comments ({(selectedDetail.comments || []).length})
              </h3>
              <form onSubmit={submitModalComment} className="flex gap-2 mb-3">
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Add a comment about this product..."
                  value={modalComment}
                  onChange={(e) => setModalComment(e.target.value)}
                  className="flex-1 px-3.5 py-2 bg-[#fcf8f2] border border-[#e9ddd0] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                />
                <button
                  type="submit"
                  disabled={!modalComment.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition disabled:opacity-40"
                >
                  Post
                </button>
              </form>
              <div className="divide-y divide-[#efe5d8] max-h-48 overflow-y-auto">
                {(selectedDetail.comments || []).length === 0 ? (
                  <p className="text-xs text-[#8f7d70] py-3">
                    No comments yet.
                  </p>
                ) : (
                  (selectedDetail.comments || []).map((c) => (
                    <div key={c.id} className="py-2">
                      <div className="text-xs font-bold text-[#2b211b]">
                        {c.author_name || "Foodie Guest"}{" "}
                        {c.author_username && (
                          <span className="text-[#e85d35] font-semibold">
                            @{c.author_username}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#4f4238] mt-0.5">{c.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AUTH / ADD ACCOUNT MODAL */}
      {authModalMode && (
        <div
          onClick={() => setAuthModalMode(null)}
          className="fixed inset-0 z-40 bg-[#2b211b]/45 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="max-w-md w-full">
            <AuthFormCard
              isModal={true}
              initialMode={authModalMode}
              guestPoints={session.guest_points || 0}
              onAuthSuccess={handleAuthSuccess}
              onCancel={() => setAuthModalMode(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
