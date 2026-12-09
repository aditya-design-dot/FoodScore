import { useEffect, useRef, useState } from "react";
import { api } from "../api";

export const AVATAR_THEMES = {
  sunset: {
    label: "Tomato Coral",
    classes: "bg-[#e85d35]",
  },
  ocean: {
    label: "Blueberry",
    classes: "bg-[#4f78a8]",
  },
  emerald: {
    label: "Basil",
    classes: "bg-[#268755]",
  },
  violet: {
    label: "Berry Jam",
    classes: "bg-[#9b4d7c]",
  },
  amber: {
    label: "Honey Butter",
    classes: "bg-[#d98218]",
  },
};

function getInitials(name = "Guest") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "G";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AvatarBadge({
  name = "Guest",
  color = "sunset",
  size = "md",
  isGuest = false,
}) {
  const sizeClass =
    size === "lg"
      ? "w-16 h-16 text-xl rounded-2xl"
      : size === "sm"
      ? "w-7 h-7 text-[11px] rounded-full"
      : "w-10 h-10 text-sm rounded-xl";

  if (isGuest) {
    return (
      <div
        className={`${sizeClass} bg-[#f6efe4] border border-[#e9ddd0] text-[#7a685b] font-bold flex items-center justify-center shrink-0`}
      >
        <svg
          className={size === "sm" ? "w-3.5 h-3.5" : "w-5 h-5"}
          fill="none"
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
      </div>
    );
  }

  const theme = AVATAR_THEMES[color] || AVATAR_THEMES.sunset;
  return (
    <div
      className={`${sizeClass} ${theme.classes} text-white font-extrabold flex items-center justify-center shrink-0 shadow-sm`}
    >
      {getInitials(name)}
    </div>
  );
}

