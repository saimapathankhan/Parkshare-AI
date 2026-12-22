import { useMemo, useState } from "react";
import "../styles/OwnerDashboard.css";

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

export default function OwnerDashboard({
  user,
  spaces = [],
  bookings = [],
  onAddSpace,
  onUpdateSpace,
  onDeleteSpace,
}) {
  const [page, setPage] = useState("overview");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: "",
    area: "",
    address: "",
    price: "",
    slots: "1",
    vehicleTypes: ["Car", "Bike"],
    amenities: ["CCTV"],
  });
  const [search, setSearch] = useState("");

  // Only show listings created by this signed-in owner.
  const mySpaces = useMemo(
    () => spaces.filter((space) => space.ownerId === user?.id),
    [spaces, user?.id]
  );
  const mySpaceIds = new Set(mySpaces.map((space) => String(space.id)));
  const myBookings = useMemo(
    () =>
      bookings.filter(
        (booking) =>
          booking.ownerId === user?.id ||
          mySpaceIds.has(String(booking.spaceId))
      ),
    [bookings, user?.id, spaces]
  );

  const activeSpaces = mySpaces.filter((space) => space.isActive !== false);
  const totalSlots = mySpaces.reduce(
    (sum, space) => sum + Math.max(0, Number(space.slots) || 0),
    0
  );
  const occupiedSlots = myBookings
    .filter((booking) => !["Cancelled", "Completed"].includes(booking.status))
    .length;
  const earnings = myBookings
    .filter((booking) => !["Cancelled", "Pending"].includes(booking.status))
    .reduce(
      (sum, booking) =>
        sum + Number(booking.totalAmount ?? booking.price ?? 0),
      0
    );

  const visibleSpaces = mySpaces.filter((space) =>
    `${space.name} ${space.area} ${space.address || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function resetForm() {
    setForm({
      name: "",
      area: "",
      address: "",
      price: "",
      slots: "1",
      vehicleTypes: ["Car", "Bike"],
      amenities: ["CCTV"],
    });
    setEditingId(null);
  }

  function startEdit(space) {
    setForm({
      name: space.name || "",
      area: space.area || "",
      address: space.address || "",
      price: String(space.price ?? ""),
      slots: String(space.slots ?? 1),
      vehicleTypes: space.vehicleTypes || ["Car", "Bike"],
      amenities: space.amenities || [],
    });
    setEditingId(space.id);
    setPage("spaces");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function submitSpace(event) {
    event.preventDefault();
    if (!form.name.trim() || !form.area.trim() || Number(form.price) <= 0) {
      return;
    }

    const payload = {
      name: form.name.trim(),
      area: form.area.trim(),
      address: form.address.trim() || `${form.area.trim()}, Pune`,
      price: Number(form.price),
      slots: Math.max(1, Number(form.slots) || 1),
      vehicleTypes: form.vehicleTypes,
      amenities: form.amenities,
      isActive: true,
    };

    if (editingId !== null) {
      onUpdateSpace?.(editingId, payload);
    } else {
      onAddSpace?.(payload);
    }
    resetForm();
  }

  function toggleChoice(key, value) {
    setForm((current) => ({
      ...current,
      [key]: current[key].includes(value)
        ? current[key].filter((item) => item !== value)
        : [...current[key], value],
    }));
  }

  function toggleListing(space) {
    onUpdateSpace?.(space.id, { isActive: space.isActive === false });
  }

  const navItems = [
    ["overview", "Overview", "▦"],
    ["spaces", "My Parking Spaces", "▣"],
    ["bookings", "Bookings", "▤"],
    ["availability", "Availability", "◷"],
    ["earnings", "Earnings", "₹"],
    ["profile", "My Profile", "○"],
  ];

  return (
    <main className="owner-shell">
      <aside className="owner-sidebar">
        <div className="owner-brand">
          <span className="owner-brand-mark">P</span>
          <span>ParkShare <b>AI</b></span>
        </div>
        <div className="owner-sidebar-label">OWNER WORKSPACE</div>
        <nav className="owner-nav" aria-label="Owner navigation">
          {navItems.map(([id, label, icon]) => (
            <button
              key={id}
              className={page === id ? "owner-nav-link selected" : "owner-nav-link"}
              onClick={() => {
                setPage(id);
                if (id !== "spaces") resetForm();
              }}
            >
              <span className="owner-nav-icon">{icon}</span>
              {label}
              {id === "bookings" && myBookings.length > 0 && (
                <span className="owner-nav-count">{myBookings.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="owner-sidebar-foot">
          <span className="owner-avatar">
            {(user?.firstName || user?.fullName || "O").charAt(0).toUpperCase()}
          </span>
          <span>
            <b>{user?.firstName || user?.fullName || "Space Owner"}</b>
            <small>Space owner</small>
          </span>
        </div>
      </aside>

      <section className="owner-main">
        <header className="owner-topbar">
          <div>
            <span className="owner-breadcrumb">ParkShare AI / Owner</span>
            <h1>
              {navItems.find(([id]) => id === page)?.[1] || "Dashboard"}
            </h1>
          </div>
          <span className="owner-account-pill">● Owner account</span>
        </header>

        {page === "overview" && (
          <>
            <div className="owner-welcome">
              <div>
                <span className="owner-eyebrow">YOUR PARKING BUSINESS</span>
                <h2>Welcome back, {user?.firstName || "Owner"}!</h2>
                <p>Here’s what’s happening with your parking spaces.</p>
              </div>
              <button
                className="owner-primary"
                onClick={() => {
                  resetForm();
                  setPage("spaces");
                }}
              >
                + Add Parking Space
              </button>
            </div>

            <div className="owner-stats-grid">
              <article className="owner-stat-card">
                <span className="owner-stat-icon blue">▣</span>
                <small>Total listings</small>
                <strong>{mySpaces.length}</strong>
                <span className="owner-stat-note">{activeSpaces.length} active</span>
              </article>
              <article className="owner-stat-card">
                <span className="owner-stat-icon green">▤</span>
                <small>Total bookings</small>
                <strong>{myBookings.length}</strong>
                <span className="owner-stat-note">Across your listings</span>
              </article>
              <article className="owner-stat-card">
                <span className="owner-stat-icon amber">₹</span>
                <small>Demo earnings</small>
                <strong>{money(earnings)}</strong>
                <span className="owner-stat-note">Based on recorded bookings</span>
              </article>
              <article className="owner-stat-card">
                <span className="owner-stat-icon violet">◷</span>
                <small>Slots listed</small>
                <strong>{totalSlots}</strong>
                <span className="owner-stat-note">{occupiedSlots} booking(s) not cancelled/completed</span>
              </article>
            </div>

            <section className="owner-panel">
              <div className="owner-panel-heading">
                <div>
                  <h3>Recent bookings</h3>
                  <p>Latest reservations for your parking spaces</p>
                </div>
                <button className="owner-text-button" onClick={() => setPage("bookings")}>
                  View all →
                </button>
              </div>
              {myBookings.length === 0 ? (
                <div className="owner-empty">
                  <span>▤</span>
                  <b>No bookings yet</b>
                  <p>When a driver books one of your spaces, it will appear here.</p>
                </div>
              ) : (
                <div className="owner-table-wrap">
                  <table className="owner-table">
                    <thead>
                      <tr><th>Booking</th><th>Parking</th><th>Date & time</th><th>Amount</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {[...myBookings].reverse().slice(0, 5).map((booking) => (
                        <tr key={booking.id}>
                          <td><b>{booking.bookingId || `#${booking.id}`}</b></td>
                          <td>{booking.name}</td>
                          <td>{formatDate(booking.date)} · {booking.time || "—"}</td>
                          <td>{money(booking.totalAmount ?? booking.price)}</td>
                          <td><span className="owner-status">{booking.status || "Confirmed"}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {page === "spaces" && (
          <>
            <div className="owner-page-intro">
              <div>
                <h2>Manage your parking spaces</h2>
                <p>Add, update or temporarily pause your listings.</p>
              </div>
            </div>

            <form className="owner-panel owner-space-form" onSubmit={submitSpace}>
              <div className="owner-panel-heading">
                <div>
                  <h3>{editingId !== null ? "Edit parking space" : "Add a new parking space"}</h3>
                  <p>Provide accurate details so drivers can find your property.</p>
                </div>
                {editingId !== null && (
                  <button type="button" className="owner-text-button" onClick={resetForm}>Cancel edit</button>
                )}
              </div>
              <div className="owner-form-grid">
                <label>Parking name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Baner Plaza Parking" required /></label>
                <label>Area<input value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="e.g. Baner" required /></label>
                <label className="owner-span-2">Full address<input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Street, area, Pune" /></label>
                <label>Price per hour (₹)<input type="number" min="1" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required /></label>
                <label>Total parking slots<input type="number" min="1" value={form.slots} onChange={(e) => setForm({ ...form, slots: e.target.value })} required /></label>
              </div>
              <div className="owner-choice-group">
                <b>Vehicle types</b>
                <div>{["Car", "Bike", "SUV"].map((item) => <label key={item} className="owner-check"><input type="checkbox" checked={form.vehicleTypes.includes(item)} onChange={() => toggleChoice("vehicleTypes", item)} />{item}</label>)}</div>
              </div>
              <div className="owner-choice-group">
                <b>Facilities</b>
                <div>{["CCTV", "Covered Parking", "Security Guard", "Lighting"].map((item) => <label key={item} className="owner-check"><input type="checkbox" checked={form.amenities.includes(item)} onChange={() => toggleChoice("amenities", item)} />{item}</label>)}</div>
              </div>
              <button className="owner-primary" type="submit">
                {editingId !== null ? "Save changes" : "Add parking space"}
              </button>
            </form>

            <div className="owner-panel">
              <div className="owner-panel-heading owner-list-heading">
                <div><h3>Your listings ({mySpaces.length})</h3><p>Only spaces added from this owner account appear here.</p></div>
                <input className="owner-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your listings..." />
              </div>
              {visibleSpaces.length === 0 ? (
                <div className="owner-empty"><span>▣</span><b>No owner listings found</b><p>Add your first parking space using the form above.</p></div>
              ) : (
                <div className="owner-listings">
                  {visibleSpaces.map((space) => (
                    <article className="owner-listing-card" key={space.id}>
                      <div className="owner-listing-symbol">P</div>
                      <div className="owner-listing-info">
                        <div className="owner-listing-title">
                          <h4>{space.name}</h4>
                          <span className={space.isActive === false ? "owner-status paused" : "owner-status"}>{space.isActive === false ? "Paused" : "Active"}</span>
                        </div>
                        <p>📍 {space.address || space.area}</p>
                        <div className="owner-listing-meta"><span>{space.slots ?? 0} slots</span><b>{money(space.price)}/hour</b><span>{(space.vehicleTypes || []).join(", ")}</span></div>
                      </div>
                      <div className="owner-listing-actions">
                        <button onClick={() => startEdit(space)}>Edit</button>
                        <button onClick={() => toggleListing(space)}>{space.isActive === false ? "Activate" : "Pause"}</button>
                        <button className="danger" onClick={() => {
                          if (window.confirm(`Delete ${space.name}? Existing booking history will remain.`)) onDeleteSpace?.(space.id);
                        }}>Delete</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {page === "bookings" && (
          <section className="owner-panel">
            <div className="owner-panel-heading"><div><h3>Booking management</h3><p>Bookings linked to your parking listings.</p></div></div>
            {myBookings.length === 0 ? (
              <div className="owner-empty"><span>▤</span><b>No bookings received</b><p>Driver reservations for your spaces will show here.</p></div>
            ) : (
              <div className="owner-booking-grid">
                {[...myBookings].reverse().map((booking) => (
                  <article className="owner-booking-card" key={booking.id}>
                    <div className="owner-booking-top"><b>{booking.bookingId || `#${booking.id}`}</b><span className="owner-status">{booking.status || "Confirmed"}</span></div>
                    <h4>{booking.name}</h4>
                    <p>📍 {booking.address || booking.area}</p>
                    <div className="owner-booking-details">
                      <span>Booking date<strong>{formatDate(booking.date)}</strong></span>
                      <span>Start time<strong>{booking.time || "—"}</strong></span>
                      <span>Duration<strong>{booking.duration || 1} hour(s)</strong></span>
                      <span>Vehicle<strong>{booking.vehicleType || "—"} · {booking.vehicleNumber || "—"}</strong></span>
                    </div>
                    <div className="owner-booking-total"><span>Booking amount</span><b>{money(booking.totalAmount ?? booking.price)}</b></div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {page === "availability" && (
          <section className="owner-panel">
            <div className="owner-panel-heading"><div><h3>Parking availability</h3><p>Review and update the slot capacity of each listing.</p></div></div>
            {mySpaces.length === 0 ? <div className="owner-empty"><b>No parking spaces yet</b><p>Add a listing to manage its availability.</p></div> : (
              <div className="owner-availability-list">
                {mySpaces.map((space) => (
                  <article key={space.id} className="owner-availability-row">
                    <div><b>{space.name}</b><small>{space.area} · {space.isActive === false ? "Listing paused" : "Listing active"}</small></div>
                    <label>Available slots<input type="number" min="0" value={space.slots ?? 0} onChange={(e) => onUpdateSpace?.(space.id, { slots: Math.max(0, Number(e.target.value) || 0) })} /></label>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {page === "earnings" && (
          <>
            <div className="owner-stats-grid owner-earnings-grid">
              <article className="owner-stat-card"><span className="owner-stat-icon amber">₹</span><small>Total demo earnings</small><strong>{money(earnings)}</strong><span className="owner-stat-note">Calculated from your bookings</span></article>
              <article className="owner-stat-card"><span className="owner-stat-icon green">▤</span><small>Paid/demo bookings</small><strong>{myBookings.filter((b) => !["Cancelled", "Pending"].includes(b.status)).length}</strong><span className="owner-stat-note">Not a real payment settlement</span></article>
            </div>
            <section className="owner-panel">
              <div className="owner-panel-heading"><div><h3>Earnings history</h3><p>Booking-wise demo revenue.</p></div></div>
              {myBookings.length === 0 ? <div className="owner-empty"><b>No earnings to show</b><p>Your booking revenue will appear here.</p></div> : (
                <div className="owner-table-wrap"><table className="owner-table"><thead><tr><th>Booking ID</th><th>Parking</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{[...myBookings].reverse().map((b) => <tr key={b.id}><td><b>{b.bookingId || b.id}</b></td><td>{b.name}</td><td>{formatDate(b.date)}</td><td>{money(b.totalAmount ?? b.price)}</td><td>{b.status || "Confirmed"}</td></tr>)}</tbody></table></div>
              )}
            </section>
          </>
        )}

        {page === "profile" && (
          <section className="owner-panel owner-profile-panel">
            <div className="owner-profile-avatar">{(user?.firstName || user?.fullName || "O").charAt(0).toUpperCase()}</div>
            <h3>{user?.fullName || user?.firstName || "Space Owner"}</h3>
            <p>Space owner account</p>
            <div className="owner-profile-details">
              <div><span>Name</span><b>{user?.fullName || user?.firstName || "—"}</b></div>
              <div><span>Email</span><b>{user?.primaryEmailAddress?.emailAddress || "—"}</b></div>
              <div><span>Your parking listings</span><b>{mySpaces.length}</b></div>
              <div><span>Bookings received</span><b>{myBookings.length}</b></div>
              <div><span>Account provider</span><b>Clerk</b></div>
            </div>
          </section>
        )}
      </section>
    </main>
  );
}
