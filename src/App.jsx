import { useMemo, useState } from "react";
import { useClerk, useUser } from "@clerk/react";
import "./App.css";
import OwnerDashboard from "./components/OwnerDashboard";

const roles = [
  { id: "driver", title: "Driver", desc: "Find parking" },
  { id: "owner", title: "Space owner", desc: "Share parking" },
  { id: "admin", title: "Admin", desc: "Restricted access" },
];

const initialSpaces = [
  {
    id: 1,
    name: "Baner Plaza Parking",
    area: "Baner",
    price: 40,
    slots: 18,
    distance: "0.8 km",
    address: "Baner Road, Pune",
    lat: 18.559,
    lng: 73.786,
    rating: 4.5,
    amenities: ["CCTV", "Covered Parking", "Security Guard"],
    vehicleTypes: ["Car", "Bike", "SUV"],
  },
  {
    id: 2,
    name: "High Street Parking",
    area: "Balewadi",
    price: 30,
    slots: 12,
    distance: "1.2 km",
    address: "Balewadi High Street, Pune",
    lat: 18.567,
    lng: 73.779,
    rating: 4.3,
    amenities: ["CCTV", "Security Guard"],
    vehicleTypes: ["Car", "Bike"],
  },
  {
    id: 3,
    name: "Phoenix Mall Parking",
    area: "Viman Nagar",
    price: 60,
    slots: 35,
    distance: "1.5 km",
    address: "Phoenix Marketcity, Viman Nagar, Pune",
    lat: 18.567,
    lng: 73.914,
    rating: 4.6,
    amenities: ["CCTV", "Covered Parking", "Security Guard"],
    vehicleTypes: ["Car", "Bike", "SUV"],
  },
  {
    id: 4,
    name: "FC Road Parking",
    area: "Shivajinagar",
    price: 30,
    slots: 12,
    distance: "2.0 km",
    address: "Fergusson College Road, Pune",
    lat: 18.52,
    lng: 73.84,
    rating: 4.2,
    amenities: ["CCTV", "Security Guard"],
    vehicleTypes: ["Car", "Bike"],
  },
  {
    id: 5,
    name: "Blue Ridge Tower",
    area: "Hinjawadi",
    price: 55,
    slots: 18,
    distance: "0.8 km",
    address: "Blue Ridge Township, Hinjawadi, Pune",
    lat: 18.591,
    lng: 73.738,
    rating: 4.4,
    amenities: ["CCTV", "Covered Parking"],
    vehicleTypes: ["Car", "Bike", "SUV"],
  },
  {
    id: 6,
    name: "Wakad Parking",
    area: "Wakad",
    price: 40,
    slots: 12,
    distance: "1.5 km",
    address: "Wakad Main Road, Pune",
    lat: 18.597,
    lng: 73.762,
    rating: 4.1,
    amenities: ["CCTV", "Security Guard"],
    vehicleTypes: ["Car", "Bike", "SUV"],
  },
  {
    id: 7,
    name: "PCMC Parking",
    area: "Pimpri",
    price: 35,
    slots: 25,
    distance: "2.2 km",
    address: "Pimpri Chowk, Pimpri-Chinchwad",
    lat: 18.629,
    lng: 73.799,
    rating: 4.0,
    amenities: ["CCTV", "Covered Parking"],
    vehicleTypes: ["Car", "Bike"],
  },
];

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

// Local date as YYYY-MM-DD (toISOString gives the UTC date)
function localDate(date = new Date()) {
  return date.toLocaleDateString("en-CA");
}

// An Active booking becomes Completed once its end time has passed
function getStatus(booking) {
  if (booking.status !== "Active") return booking.status || "Confirmed";
  const end = new Date(`${booking.date}T${booking.time}`);
  end.setHours(end.getHours() + Number(booking.duration || 1));
  return end < new Date() ? "Completed" : "Active";
}

function isValidVehicleNumber(value) {
  const plate = value.replace(/[\s-]/g, "").toUpperCase();
  return /^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(plate);
}

function makeBookingId() {
  return `PSA${Date.now().toString().slice(-7)}`;
}

