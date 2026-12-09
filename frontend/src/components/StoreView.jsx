import { useEffect, useState } from "react";
import { api } from "../api";

export function StoreView({
  session,
  onOpenAccount,
  onOpenAuthModal,
  onOrderCompleted,
  notify,
  MuffinIcon,
}) {
  const user = session?.user || null;
  const [items, setItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("All");
  const [redeemingId, setRedeemingId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const loads = [api.getStoreItems()];
    if (user) {
      loads.push(api.getStoreOrders());
    }
    Promise.all(loads)
      .then(([itemsRes, ordersRes]) => {
        if (!active) return;
        setItems(itemsRes?.items || []);
        setOrders(ordersRes?.orders || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.points]);

  const filteredItems = items.filter(
    (it) => filter === "All" || it.item_type === filter
  );

  const handleRedeem = async (item) => {
    if (!user) {
      onOpenAuthModal("login");
      return;
    }
    setRedeemingId(item.id);
    try {
      const res = await api.redeemStoreItem(item.id);
      setOrders((prev) => [res.order, ...prev]);
      notify(
        `Redeemed "${item.name}"! Code: ${res.order.voucher_code}`,
        false
      );
      await onOrderCompleted(res.user);
    } catch (err) {
      notify(err.message || "Could not redeem item.", true);
    } finally {
      setRedeemingId("");
    }
  };

  return (
    <div className="max-w-5xl mx-auto pt-2 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#e9ddd0]">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#d98218] uppercase tracking-wider mb-1">
            <span>Demo Rewards Pantry</span>
          </div>
          <h1 className="font-editorial text-3xl font-bold text-[#2b211b]">
            Spend Your Muffins
          </h1>
          <p className="text-sm text-[#7a685b] mt-1">
            Redeem muffins earned from adding snacks, rating, and reviewing for sample food boxes and demo gift cards.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#fffdf9] border border-[#e9ddd0] shadow-sm">
              <span className="text-xs font-semibold text-[#7a685b]">
                Balance:
              </span>
              <span className="text-lg font-extrabold text-[#d98218]">
                {user.points}
              </span>
              <MuffinIcon className="w-5 h-5" />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuthModal("login")}
              className="px-4 py-2 rounded-full text-xs font-bold text-white bg-[#e85d35] hover:bg-[#d44c26] transition shadow-sm"
            >
              Sign In to Spend Muffins
            </button>
          )}
        </div>
      </div>

      {/* Guest notice */}
      {!user && (
        <div className="mt-5 p-4 rounded-2xl bg-[#f6efe4] border border-[#e9ddd0] flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#2b211b]">
            You currently have{" "}
            <strong className="text-[#d98218]">{session.points}</strong> guest
            muffins. Sign in or create an account to save them and unlock rewards!
          </p>
          <button
            type="button"
            onClick={onOpenAccount}
            className="text-xs font-bold text-[#e85d35] hover:underline"
          >
            Go to Account →
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-6 border-b border-[#e9ddd0] mt-5">
        {[
          ["All", "All Rewards"],
          ["Food Product", "Food Products"],
          ["Gift Card", "Gift Cards"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`py-3 text-sm font-bold border-b-2 -mb-px transition ${
              filter === key
                ? "border-[#e85d35] text-[#2b211b]"
                : "border-transparent text-[#7a685b] hover:text-[#2b211b]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Store Items Grid */}
      {loading ? (
        <p className="text-sm text-[#7a685b] py-10">Loading rewards...</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          {filteredItems.map((item) => {
            const canAfford = user && (user.points || 0) >= item.muffins_cost;
            const isGiftCard = item.item_type === "Gift Card";
            return (
              <div
                key={item.id}
                className="bg-[#fffdf9] border border-[#e9ddd0] rounded-2xl p-4 flex flex-col justify-between shadow-sm hover:border-[#e85d35]/60 transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        isGiftCard
                          ? "bg-[#eef6f1] text-[#268755]"
                          : "bg-[#fef2ed] text-[#e85d35]"
                      }`}
                    >
                      {item.item_type}
                    </span>
                    <span className="text-[11px] font-bold text-[#7a685b]">
                      {item.badge}
                    </span>
                  </div>

                  <h3 className="font-editorial text-lg font-bold text-[#2b211b] leading-snug">
                    {item.name}
                  </h3>
                  <p className="text-xs text-[#7a685b] mt-1.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-[#efe5d8] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 font-extrabold text-[#d98218] text-sm">
                    <span>{item.muffins_cost}</span>
                    <MuffinIcon className="w-4 h-4" />
                  </div>

                  <button
                    type="button"
                    disabled={
                      redeemingId === item.id || (user && !canAfford)
                    }
                    onClick={() => handleRedeem(item)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                      !user
                        ? "bg-[#f6efe4] text-[#2b211b] hover:bg-[#e85d35] hover:text-white"
                        : canAfford
                        ? "bg-[#e85d35] hover:bg-[#d44c26] text-white"
                        : "bg-[#f3ece1] text-[#a59688] cursor-not-allowed"
                    }`}
                  >
                    {redeemingId === item.id
                      ? "Redeeming..."
                      : !user
                      ? "Sign In"
                      : canAfford
                      ? "Redeem"
                      : `Need ${item.muffins_cost - (user?.points || 0)} more`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Redemption History */}
      {user && (
        <div className="mt-10 pt-6 border-t border-[#e9ddd0]">
          <h2 className="font-editorial text-xl font-bold text-[#2b211b] mb-3">
            My Redeemed Vouchers &amp; Orders
          </h2>
          {orders.length === 0 ? (
            <p className="text-sm text-[#7a685b]">
              No redemptions yet. Rate snacks on the Home reel (+50 muffins) to unlock your first treat!
            </p>
          ) : (
            <div className="divide-y divide-[#efe5d8]">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-[#2b211b]">
                      {ord.item_name}
                    </div>
                    <div className="text-xs text-[#7a685b]">
                      {ord.item_type} · Spent {ord.muffins_spent} muffins
                    </div>
                  </div>
                  <div className="px-3 py-1 rounded-lg bg-[#f6efe4] border border-[#e9ddd0] font-mono text-xs font-bold text-[#2b211b]">
                    {ord.voucher_code}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