export function AccountHeaderMenu({
  user,
  savedAccounts,
  activeToken,
  onOpenAccountTab,
  onOpenAuthModal,
  onSwitchAccount,
  onSwitchToGuest,
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const otherAccounts = savedAccounts.filter((acc) => acc.token !== activeToken);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2.5 bg-[#fffdf9]/95 backdrop-blur-md border border-[#e9ddd0] hover:border-[#e85d35]/70 pl-2 pr-3.5 py-1.5 rounded-full shadow-sm transition"
      >
        <AvatarBadge
          name={user ? user.display_name : "Guest"}
          color={user?.avatar_color}
          size="sm"
          isGuest={!user}
        />
        <span className="text-xs font-bold text-[#2b211b] max-w-[120px] truncate">
          {user ? `@${user.username}` : "Guest"}
        </span>
        <svg
          className={`w-3.5 h-3.5 text-[#7a685b] transition-transform ${
            open ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 bg-[#fffdf9] border border-[#e9ddd0] rounded-2xl shadow-xl p-2 z-50">
          <div className="px-3 py-2.5 border-b border-[#efe5d8] flex items-center gap-2.5">
            <AvatarBadge
              name={user ? user.display_name : "Guest"}
              color={user?.avatar_color}
              size="md"
              isGuest={!user}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-[#2b211b] truncate">
                {user ? user.display_name : "Guest Session"}
              </div>
              <div className="text-xs text-[#7a685b] truncate">
                {user ? `@${user.username}` : "Browsing as guest"}
              </div>
            </div>
          </div>

          <div className="py-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAccountTab();
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-[#2b211b] hover:bg-[#f6efe4] transition flex items-center justify-between"
            >
              <span>{user ? "Open Account" : "Sign In / Create Account"}</span>
              <span className="text-[#e85d35]">→</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAuthModal("login");
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#5e4f44] hover:bg-[#f6efe4] hover:text-[#2b211b] transition"
            >
              + Add Another Account
            </button>
          </div>

          {otherAccounts.length > 0 && (
            <div className="border-t border-[#efe5d8] pt-2 mt-1">
              <div className="px-3 pb-1 text-[10px] uppercase tracking-wider text-[#8f7d70] font-bold">
                Switch Account
              </div>
              <div className="space-y-0.5 max-h-44 overflow-y-auto">
                {otherAccounts.map((acc) => (
                  <button
                    key={acc.token}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSwitchAccount(acc);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-[#f6efe4] transition text-left"
                  >
                    <AvatarBadge
                      name={acc.user?.display_name || acc.user?.username}
                      color={acc.user?.avatar_color}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#2b211b] truncate">
                        {acc.user?.display_name}
                      </div>
                      <div className="text-[11px] text-[#7a685b] truncate">
                        @{acc.user?.username}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {user && (
            <div className="border-t border-[#efe5d8] pt-1.5 mt-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onSwitchToGuest();
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#7a685b] hover:bg-[#f6efe4] hover:text-[#2b211b] transition"
              >
                Switch to Guest Mode
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AuthFormCard({
  initialMode = "login",
  guestPoints = 0,
  onAuthSuccess,
  onCancel,
  isModal = false,
}) {
  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [avatarColor, setAvatarColor] = useState("sunset");
  const [claimGuest, setClaimGuest] = useState(true);

  useEffect(() => {
    setMode(initialMode);
    setError("");
  }, [initialMode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      let res;
      if (mode === "login") {
        res = await api.login({
          identifier,
          password,
          claim_guest: guestPoints > 0 ? claimGuest : false,
        });
      } else {
        res = await api.register({
          display_name: displayName,
          username,
          email,
          password,
          avatar_color: avatarColor,
          claim_guest: claimGuest,
        });
      }
      onAuthSuccess(res);
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={
        isModal
          ? "bg-[#fffdf9] border border-[#e9ddd0] rounded-2xl p-6 shadow-2xl"
          : ""
      }
    >
      <div className="flex items-center justify-between border-b border-[#e9ddd0] mb-6">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`pb-3 text-sm font-bold border-b-2 -mb-px transition ${
              mode === "login"
                ? "border-[#e85d35] text-[#2b211b]"
                : "border-transparent text-[#7a685b] hover:text-[#2b211b]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
            }}
            className={`pb-3 text-sm font-bold border-b-2 -mb-px transition ${
              mode === "register"
                ? "border-[#e85d35] text-[#2b211b]"
                : "border-transparent text-[#7a685b] hover:text-[#2b211b]"
            }`}
          >
            Create Account
          </button>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-[#7a685b] hover:text-[#2b211b] text-xl font-bold pb-2 px-1 leading-none"
          >
            ×
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#fdecea] border border-[#f5c2bc] text-xs text-[#b5372b] font-semibold">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
                  Display Name
                </label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full px-3.5 py-2.5 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
                  Username
                </label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="aarav_eats"
                  className="w-full px-3.5 py-2.5 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5e4f44] mb-2">
                Avatar Color
              </label>
              <div className="flex items-center gap-3">
                {Object.entries(AVATAR_THEMES).map(([key, theme]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAvatarColor(key)}
                    title={theme.label}
                    className={`w-7 h-7 rounded-full ${theme.classes} transition ${
                      avatarColor === key
                        ? "ring-2 ring-[#2b211b] ring-offset-2 ring-offset-[#fcf8f2] scale-110"
                        : "opacity-70 hover:opacity-100"
                    }`}
                  />
                ))}
              </div>
            </div>
          </>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
              Username or Email
            </label>
            <input
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="aarav_eats or you@example.com"
              className="w-full px-3.5 py-2.5 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
            Password
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              minLength={mode === "register" ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === "register" ? "At least 6 characters" : "Enter your password"
              }
              className="w-full px-3.5 py-2.5 pr-16 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#7a685b] hover:text-[#2b211b]"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {guestPoints > 0 && (
          <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={claimGuest}
              onChange={(e) => setClaimGuest(e.target.checked)}
              className="mt-0.5 accent-[#e85d35]"
            />
            <span className="text-xs text-[#5e4f44] leading-relaxed">
              Merge my current guest session ({guestPoints} muffins, votes &amp; ratings)
              into this account.
            </span>
          </label>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl font-bold text-sm text-white bg-[#e85d35] hover:bg-[#d44c26] transition shadow-sm disabled:opacity-50"
        >
          {loading
            ? "Please wait..."
            : mode === "login"
            ? "Sign In"
            : "Create FoodScore Account"}
        </button>
      </form>
    </div>
  );
}

export function AccountManagerView({
  session,
  savedAccounts,
  activeToken,
  onAuthSuccess,
  onSwitchAccount,
  onRemoveSavedAccount,
  onLogoutCurrent,
  onSwitchToGuest,
  onOpenAuthModal,
  onProfileUpdated,
  onAccountDeleted,
  onDeleteProduct,
  onToggleFollow,
  onSelectProduct,
  notify,
}) {
  const user = session?.user || null;
  const [subTab, setSubTab] = useState("activity");
  const [activityFilter, setActivityFilter] = useState("products");
  const [activity, setActivity] = useState({
    products: [],
    ratings: [],
    votes: [],
    following: [],
  });
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState(null);

  const [profileForm, setProfileForm] = useState({
    display_name: "",
    username: "",
    email: "",
    bio: "",
    avatar_color: "sunset",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [savingPassword, setSavingPassword] = useState(false);

  const [deletePassword, setDeletePassword] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      display_name: user.display_name || "",
      username: user.username || "",
      email: user.email || "",
      bio: user.bio || "",
      avatar_color: user.avatar_color || "sunset",
    });
  }, [user]);

  const loadActivity = () => {
    setLoadingActivity(true);
    api
      .getSessionActivity()
      .then((data) => {
        setActivity({
          products: data?.products || [],
          ratings: data?.ratings || [],
          votes: data?.votes || [],
          following: data?.following || [],
        });
      })
      .catch(() => {})
      .finally(() => {
        setLoadingActivity(false);
      });
  };

  useEffect(() => {
    loadActivity();
  }, [
    user?.id,
    user?.products_added,
    user?.ratings_given,
    user?.upvotes_cast,
    user?.downvotes_cast,
    user?.following_count,
    session?.session_id,
    session?.products_added,
    session?.ratings_given,
  ]);

  const handleDeleteUploaded = async (productId) => {
    await onDeleteProduct(productId);
    setConfirmDeleteProductId(null);
    loadActivity();
  };

  const handleUnfollowFromList = async (targetUserId) => {
    if (!onToggleFollow) return;
    await onToggleFollow(targetUserId);
    loadActivity();
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateProfile(profileForm);
      onProfileUpdated(res.user);
      notify("Profile updated!");
    } catch (err) {
      notify(err.message || "Could not update profile.", true);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      notify("New passwords do not match.", true);
      return;
    }
    setSavingPassword(true);
    try {
      await api.changePassword({
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });
      setPasswordForm({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
      notify("Password updated! Other sessions signed out.");
    } catch (err) {
      notify(err.message || "Could not change password.", true);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleClaimGuest = async () => {
    try {
      const res = await api.claimGuestProgress();
      onProfileUpdated(res.user);
      notify(
        `Claimed +${res.claimed.claimed_points} muffins from guest session!`
      );
    } catch (err) {
      notify(err.message || "Could not claim guest progress.", true);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleting(true);
    try {
      await api.deleteAccount(deletePassword);
      setDeletePassword("");
      setConfirmDeleteOpen(false);
      onAccountDeleted();
    } catch (err) {
      notify(err.message || "Could not delete account.", true);
    } finally {
      setDeleting(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-4xl mx-auto pt-2 pb-12">
        <div className="mb-8">
          <h1 className="font-editorial text-3xl font-bold text-[#2b211b]">
            Join the Foodie Club
          </h1>
          <p className="text-sm text-[#7a685b] mt-1">
            Save your muffins, spend them in the Rewards Store, and manage your uploaded snacks.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7">
            <AuthFormCard
              initialMode="login"
              guestPoints={session?.points || 0}
              onAuthSuccess={onAuthSuccess}
            />
          </div>

          <div className="lg:col-span-5 lg:border-l lg:border-[#e9ddd0] lg:pl-8 space-y-8">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <AvatarBadge isGuest size="md" />
                <div>
                  <h3 className="text-sm font-bold text-[#2b211b]">
                    Current Guest Session
                  </h3>
                  <p className="text-xs text-[#7a685b]">
                    Stored locally in this browser
                  </p>
                </div>
              </div>
              <div className="flex items-baseline gap-6 pt-2 text-sm">
                <div>
                  <span className="text-xl font-extrabold text-[#d98218]">
                    {session?.points || 0}
                  </span>{" "}
                  <span className="text-xs text-[#7a685b]">muffins</span>
                </div>
                <div>
                  <span className="text-xl font-extrabold text-[#2b211b]">
                    {session?.products_added || 0}
                  </span>{" "}
                  <span className="text-xs text-[#7a685b]">added</span>
                </div>
                <div>
                  <span className="text-xl font-extrabold text-[#2b211b]">
                    {session?.ratings_given || 0}
                  </span>{" "}
                  <span className="text-xs text-[#7a685b]">rated</span>
                </div>
              </div>
            </div>

            {savedAccounts.length > 0 && (
              <div className="pt-6 border-t border-[#e9ddd0]">
                <h3 className="text-sm font-bold text-[#2b211b]">
                  Saved on This Device
                </h3>
                <p className="text-xs text-[#7a685b] mt-0.5 mb-3">
                  Jump back into a signed-in account.
                </p>
                <div className="divide-y divide-[#efe5d8]">
                  {savedAccounts.map((acc) => (
                    <div
                      key={acc.token}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onSwitchAccount(acc)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left hover:opacity-85"
                      >
                        <AvatarBadge
                          name={acc.user?.display_name || acc.user?.username}
                          color={acc.user?.avatar_color}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#2b211b] truncate">
                            {acc.user?.display_name}
                          </div>
                          <div className="text-[11px] text-[#7a685b] truncate">
                            @{acc.user?.username}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSavedAccount(acc)}
                        className="text-[11px] font-semibold text-[#8f7d70] hover:text-[#c94037] px-2 py-1"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Guest Uploaded Products & Delete Support */}
            <div className="pt-6 border-t border-[#e9ddd0]">
              <h3 className="text-sm font-bold text-[#2b211b]">
                Products You Added as Guest ({activity.products.length})
              </h3>
              <p className="text-xs text-[#7a685b] mt-0.5 mb-3">
                Manage or delete snacks uploaded from this guest session.
              </p>

              {loadingActivity ? (
                <p className="text-xs text-[#7a685b]">Loading...</p>
              ) : activity.products.length === 0 ? (
                <p className="text-xs text-[#8f7d70]">
                  No products uploaded in this guest session yet.
                </p>
              ) : (
                <div className="divide-y divide-[#efe5d8]">
                  {activity.products.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProduct(p.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        <div className="w-9 h-9 rounded-lg bg-white border border-[#e9ddd0] p-0.5 overflow-hidden shrink-0 flex items-center justify-center">
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="w-full h-full object-contain"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#2b211b] truncate">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-[#7a685b] truncate">
                            {p.category} · MRP ₹{p.price}
                          </div>
                        </div>
                      </button>

                      {confirmDeleteProductId === p.id ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDeleteUploaded(p.id)}
                            className="px-2 py-1 rounded-lg bg-[#c94037] text-white text-[11px] font-bold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProductId(null)}
                            className="text-[11px] font-semibold text-[#7a685b]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProductId(p.id)}
                          className="text-xs font-bold text-[#c94037] hover:underline shrink-0"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const totalVotesCast =
    (user.upvotes_cast || 0) + (user.downvotes_cast || 0);

  return (
    <div className="max-w-4xl mx-auto pt-2 pb-12">
      {/* Open Editorial Profile Header */}
      <div className="pb-6 border-b border-[#e9ddd0]">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <AvatarBadge
              name={user.display_name}
              color={user.avatar_color}
              size="lg"
            />
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 className="font-editorial text-3xl font-bold text-[#2b211b]">
                  {user.display_name}
                </h1>
                <span className="text-sm font-bold text-[#e85d35]">
                  @{user.username}
                </span>
              </div>
              <p className="text-xs text-[#7a685b] mt-0.5">{user.email}</p>
              {user.bio && (
                <p className="text-sm text-[#4f4238] mt-2.5 max-w-xl leading-relaxed">
                  {user.bio}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
            <button
              type="button"
              onClick={() => onOpenAuthModal("login")}
              className="text-[#5e4f44] hover:text-[#2b211b] transition"
            >
              + Add Account
            </button>
            <span className="text-[#e2d4c4]">|</span>
            <button
              type="button"
              onClick={onSwitchToGuest}
              className="text-[#7a685b] hover:text-[#2b211b] transition"
            >
              Guest Mode
            </button>
            <span className="text-[#e2d4c4]">|</span>
            <button
              type="button"
              onClick={onLogoutCurrent}
              className="text-[#c94037] hover:underline transition"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Inline Typographic Stats Strip */}
        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 mt-6">
          <div>
            <span className="text-2xl font-extrabold text-[#d98218]">
              {user.points}
            </span>{" "}
            <span className="text-xs text-[#7a685b] font-semibold">muffins</span>
          </div>
          <div>
            <span className="text-2xl font-extrabold text-[#2b211b]">
              {user.products_added}
            </span>{" "}
            <span className="text-xs text-[#7a685b] font-semibold">
              products added
            </span>
          </div>
          <div>
            <span className="text-2xl font-extrabold text-[#268755]">
              {user.ratings_given}
            </span>{" "}
            <span className="text-xs text-[#7a685b] font-semibold">
              ratings given
            </span>
          </div>
          <div>
            <span className="text-2xl font-extrabold text-[#2b211b]">
              {totalVotesCast}
            </span>{" "}
            <span className="text-xs text-[#7a685b] font-semibold">
              votes ({user.upvotes_cast || 0}↑ / {user.downvotes_cast || 0}↓)
            </span>
          </div>
          <div>
            <span className="text-2xl font-extrabold text-[#e85d35]">
              {user.followers_count || 0}
            </span>{" "}
            <span className="text-xs text-[#7a685b] font-semibold">
              followers
            </span>
          </div>
          <div>
            <span className="text-2xl font-extrabold text-[#2b211b]">
              {user.following_count || 0}
            </span>{" "}
            <span className="text-xs text-[#7a685b] font-semibold">
              following
            </span>
          </div>
        </div>
      </div>

      {/* Unclaimed Guest Progress Inline Notice */}
      {session?.guest_points > 0 && (
        <div className="py-4 border-b border-[#e9ddd0] flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-[#2b211b]">
            You have{" "}
            <span className="font-extrabold text-[#d98218]">
              +{session.guest_points} guest muffins
            </span>{" "}
            stored in this browser.
          </div>
          <button
            type="button"
            onClick={handleClaimGuest}
            className="px-4 py-1.5 rounded-full text-xs font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition"
          >
            Claim to @{user.username}
          </button>
        </div>
      )}

      {/* Editorial Underline Sub-Navigation */}
      <div className="flex items-center gap-7 border-b border-[#e9ddd0] mt-4">
        {[
          ["activity", "My Activity"],
          ["profile", "Edit Profile"],
          ["security", "Security & Accounts"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`py-3 text-sm font-bold border-b-2 -mb-px transition ${
              subTab === key
                ? "border-[#e85d35] text-[#2b211b]"
                : "border-transparent text-[#7a685b] hover:text-[#2b211b]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: MY ACTIVITY */}
      {subTab === "activity" && (
        <div className="pt-6">
          <div className="flex flex-wrap items-center gap-6 mb-5">
            {[
              ["products", `Products (${activity.products.length})`],
              ["ratings", `Ratings (${activity.ratings.length})`],
              ["votes", `Votes (${activity.votes.length})`],
              ["following", `Following (${activity.following.length})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActivityFilter(key)}
                className={`text-xs font-bold transition pb-1 border-b-2 ${
                  activityFilter === key
                    ? "text-[#e85d35] border-[#e85d35]"
                    : "text-[#7a685b] border-transparent hover:text-[#2b211b]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loadingActivity ? (
            <p className="text-xs text-[#7a685b] py-8">Loading activity...</p>
          ) : activityFilter === "following" ? (
            activity.following.length === 0 ? (
              <p className="text-sm text-[#7a685b] py-8">
                You aren&apos;t following any foodies yet. Follow uploaders directly from any snack reel!
              </p>
            ) : (
              <div className="divide-y divide-[#efe5d8]">
                {activity.following.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-4 py-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge
                        name={f.display_name}
                        color={f.avatar_color}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#2b211b] truncate">
                          {f.display_name}
                        </div>
                        <div className="text-xs text-[#7a685b] truncate">
                          @{f.username} · {f.followers_count}{" "}
                          {f.followers_count === 1 ? "follower" : "followers"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUnfollowFromList(f.id)}
                      className="px-3 py-1 rounded-full text-xs font-bold border border-[#e9ddd0] text-[#5e4f44] hover:border-[#c94037] hover:text-[#c94037] transition"
                    >
                      Following
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : activityFilter === "products" ? (
            activity.products.length === 0 ? (
              <p className="text-sm text-[#7a685b] py-8">
                You haven&apos;t added any products under this account yet.
              </p>
            ) : (
              <div className="divide-y divide-[#efe5d8]">
                {activity.products.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 py-3.5 hover:bg-[#f6efe4]/60 px-2 -mx-2 rounded-xl transition"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProduct(p.id)}
                      className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                    >
                      <div className="w-11 h-11 rounded-lg bg-white border border-[#e9ddd0] p-1 overflow-hidden shrink-0 flex items-center justify-center">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="w-full h-full object-contain"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#2b211b] truncate">
                          {p.name}
                        </div>
                        <div className="text-xs text-[#7a685b] truncate">
                          {p.category} · MRP ₹{p.price}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-xs font-extrabold text-[#268755]">
                        Nutrition {p.nutrition_score}
                      </span>

                      {confirmDeleteProductId === p.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDeleteUploaded(p.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#c94037] text-white text-xs font-bold hover:bg-[#ad3129]"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProductId(null)}
                            className="text-xs font-semibold text-[#7a685b] hover:text-[#2b211b]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProductId(p.id)}
                          className="text-xs font-bold text-[#c94037] hover:underline"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : activityFilter === "ratings" ? (
            activity.ratings.length === 0 ? (
              <p className="text-sm text-[#7a685b] py-8">
                You haven&apos;t rated any products under this account yet.
              </p>
            ) : (
              <div className="divide-y divide-[#efe5d8]">
                {activity.ratings.map((r) => {
                  const avg = (
                    (r.taste +
                      r.availability +
                      r.convenience +
                      r.portion_size) /
                    4
                  ).toFixed(1);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onSelectProduct(r.product_id)}
                      className="w-full flex items-center justify-between gap-4 py-3.5 hover:bg-[#f6efe4]/60 px-2 -mx-2 rounded-xl text-left transition"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#2b211b] truncate">
                          {r.product_name}
                        </div>
                        <div className="text-xs text-[#7a685b] mt-0.5">
                          {r.product_category} · Taste {r.taste}/5 ·
                          Availability {r.availability}/5 · Portion{" "}
                          {r.portion_size}/5
                        </div>
                      </div>
                      <span className="text-sm font-extrabold text-[#e85d35] shrink-0">
                        {avg} / 5
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : activity.votes.length === 0 ? (
            <p className="text-sm text-[#7a685b] py-8">
              You haven&apos;t voted on any products yet.
            </p>
          ) : (
            <div className="divide-y divide-[#efe5d8]">
              {activity.votes.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectProduct(v.id)}
                  className="w-full flex items-center justify-between gap-3 py-3.5 hover:bg-[#f6efe4]/60 px-2 -mx-2 rounded-xl text-left transition"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#2b211b] truncate">
                      {v.name}
                    </div>
                    <div className="text-xs text-[#7a685b] truncate">
                      {v.category} · MRP ₹{v.price}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-extrabold shrink-0 ${
                      v.vote === 1 ? "text-[#e85d35]" : "text-[#4f78a8]"
                    }`}
                  >
                    {v.vote === 1 ? "▲ Upvoted" : "▼ Downvoted"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: EDIT PROFILE */}
      {subTab === "profile" && (
        <form onSubmit={handleSaveProfile} className="pt-6 space-y-5 max-w-xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
                Display Name
              </label>
              <input
                required
                value={profileForm.display_name}
                onChange={(e) =>
                  setProfileForm({
                    ...profileForm,
                    display_name: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
                Username
              </label>
              <input
                required
                value={profileForm.username}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, username: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={profileForm.email}
              onChange={(e) =>
                setProfileForm({ ...profileForm, email: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5e4f44] mb-1.5">
              Bio
            </label>
            <textarea
              rows="3"
              maxLength={200}
              placeholder="Tell the FoodScore community what snacks you love..."
              value={profileForm.bio}
              onChange={(e) =>
                setProfileForm({ ...profileForm, bio: e.target.value })
              }
              className="w-full px-3.5 py-2.5 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] placeholder-[#a59688] focus:outline-none focus:border-[#e85d35]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5e4f44] mb-2">
              Avatar Color
            </label>
            <div className="flex items-center gap-3">
              {Object.entries(AVATAR_THEMES).map(([key, theme]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setProfileForm({ ...profileForm, avatar_color: key })
                  }
                  title={theme.label}
                  className={`w-8 h-8 rounded-full ${theme.classes} transition ${
                    profileForm.avatar_color === key
                      ? "ring-2 ring-[#2b211b] ring-offset-2 ring-offset-[#fcf8f2] scale-110"
                      : "opacity-70 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition disabled:opacity-50"
          >
            {savingProfile ? "Saving..." : "Save Changes"}
          </button>
        </form>
      )}

      {/* SUB-TAB 3: SECURITY & ACCOUNTS */}
      {subTab === "security" && (
        <div className="pt-6 space-y-10 max-w-2xl">
          <section>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-[#2b211b]">
                  Saved Accounts on This Browser
                </h3>
                <p className="text-xs text-[#7a685b] mt-0.5">
                  Switch between signed-in accounts or remove one from this device.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuthModal("login")}
                className="text-xs font-bold text-[#e85d35] hover:underline"
              >
                + Add Account
              </button>
            </div>

            <div className="divide-y divide-[#efe5d8]">
              {savedAccounts.map((acc) => {
                const isCurrent = acc.token === activeToken;
                return (
                  <div
                    key={acc.token}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge
                        name={acc.user?.display_name || acc.user?.username}
                        color={acc.user?.avatar_color}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#2b211b] truncate flex items-center gap-2">
                          {acc.user?.display_name}
                          {isCurrent && (
                            <span className="text-[11px] text-[#268755] font-bold">
                              · Active
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#7a685b] truncate">
                          @{acc.user?.username} · {acc.user?.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => onSwitchAccount(acc)}
                          className="text-xs font-bold text-[#2b211b] hover:text-[#e85d35] transition"
                        >
                          Switch
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveSavedAccount(acc)}
                        className="text-xs font-semibold text-[#7a685b] hover:text-[#c94037] transition"
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="pt-8 border-t border-[#e9ddd0]">
            <form onSubmit={handleChangePassword} className="space-y-3.5 max-w-md">
              <h3 className="text-base font-bold text-[#2b211b]">
                Change Password
              </h3>
              <div>
                <label className="block text-xs font-semibold text-[#5e4f44] mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={passwordForm.current_password}
                  onChange={(e) =>
                    setPasswordForm({
                      ...passwordForm,
                      current_password: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5e4f44] mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordForm.new_password}
                  onChange={(e) =>
                    setPasswordForm({
                      ...passwordForm,
                      new_password: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5e4f44] mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordForm.confirm_password}
                  onChange={(e) =>
                    setPasswordForm({
                      ...passwordForm,
                      confirm_password: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 bg-[#fffdf9] border border-[#e2d4c4] rounded-xl text-sm text-[#2b211b] focus:outline-none focus:border-[#e85d35]"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition disabled:opacity-50"
              >
                {savingPassword ? "Updating..." : "Update Password"}
              </button>
            </form>
          </section>

          <section className="pt-8 border-t border-[#e9ddd0]">
            <h3 className="text-base font-bold text-[#c94037]">
              Delete Account
            </h3>
            <p className="text-xs text-[#7a685b] mt-1 max-w-md">
              Permanently remove @{user.username} and revoke all active tokens.
              Products and community ratings remain anonymized.
            </p>

            {!confirmDeleteOpen ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="mt-3 text-xs font-bold text-[#c94037] hover:underline"
              >
                Delete my account →
              </button>
            ) : (
              <form
                onSubmit={handleDeleteAccount}
                className="mt-4 space-y-3 max-w-md"
              >
                <input
                  type="password"
                  required
                  placeholder="Enter password to confirm deletion"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#fffdf9] border border-[#c94037]/50 rounded-xl text-sm text-[#2b211b] focus:outline-none"
                />
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={deleting}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#c94037] hover:bg-[#ad3129] text-white transition disabled:opacity-50"
                  >
                    {deleting ? "Deleting..." : "Confirm Permanent Delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteOpen(false);
                      setDeletePassword("");
                    }}
                    className="px-3 py-2 text-xs font-semibold text-[#7a685b] hover:text-[#2b211b]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