function makeQrPattern(seed) {
  // A visual demo pattern only; it is not a standards-compliant/scannable QR code.
  let value = 0;
  for (const char of seed) value = (value * 31 + char.charCodeAt(0)) >>> 0;

  return Array.from({ length: 81 }, (_, index) => {
    const row = Math.floor(index / 9);
    const col = index % 9;
    const inFinder =
      (row < 3 && col < 3) ||
      (row < 3 && col > 5) ||
      (row > 5 && col < 3);

    if (inFinder) {
      const r = row < 3 ? row : row - 6;
      const c = col < 3 ? col : col - 6;
      return r === 0 || r === 2 || c === 0 || c === 2 || (r === 1 && c === 1);
    }

    value = (value * 1664525 + 1013904223) >>> 0;
    return (value & 3) !== 0;
  });
}

function formatDate(dateString) {
  if (!dateString) return "Not selected";
  return new Date(`${dateString}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function openMap(space) {
  if (!space?.lat || !space?.lng) {
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${space?.name || ""} ${space?.address || space?.area || ""} Pune`
      )}`,
      "_blank",
      "noopener,noreferrer"
    );
    return;
  }

  window.open(
    `https://www.google.com/maps/search/?api=1&query=${space.lat},${space.lng}`,
    "_blank",
    "noopener,noreferrer"
  );
}

export default function App() {
  const { isLoaded, isSignedIn, user } = useUser();
  const { openSignIn, openSignUp, signOut } = useClerk();

  const today = localDate();

  const [loginOpen, setLoginOpen] = useState(false);
  const [role, setRole] = useState("driver");
  const [activePage, setActivePage] = useState("home");

  const [search, setSearch] = useState("");
  const [locationLabel, setLocationLabel] = useState("Kothrud, Pune");
  const [locationCoords, setLocationCoords] = useState(null);
  const [locationMessage, setLocationMessage] = useState("");

  const [selectedSpace, setSelectedSpace] = useState(null);
  const [bookingSpace, setBookingSpace] = useState(null);
  const [passData, setPassData] = useState(null);

  const [bookingDate, setBookingDate] = useState(today);
  const [bookingTime, setBookingTime] = useState("09:00");
  const [duration, setDuration] = useState(2);
  const [vehicleType, setVehicleType] = useState("Car");
  const [vehicleNumber, setVehicleNumber] = useState("");

  const [spaces, setSpaces] = useState(() =>
    readStorage("parkshare_spaces", initialSpaces)
  );
  const [bookings, setBookings] = useState(() =>
    readStorage("parkshare_bookings", [])
  );

  function saveSpaces(next) {
    setSpaces(next);
    localStorage.setItem("parkshare_spaces", JSON.stringify(next));
  }

  function saveBookings(next) {
    setBookings(next);
    localStorage.setItem("parkshare_bookings", JSON.stringify(next));
  }

  function openAuth(mode) {
    if (role === "admin") return;
    setLoginOpen(false);

    if (mode === "signup") {
      openSignUp({ afterSignUpUrl: window.location.origin });
    } else {
      openSignIn({ afterSignInUrl: window.location.origin });
    }
  }

  async function logout() {
    await signOut();
    setRole("driver");
    setActivePage("home");
    setSelectedSpace(null);
    setBookingSpace(null);
    setPassData(null);
    setSearch("");
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocationMessage("Geolocation is not supported by this browser.");
      return;
    }

    setLocationMessage("Getting your location...");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setLocationCoords(coords);
        setLocationLabel("Your current location");
        setLocationMessage("Location detected successfully.");
      },
      () => {
        setLocationMessage(
          "Location access was not available. You can search an area manually."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const filteredSpaces = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return spaces;

    return spaces.filter((space) =>
      [space.name, space.area, space.address]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [spaces, search]);

  const myBookings = bookings.filter(
    (booking) => booking.userId === user?.id
  );

  function addOwnerSpace(spaceData) {
    const nextSpace = {
      id: Date.now(),
      ...spaceData,
      ownerId: user.id,
      distance: "Distance unavailable",
      rating: null,
    };

    saveSpaces([...spaces, nextSpace]);
  }

  function updateOwnerSpace(id, updates) {
    saveSpaces(
      spaces.map((space) =>
        space.id === id ? { ...space, ...updates } : space
      )
    );
  }

  function deleteOwnerSpace(id) {
    saveSpaces(spaces.filter((space) => space.id !== id));
  }

  function startBooking(space) {
    if (!isSignedIn) {
      setLoginOpen(true);
      return;
    }

    // Default to a full hour that is at least one hour from now
    const next = new Date();
    next.setHours(next.getHours() + 2, 0, 0, 0);

    setBookingSpace(space);
    setBookingDate(localDate(next));
    setBookingTime(`${String(next.getHours()).padStart(2, "0")}:00`);
    setDuration(2);
    setVehicleType(space.vehicleTypes?.[0] || "Car");
    setVehicleNumber("");
  }

  function completeDemoPayment() {
    if (!bookingSpace || !user) return;

    if (!bookingDate || !bookingTime || !vehicleNumber.trim()) {
      alert("Please enter the booking date, time and vehicle number.");
      return;
    }

    if (new Date(`${bookingDate}T${bookingTime}`) < new Date()) {
      alert("Please select a future date and time.");
      return;
    }

    if (!isValidVehicleNumber(vehicleNumber)) {
      alert("Please enter a valid vehicle number, e.g. MH12AB1234.");
      return;
    }

    const bookingId = makeBookingId();
    const booking = {
      id: Date.now(),
      bookingId,
      spaceId: bookingSpace.id,
      name: bookingSpace.name,
      area: bookingSpace.area,
      address: bookingSpace.address,
      price: bookingSpace.price,
      totalAmount: bookingSpace.price * Number(duration),
      date: bookingDate,
      time: bookingTime,
      duration: Number(duration),
      vehicleType,
      vehicleNumber: vehicleNumber.trim().toUpperCase(),
      status: "Active",
      lat: bookingSpace.lat,
      lng: bookingSpace.lng,
      userId: user.id,
      ownerId: bookingSpace.ownerId || null,
      createdAt: new Date().toISOString(),
    };

    saveBookings([...bookings, booking]);
    setPassData(booking);
    setBookingSpace(null);
    setSelectedSpace(null);
    setActivePage("pass");
    alert("Demo Payment Successful ✅");
  }

  function viewPass(booking) {
    setPassData(booking);
    setActivePage("pass");
  }

  if (!isLoaded) {
    return <p className="app-loading">Loading ParkShare AI...</p>;
  }

  return (
    <>
      <header className="navbar">
        <button
          className="brand brand-button"
          onClick={() => {
            setActivePage("home");
            setSelectedSpace(null);
          }}
        >
          <span className="logo">P</span>
          <span>ParkShare <b>AI</b></span>
        </button>

        <nav className="main-nav">
          {isSignedIn ? (
            <>
              {role === "driver" && (
                <>
                  <button
                    className={activePage === "home" ? "nav-link active" : "nav-link"}
                    onClick={() => {
                      setActivePage("home");
                      setSelectedSpace(null);
                    }}
                  >
                    Home
                  </button>
                  <button
                    className={activePage === "find" ? "nav-link active" : "nav-link"}
                    onClick={() => {
                      setActivePage("find");
                      setSelectedSpace(null);
                    }}
                  >
                    Find Parking
                  </button>
                  <button
                    className={activePage === "bookings" ? "nav-link active" : "nav-link"}
                    onClick={() => setActivePage("bookings")}
                  >
                    My Bookings
                  </button>
                  <button
                    className={activePage === "profile" ? "nav-link active" : "nav-link"}
                    onClick={() => setActivePage("profile")}
                  >
                    Profile
                  </button>
                </>
              )}
              {role !== "admin" && (
                <button
                  className="secondary-button"
                  onClick={() => {
                    setRole(role === "driver" ? "owner" : "driver");
                    setActivePage("home");
                    setSelectedSpace(null);
                    setBookingSpace(null);
                  }}
                >
                  Switch to {role === "driver" ? "Space owner" : "Driver"}
                </button>
              )}
              <span className="nav-user">
                {user?.firstName || user?.primaryEmailAddress?.emailAddress}
              </span>
              <button className="nav-cta" onClick={logout}>Logout</button>
            </>
          ) : (
            <button className="nav-cta" onClick={() => setLoginOpen(true)}>
              Log in
            </button>
          )}
        </nav>
      </header>

      {!isSignedIn && (
        <main className="hero">
          <section>
            <span className="eyebrow">PUNE & PCMC • SMART PARKING</span>
            <h1>
              Find parking.<br />
              Share space.<br />
              <em>Earn money.</em>
            </h1>
            <p>
              Discover parking spaces across Pune and PCMC or list your unused
              parking space.
            </p>
            <button className="primary" onClick={() => setLoginOpen(true)}>
              Get started →
            </button>
          </section>
          <aside className="hero-card">
            <div className="parking-icon">P</div>
            <h2>Your spot, secured.</h2>
            <p>Find parking or share your space with ParkShare AI.</p>
            <button className="primary" onClick={() => setLoginOpen(true)}>
              Log in to continue
            </button>
          </aside>
        </main>
      )}

      {loginOpen && !isSignedIn && (
        <div className="modal-backdrop" onClick={() => setLoginOpen(false)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Choose role"
            className="card role-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="back" onClick={() => setLoginOpen(false)}>
              ← Back
            </button>
            <h2>Welcome to ParkShare AI</h2>
            <p>Choose how you want to continue.</p>
            <div className="role-grid">
              {roles.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.id === "admin"}
                  className={`role-card ${role === item.id ? "active" : ""}`}
                  onClick={() => setRole(item.id)}
                >
                  <strong>{item.title}</strong>
                  <small>{item.desc}</small>
                </button>
              ))}
            </div>
            <button
              className="primary login-submit"
              onClick={() => openAuth("signin")}
              disabled={role === "admin"}
            >
              Log in as {role === "driver" ? "Driver" : "Space owner"}
            </button>
            <button
              className="nav-cta signup-button"
              onClick={() => openAuth("signup")}
              disabled={role === "admin"}
            >
              Create new account
            </button>
            <p className="login-demo-note">
              Secure authentication powered by Clerk.
            </p>
          </section>
        </div>
      )}

      {isSignedIn && role === "driver" && (
        <main className="content driver-content">
          {activePage === "home" || activePage === "find" ? (
            <>
              <div className="driver-heading">
                <span className="tag">Driver dashboard</span>
                <h1>{activePage === "home" ? "Find your parking spot" : "Find Parking"}</h1>
                <p>Search available parking spaces across Pune and PCMC.</p>
              </div>

              <section className="search-panel card">
                <div className="location-line">
                  <div>
                    <span className="muted-label">CURRENT LOCATION</span>
                    <h3>📍 {locationLabel}</h3>
                    {locationMessage && <small className="helper-text">{locationMessage}</small>}
                  </div>
                  <button className="secondary-button" onClick={useMyLocation}>
                    Use My Location
                  </button>
                </div>

                <label htmlFor="parking-search">Search area or destination</label>
                <div className="search-row">
                  <input
                    id="parking-search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") setActivePage("find");
                    }}
                    placeholder="Try Baner, Wakad, Kothrud..."
                  />
                  <button className="primary" onClick={() => setActivePage("find")}>
                    Search
                  </button>
                  {search && (
                    <button className="secondary-button" onClick={() => setSearch("")}>
                      Clear
                    </button>
                  )}
                </div>
                {locationCoords && (
                  <small className="helper-text">
                    GPS: {locationCoords.lat.toFixed(5)}, {locationCoords.lng.toFixed(5)}
                  </small>
                )}
              </section>

              <div className="section-heading">
                <div>
                  <h2>{search ? `Parking near "${search}"` : "Nearby Parking"}</h2>
                  <p>{filteredSpaces.length} parking location(s) found</p>
                </div>
              </div>

              <div className="parking-grid">
                {filteredSpaces.map((space) => (
                  <article className="card parking-card" key={space.id}>
                    <div className="parking-card-top">
                      <span className="parking-symbol">P</span>
                      <span className="availability-pill">
                        {space.slots ?? "—"} slots available
                      </span>
                    </div>
                    <h2>{space.name}</h2>
                    <p className="parking-address">📍 {space.address || space.area}</p>
                    <div className="parking-meta">
                      <span>🚗 {space.slots ?? "—"} Slots</span>
                      <strong>₹{space.price} / hour</strong>
                      <span>📏 {space.distance || "—"}</span>
                      <span>⭐ {space.rating ?? "New"}</span>
                    </div>
                    <div className="card-actions">
                      <button className="primary" onClick={() => setSelectedSpace(space)}>
                        View Details
                      </button>
                      <button className="secondary-button" onClick={() => openMap(space)}>
                        Navigate
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {filteredSpaces.length === 0 && (
                <div className="card empty-state">
                  <h3>No parking found</h3>
                  <p>Try another area such as Baner, Wakad, Hinjawadi or Pimpri.</p>
                </div>
              )}
            </>
          ) : null}

          {activePage === "bookings" && (
            <section>
              <span className="tag">Driver dashboard</span>
              <h1>My Bookings</h1>
              {myBookings.length === 0 ? (
                <div className="card empty-state">
                  <h3>No bookings yet</h3>
                  <p>Your confirmed parking bookings will appear here.</p>
                  <button className="primary" onClick={() => setActivePage("find")}>
                    Find Parking
                  </button>
                </div>
              ) : (
                <div className="booking-list">
                  {[...myBookings].reverse().map((booking) => (
                    <article className="card booking-card" key={booking.id}>
                      <div>
                        <span className="status-pill">{getStatus(booking)}</span>
                        <h2>{booking.name}</h2>
                        <p>Booking ID: <b>{booking.bookingId}</b></p>
                        <p>📅 {formatDate(booking.date)} · {booking.time}</p>
                        <p>💰 ₹{booking.totalAmount ?? booking.price}</p>
                        <p>📍 {booking.address || booking.area}</p>
                      </div>
                      <div className="card-actions vertical-actions">
                        <button className="primary" onClick={() => viewPass(booking)}>
                          View Pass
                        </button>
                        <button className="secondary-button" onClick={() => openMap(booking)}>
                          Open Maps
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {activePage === "pass" && passData && (
            <section className="pass-page">
              <button className="back" onClick={() => setActivePage("bookings")}>
                ← Back to My Bookings
              </button>
              <div className="card pass-card">
                <div className="pass-header">
                  <span className="pass-check">✓</span>
                  <span className="tag">BOOKING CONFIRMED</span>
                  <h1>Parking Pass</h1>
                  <p>Your demo booking has been confirmed.</p>
                </div>
                <div className="pass-content">
                  <div className="pass-details">
                    <p><span>Pass ID</span><b>{passData.bookingId}</b></p>
                    <p><span>Parking</span><b>{passData.name}</b></p>
                    <p><span>Address</span><b>{passData.address || passData.area}</b></p>
                    <p><span>Date</span><b>{formatDate(passData.date)}</b></p>
                    <p><span>Time</span><b>{passData.time} · {passData.duration || 1} hour(s)</b></p>
                    <p><span>Vehicle</span><b>{passData.vehicleType || "Vehicle"} · {passData.vehicleNumber || "Not provided"}</b></p>
                    <p><span>Amount</span><b>₹{passData.totalAmount ?? passData.price}</b></p>
                    <p><span>Status</span><b className="active-status">{getStatus(passData)}</b></p>
                  </div>
                  <div className="qr-demo">
                    <div className="qr-grid" aria-label="Decorative demo QR pattern">
                      {makeQrPattern(passData.bookingId).map((dark, index) => (
                        <span key={index} className={dark ? "qr-dark" : "qr-light"} />
                      ))}
                    </div>
                    <small>Demo QR pattern · Not scannable</small>
                  </div>
                </div>
                <button className="primary pass-map-button" onClick={() => openMap(passData)}>
                  Open in Google Maps
                </button>
              </div>
            </section>
          )}

          {activePage === "profile" && (
            <section>
              <span className="tag">Driver dashboard</span>
              <h1>My Profile</h1>
              <div className="card profile-card">
                <p><span>Name</span><b>{user?.fullName || user?.firstName || "Driver"}</b></p>
                <p><span>Email</span><b>{user?.primaryEmailAddress?.emailAddress || "—"}</b></p>
                <p><span>Account</span><b>Driver</b></p>
                <p><span>Total bookings</span><b>{myBookings.length}</b></p>
              </div>
            </section>
          )}
        </main>
      )}

      {isSignedIn && role === "owner" && (
        <OwnerDashboard
          user={user}
          spaces={spaces}
          bookings={bookings.map((b) => ({ ...b, status: getStatus(b) }))}
          onAddSpace={addOwnerSpace}
          onUpdateSpace={updateOwnerSpace}
          onDeleteSpace={deleteOwnerSpace}
        />
      )}

      {isSignedIn && role === "admin" && (
        <main className="content">
          <span className="tag">Admin</span>
          <h1>Restricted access</h1>
          <p>Admin dashboard is not enabled in this demo.</p>
        </main>
      )}

      {selectedSpace && (
        <div className="modal-backdrop" onClick={() => setSelectedSpace(null)}>
          <section
            className="card detail-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedSpace.name} details`}
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" onClick={() => setSelectedSpace(null)}>×</button>
            <span className="tag">Parking details</span>
            <h1>{selectedSpace.name}</h1>
            <p>📍 {selectedSpace.address || selectedSpace.area}</p>
            <div className="detail-summary">
              <div><span>Price</span><b>₹{selectedSpace.price}/hr</b></div>
              <div><span>Available</span><b>{selectedSpace.slots ?? "—"} slots</b></div>
              <div><span>Rating</span><b>⭐ {selectedSpace.rating ?? "New"}</b></div>
            </div>
            <h3>Facilities</h3>
            <div className="amenity-list">
              {(selectedSpace.amenities || ["Facilities not specified"]).map((amenity) => (
                <span key={amenity}>✓ {amenity}</span>
              ))}
            </div>
            <h3>Location</h3>
            <p className="map-placeholder">🗺️ Map location: {selectedSpace.area}, Pune</p>
            <div className="card-actions">
              <button className="primary" onClick={() => startBooking(selectedSpace)}>
                Book Now
              </button>
              <button className="secondary-button" onClick={() => openMap(selectedSpace)}>
                Open in Google Maps
              </button>
            </div>
          </section>
        </div>
      )}

      {bookingSpace && (
        <div className="modal-backdrop" onClick={() => setBookingSpace(null)}>
          <section
            className="card booking-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Demo payment"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" onClick={() => setBookingSpace(null)}>×</button>
            <span className="tag">Demo booking</span>
            <h2>Confirm Your Parking</h2>
            <p>{bookingSpace.name} · ₹{bookingSpace.price}/hour</p>

            <label htmlFor="booking-date">Date</label>
            <input
              id="booking-date"
              type="date"
              min={today}
              value={bookingDate}
              onChange={(event) => setBookingDate(event.target.value)}
              required
            />
            <label htmlFor="booking-time">Start time</label>
            <input
              id="booking-time"
              type="time"
              value={bookingTime}
              onChange={(event) => setBookingTime(event.target.value)}
              required
            />
            <label htmlFor="booking-duration">Duration (hours)</label>
            <input
              id="booking-duration"
              type="number"
              min="1"
              max="24"
              value={duration}
              onChange={(event) => setDuration(Math.max(1, Math.min(24, Number(event.target.value) || 1)))}
            />
            <label htmlFor="vehicle-type">Vehicle type</label>
            <select
              id="vehicle-type"
              value={vehicleType}
              onChange={(event) => setVehicleType(event.target.value)}
            >
              {(bookingSpace.vehicleTypes || ["Car", "Bike"]).map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
            <label htmlFor="vehicle-number">Vehicle number</label>
            <input
              id="vehicle-number"
              value={vehicleNumber}
              onChange={(event) => setVehicleNumber(event.target.value.toUpperCase())}
              placeholder="e.g. MH12AB1234"
              required
            />

            <div className="payment-summary">
              <p><span>Booking amount</span><b>₹{bookingSpace.price} × {duration} hour(s)</b></p>
              <h3><span>Total</span><strong>₹{bookingSpace.price * Number(duration || 1)}</strong></h3>
              <small>This is a demo payment. No real money will be charged.</small>
            </div>
            <button className="primary full-width" onClick={completeDemoPayment}>
              Demo Pay · ₹{bookingSpace.price * Number(duration || 1)}
            </button>
          </section>
        </div>
      )}
    </>
  );
}