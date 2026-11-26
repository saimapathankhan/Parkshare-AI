import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth, useClerk, useUser } from "@clerk/react";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { QRCodeSVG } from "qrcode.react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";

const PUNE_CENTER = { lat: 18.5204, lng: 73.8567, label: "Pune, Maharashtra" };
const SERVICE_AREAS = ["Hinjawadi", "Wakad", "Baner", "Pimpri", "Chinchwad", "Akurdi", "Aundh", "Pune"];
const AMENITY_OPTIONS = ["CCTV", "Security", "Well lit", "24/7 access", "EV charging"];

function localDateValue(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function nextHourValue() {
  const date = new Date();
  date.setHours(date.getHours() + 1, 0, 0, 0);
  return { date: localDateValue(date), time: `${String(date.getHours()).padStart(2, "0")}:00` };
}

function toIso(date, time) {
  if (!date || !time) return "";
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const selected = new Date(year, month - 1, day, hour, minute);
  return Number.isNaN(selected.getTime()) ? "" : selected.toISOString();
}

function distanceBetween(pointA, pointB) {
  const radians = (value) => (value * Math.PI) / 180;
  const deltaLat = radians(pointB.lat - pointA.lat);
  const deltaLng = radians(pointB.lng - pointA.lng);
  const a = Math.sin(deltaLat / 2) ** 2 +
    Math.cos(radians(pointA.lat)) * Math.cos(radians(pointB.lat)) *
    Math.sin(deltaLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function geocodeLocation(query) {
  const params = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    countrycodes: "in",
    limit: "1",
    q: `${query}, Pune, Maharashtra, India`,
  });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
  if (!response.ok) throw new Error("Location search is temporarily unavailable.");
  const results = await response.json();
  if (!results.length) throw new Error("We couldn't find that place. Try a Pune or PCMC area name.");
  const place = results[0];
  const point = { lat: Number(place.lat), lng: Number(place.lon) };
  if (distanceBetween(PUNE_CENTER, point) > 40) {
    throw new Error("Please choose a location within Pune or PCMC.");
  }
  return { ...point, label: place.display_name.split(",").slice(0, 2).join(",") };
}

function MapRecenter({ center }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([center.lat, center.lng], 13, { duration: 0.6 });
  }, [center, map]);
  return null;
}

function markerIcon(active) {
  return L.divIcon({
    className: "price-marker-wrap",
    html: `<span class="price-marker${active ? " active" : ""}">P</span>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

function money(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

function formatDateTime(value, options = {}) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", options).format(new Date(value));
}

async function request(path, getToken, options = {}) {
  const token = getToken ? await getToken() : null;
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Something went wrong. Please try again.");
  return payload;
}

function EmptyState({ icon, title, description }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

function ParkingMap({ listings, center, selectedId, onSelect, userLocation }) {
  return (
    <div className="map-frame">
      <MapContainer center={[center.lat, center.lng]} zoom={12} scrollWheelZoom className="parking-map">
        <MapRecenter center={center} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {userLocation && (
          <CircleMarker center={[userLocation.lat, userLocation.lng]} radius={8} pathOptions={{ color: "#fff", fillColor: "#3478f6", fillOpacity: 1, weight: 4 }}>
            <Popup>Your location</Popup>
          </CircleMarker>
        )}
        {listings.map((space) => (
          <Marker
            key={space.id}
            position={[Number(space.latitude), Number(space.longitude)]}
            icon={markerIcon(space.id === selectedId)}
            eventHandlers={{ click: () => onSelect(space.id) }}
          >
            <Popup>
              <strong>{space.name}</strong><br />
              {money(space.price)}/hour · {space.availableSlots} slots
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="map-legend"><span /> Parking spaces · {listings.length}</div>
    </div>
  );
}

function BookingModal({ space, initialDate, initialTime, onClose, onConfirm, busy, error, confirmedBooking, onShowQr }) {
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  const [duration, setDuration] = useState(2);
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [vehicleType, setVehicleType] = useState("Car");
  const parkingFee = space.price * duration;
  const platformFee = Math.round(parkingFee * 0.05);

  if (confirmedBooking) {
    return (
      <div className="modal-backdrop" onMouseDown={onClose} role="presentation">
        <section className="modal booking-modal confirmation-modal" role="dialog" aria-modal="true" aria-labelledby="confirmed-title" onMouseDown={(event) => event.stopPropagation()}>
          <button className="icon-button modal-close" onClick={onClose} aria-label="Close">×</button>
          <span className="confirmation-check">✓</span>
          <p className="section-kicker">RESERVATION CONFIRMED</p>
          <h2 id="confirmed-title">You're all set!</h2>
          <p className="muted-copy">Your demo booking at <strong>{space.name}</strong> is confirmed.</p>
          <div className="confirmed-ticket">
            <QRCodeSVG value={JSON.stringify({ bookingId: confirmedBooking.booking_id, listingId: space.id })} size={148} level="M" />
            <div>
              <small>BOOKING ID</small>
              <strong>{confirmedBooking.booking_id}</strong>
              <span>{formatDateTime(confirmedBooking.start_at, { dateStyle: "medium", timeStyle: "short" })}</span>
            </div>
          </div>
          <button className="button button-primary full-button" onClick={() => onShowQr(confirmedBooking)}>View QR pass</button>
          <button className="button button-quiet full-button" onClick={onClose}>Back to parking</button>
        </section>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose} role="presentation">
      <section className="modal booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-title" onMouseDown={(event) => event.stopPropagation()}>
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close">×</button>
        <div className="modal-heading">
          <span className="modal-icon">P</span>
          <div><p className="section-kicker">RESERVE YOUR SPACE</p><h2 id="booking-title">Book parking</h2></div>
        </div>
        <div className="reservation-space">
          <div><strong>{space.name}</strong><span>{space.address}</span></div>
          <b>{money(space.price)}<small> / hour</small></b>
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          onConfirm({ date, time, duration: Number(duration), vehicleNumber, vehicleType });
        }}>
          <div className="form-grid">
            <label>Parking date<input type="date" min={localDateValue()} value={date} onChange={(event) => setDate(event.target.value)} required /></label>
            <label>Entry time<input type="time" value={time} onChange={(event) => setTime(event.target.value)} required /></label>
            <label>Duration<select value={duration} onChange={(event) => setDuration(event.target.value)}>{[1, 2, 3, 4, 6, 8, 12, 24].map((hours) => <option key={hours} value={hours}>{hours} {hours === 1 ? "hour" : "hours"}</option>)}</select></label>
            <label>Vehicle type<select value={vehicleType} onChange={(event) => setVehicleType(event.target.value)}><option>Car</option><option>SUV</option><option>Motorcycle</option><option>Scooter</option></select></label>
            <label className="form-span">Vehicle registration<input value={vehicleNumber} onChange={(event) => setVehicleNumber(event.target.value.toUpperCase())} placeholder="e.g. MH 12 AB 1234" maxLength={15} required /></label>
          </div>
          <div className="fee-summary">
            <div><span>Parking fee · {duration} hrs</span><strong>{money(parkingFee)}</strong></div>
            <div><span>Platform fee</span><strong>{money(platformFee)}</strong></div>
            <div className="fee-total"><span>Total payable</span><strong>{money(parkingFee + platformFee)}</strong></div>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <p className="demo-payment-note">Demo checkout only — no real payment will be taken.</p>
          <button className="button button-primary full-button" type="submit" disabled={busy || space.availableSlots < 1}>
            {busy ? "Confirming..." : `Demo Pay & Confirm · ${money(parkingFee + platformFee)}`}
          </button>
        </form>
      </section>
    </div>
  );
}

function QrModal({ booking, onClose }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose} role="presentation">
      <section className="modal qr-modal" role="dialog" aria-modal="true" aria-labelledby="qr-title" onMouseDown={(event) => event.stopPropagation()}>
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close">×</button>
        <p className="section-kicker">PARKSHARE AI · ENTRY PASS</p>
        <h2 id="qr-title">Your parking pass</h2>
        <p className="muted-copy">{booking.parking_name || booking.name} · {formatDateTime(booking.start_at, { dateStyle: "medium", timeStyle: "short" })}</p>
        <div className="qr-code"><QRCodeSVG value={JSON.stringify({ bookingId: booking.booking_id, listingId: booking.listing_id || booking.spaceId })} size={210} level="M" /></div>
        <strong className="qr-id">{booking.booking_id}</strong>
        <p className="muted-copy">Show this QR pass at the parking entrance.</p>
        <button className="button button-quiet full-button" onClick={onClose}>Done</button>
      </section>
    </div>
  );
}

export default function App() {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const { openSignIn, openSignUp, signOut } = useClerk();
  const [loginOpen, setLoginOpen] = useState(false);
  const [role, setRole] = useState("driver");
  const [page, setPage] = useState("discover");
  const [listings, setListings] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [locationQuery, setLocationQuery] = useState("");
  const [center, setCenter] = useState(PUNE_CENTER);
  const [userLocation, setUserLocation] = useState(null);
  const [date, setDate] = useState(() => nextHourValue().date);
  const [time, setTime] = useState(() => nextHourValue().time);
  const [duration, setDuration] = useState("2");
  const [maxPrice, setMaxPrice] = useState("150");
  const [coveredOnly, setCoveredOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [maxDistance, setMaxDistance] = useState("25");
  const [sortBy, setSortBy] = useState("nearest");
  const [selectedId, setSelectedId] = useState(null);
  const [historyTab, setHistoryTab] = useState("upcoming");
  const [listingLoading, setListingLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [bookingSpace, setBookingSpace] = useState(null);
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [qrBooking, setQrBooking] = useState(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [ownerForm, setOwnerForm] = useState({ name: "", address: "", area: "", price: "", slots: "1", covered: false, amenities: [] });
  const [listingBusy, setListingBusy] = useState(false);

  const selectedStartAt = toIso(date, time);

  const loadListings = useCallback(async () => {
    try {
      const params = new URLSearchParams({ startAt: selectedStartAt, duration: String(Number(duration) * 60) });
      const payload = await request(`/api/listings?${params}`);
      setListings(payload.listings || []);
      setSelectedId((current) => current && payload.listings.some((item) => item.id === current) ? current : null);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setListingLoading(false);
    }
  }, [selectedStartAt, duration]);

  const loadBookings = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      const payload = await request("/api/bookings", getToken);
      setBookings(payload.bookings || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setHistoryLoading(false);
    }
  }, [isSignedIn, getToken]);

  useEffect(() => { Promise.resolve().then(loadListings); }, [loadListings]);
  useEffect(() => {
    if (isLoaded && isSignedIn) Promise.resolve().then(loadBookings);
  }, [isLoaded, isSignedIn, loadBookings]);

  const visibleListings = useMemo(() => {
    const filtered = listings
      .map((space) => ({ ...space, distance: distanceBetween(center, { lat: Number(space.latitude), lng: Number(space.longitude) }) }))
      .filter((space) =>
        space.distance <= Number(maxDistance) &&
        Number(space.price) <= Number(maxPrice) &&
        (!coveredOnly || space.covered) &&
        (!availableOnly || space.availableSlots > 0),
      );
    filtered.sort((a, b) => sortBy === "price" ? a.price - b.price : a.distance - b.distance);
    return filtered;
  }, [listings, center, maxDistance, maxPrice, coveredOnly, availableOnly, sortBy]);

  function setCurrentPage(nextPage) {
    setPage(nextPage);
    setError("");
    setNotice("");
  }

  async function searchLocation(event, queryOverride) {
    event?.preventDefault();
    setSearching(true);
    setError("");
    try {
      const query = queryOverride ?? locationQuery;
      if (!query.trim()) {
        setCenter(PUNE_CENTER);
        setNotice("Showing demo parking spaces across Pune and PCMC.");
        return;
      }
      const found = await geocodeLocation(query.trim());
      setCenter(found);
      setNotice(`Parking near ${found.label}`);
    } catch (searchError) {
      setError(searchError.message);
    } finally {
      setSearching(false);
    }
  }

  function useMyLocation() {
    setError("");
    setNotice("");
    if (!navigator.geolocation) {
      setError("Location access is not available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { lat: coords.latitude, lng: coords.longitude };
        if (distanceBetween(PUNE_CENTER, point) > 40) {
          setError("Your location is outside our Pune and PCMC service area.");
          return;
        }
        setCenter({ ...point, label: "Your location" });
        setUserLocation(point);
        setNotice("Showing parking spaces near your location.");
      },
      (geoError) => {
        const message = geoError.code === geoError.PERMISSION_DENIED
          ? "Location permission was denied. You can still search an area."
          : "We couldn't access your location. Please try searching an area.";
        setError(message);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function confirmBooking(details) {
    const startAt = toIso(details.date, details.time);
    if (!startAt) {
      setBookingError("Choose a valid date and entry time.");
      return;
    }
    setBookingBusy(true);
    setBookingError("");
    try {
      const payload = await request("/api/bookings", getToken, {
        method: "POST",
        body: JSON.stringify({
          listingId: bookingSpace.id,
          startAt,
          duration: details.duration,
          vehicleNumber: details.vehicleNumber,
          vehicleType: details.vehicleType,
        }),
      });
      setConfirmedBooking(payload.booking);
      await Promise.all([loadListings(), loadBookings()]);
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setBookingBusy(false);
    }
  }

  async function cancelBooking(booking) {
    if (!window.confirm(`Cancel your booking at ${booking.parking_name}?`)) return;
    setError("");
    try {
      await request(`/api/bookings/${encodeURIComponent(booking.booking_id)}/cancel`, getToken, { method: "PATCH" });
      setNotice(`Booking ${booking.booking_id} was cancelled. The space is available again.`);
      await Promise.all([loadBookings(), loadListings()]);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function createListing(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setListingBusy(true);
    try {
      if (!ownerForm.name.trim() || !ownerForm.address.trim() || !ownerForm.area.trim()) {
        throw new Error("Enter the parking name, address, and area.");
      }
      const location = await geocodeLocation(`${ownerForm.address}, ${ownerForm.area}`);
      const payload = await request("/api/listings", getToken, {
        method: "POST",
        body: JSON.stringify({
          ...ownerForm,
          latitude: location.lat,
          longitude: location.lng,
          price: Number(ownerForm.price),
          slots: Number(ownerForm.slots),
        }),
      });
      setListings((current) => [payload.listing, ...current]);
      setOwnerForm({ name: "", address: "", area: "", price: "", slots: "1", covered: false, amenities: [] });
      setNotice("Your parking space is now listed for drivers.");
      setRole("driver");
      setPage("discover");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setListingBusy(false);
    }
  }

  function directionsFor(booking) {
    const url = new URL("https://www.google.com/maps/dir/");
    url.searchParams.set("api", "1");
    url.searchParams.set("destination", `${booking.latitude},${booking.longitude}`);
    window.open(url.toString(), "_blank", "noopener,noreferrer");
  }

  async function logout() {
    await signOut();
    setBookings([]);
    setRole("driver");
    setPage("discover");
    setNotice("");
    setError("");
  }

  if (!isLoaded) {
    return <main className="app-loading"><span className="brand-mark">P</span><p>Loading ParkShare AI...</p></main>;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => { setCurrentPage("discover"); setRole("driver"); }} aria-label="ParkShare AI home">
          <span className="brand-mark">P</span><span>ParkShare <b>AI</b></span>
        </button>
        {isSignedIn ? (
          <div className="topbar-right">
            <nav className="main-nav" aria-label="Main navigation">
              <button className={page === "discover" && role === "driver" ? "nav-link selected" : "nav-link"} onClick={() => { setRole("driver"); setCurrentPage("discover"); }}>Find Parking</button>
              <button className={page === "bookings" ? "nav-link selected" : "nav-link"} onClick={() => { setRole("driver"); setCurrentPage("bookings"); }}>My Bookings</button>
              <button className="nav-link owner-nav" onClick={() => { setRole(role === "owner" ? "driver" : "owner"); setCurrentPage("discover"); }}>{role === "owner" ? "Driver view" : "List a space"}</button>
            </nav>
            <div className="profile-menu">
              {user.imageUrl ? <img src={user.imageUrl} alt="" className="profile-photo" /> : <span className="profile-avatar">{(user.firstName || user.primaryEmailAddress?.emailAddress || "P").slice(0, 1).toUpperCase()}</span>}
              <div className="profile-name"><strong>{user.firstName || "ParkShare user"}</strong><span>Signed in</span></div>
              <button className="signout-button" onClick={logout}>Sign out</button>
            </div>
          </div>
        ) : (
          <button className="button button-primary header-signin" onClick={() => setLoginOpen(true)}>Log in / Sign up</button>
        )}
      </header>

      {loginOpen && !isSignedIn && (
        <div className="modal-backdrop" onMouseDown={() => setLoginOpen(false)} role="presentation">
          <section className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title" onMouseDown={(event) => event.stopPropagation()}>
            <button className="icon-button modal-close" onClick={() => setLoginOpen(false)} aria-label="Close">×</button>
            <span className="brand-mark auth-mark">P</span>
            <p className="section-kicker">PARKSHARE AI</p>
            <h2 id="welcome-title">Welcome to simpler parking</h2>
            <p className="muted-copy">Sign in to find a space, reserve it, and keep your parking passes in one place.</p>
            <button className="button button-primary full-button" onClick={() => { setLoginOpen(false); openSignIn({ afterSignInUrl: window.location.origin }); }}>Continue to log in</button>
            <button className="button button-secondary full-button" onClick={() => { setLoginOpen(false); openSignUp({ afterSignUpUrl: window.location.origin }); }}>Create an account</button>
            <p className="auth-footnote">Secure authentication powered by Clerk.</p>
          </section>
        </div>
      )}

      {!isSignedIn ? (
        <main className="welcome-page">
          <section className="welcome-copy">
            <span className="section-kicker">PUNE &amp; PCMC · SMART PARKING</span>
            <h1>Parking, made <span>simple.</span></h1>
            <p>Find a trusted spot near your destination. Reserve ahead, arrive with confidence, and skip the circling.</p>
            <div className="welcome-actions">
              <button className="button button-primary" onClick={() => setLoginOpen(true)}>Find parking <span aria-hidden="true">→</span></button>
              <div className="trust-note"><span>✓</span> Local spaces · Clear pricing · Easy booking</div>
            </div>
            <div className="welcome-stats"><div><strong>One easy search</strong><span>Across Pune &amp; PCMC</span></div><div><strong>Reserve with confidence</strong><span>Get a QR entry pass</span></div></div>
          </section>
          <section className="welcome-art" aria-label="ParkShare parking discovery preview">
            <div className="art-glow" />
            <div className="preview-map">
              <span className="map-road road-one" /><span className="map-road road-two" /><span className="map-road road-three" />
              <span className="map-area-label label-hinjawadi">Hinjawadi</span><span className="map-area-label label-wakad">Wakad</span><span className="map-area-label label-baner">Baner</span>
              <span className="map-dot dot-one">P</span><span className="map-dot dot-two">P</span><span className="map-dot dot-three">P</span>
              <article className="preview-card"><span className="preview-icon">P</span><div><strong>Blue Ridge Parking</strong><small>Hinjawadi · 8 spaces</small></div><b>₹55<small> / hr</small></b></article>
            </div>
            <div className="welcome-float"><span>✓</span><div><strong>You're booked</strong><small>Your spot is waiting</small></div></div>
          </section>
        </main>
      ) : role === "owner" ? (
        <main className="page-wrap owner-page">
          <div className="page-heading"><div><p className="section-kicker">SPACE OWNER</p><h1>List your parking</h1><p>Make your unused space available to drivers nearby.</p></div><button className="button button-secondary" onClick={() => setRole("driver")}>← Back to driver view</button></div>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {notice && <div className="alert alert-success">{notice}</div>}
          <form className="owner-form panel" onSubmit={createListing}>
            <h2>Parking space details</h2><p className="muted-copy">Listings are visible to drivers searching around Pune and PCMC.</p>
            <div className="form-grid">
              <label>Parking name<input value={ownerForm.name} onChange={(event) => setOwnerForm({ ...ownerForm, name: event.target.value })} placeholder="e.g. Secure Baner Parking" required /></label>
              <label>Area<input list="service-areas" value={ownerForm.area} onChange={(event) => setOwnerForm({ ...ownerForm, area: event.target.value })} placeholder="Hinjawadi, Wakad, Baner..." required /><datalist id="service-areas">{SERVICE_AREAS.map((area) => <option key={area} value={area} />)}</datalist></label>
              <label className="form-span">Street address<input value={ownerForm.address} onChange={(event) => setOwnerForm({ ...ownerForm, address: event.target.value })} placeholder="Building, road, landmark" required /></label>
              <label>Price per hour<input type="number" min="1" max="10000" value={ownerForm.price} onChange={(event) => setOwnerForm({ ...ownerForm, price: event.target.value })} placeholder="₹ per hour" required /></label>
              <label>Available spaces<input type="number" min="1" max="100" step="1" value={ownerForm.slots} onChange={(event) => setOwnerForm({ ...ownerForm, slots: event.target.value })} required /></label>
            </div>
            <label className="check-row"><input type="checkbox" checked={ownerForm.covered} onChange={(event) => setOwnerForm({ ...ownerForm, covered: event.target.checked })} /> Covered parking</label>
            <fieldset className="amenity-choices"><legend>Amenities</legend>{AMENITY_OPTIONS.map((amenity) => <label key={amenity}><input type="checkbox" checked={ownerForm.amenities.includes(amenity)} onChange={(event) => setOwnerForm({ ...ownerForm, amenities: event.target.checked ? [...ownerForm.amenities, amenity] : ownerForm.amenities.filter((item) => item !== amenity) })} />{amenity}</label>)}</fieldset>
            <div className="demo-data-note">Location is verified using OpenStreetMap geocoding before your listing is added.</div>
            <button className="button button-primary" type="submit" disabled={listingBusy}>{listingBusy ? "Adding listing..." : "Add parking space"}</button>
          </form>
        </main>
      ) : page === "bookings" ? (
        <main className="page-wrap history-page">
          <div className="page-heading"><div><p className="section-kicker">YOUR PARKING</p><h1>My bookings</h1><p>View reservations, entry passes, and trip details.</p></div><button className="button button-primary" onClick={() => setCurrentPage("discover")}>Find parking <span aria-hidden="true">→</span></button></div>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {notice && <div className="alert alert-success">{notice}</div>}
          <div className="history-tabs" role="tablist" aria-label="Booking status">
            {["upcoming", "completed", "cancelled"].map((tab) => <button key={tab} role="tab" aria-selected={historyTab === tab} className={historyTab === tab ? "history-tab active" : "history-tab"} onClick={() => setHistoryTab(tab)}>{tab[0].toUpperCase() + tab.slice(1)}<span>{bookings.filter((booking) => booking.status === tab).length}</span></button>)}
          </div>
          {historyLoading ? <div className="loading-panel"><span className="spinner" /> Loading bookings...</div> : bookings.filter((booking) => booking.status === historyTab).length === 0 ? (
            <EmptyState icon={historyTab === "upcoming" ? "◷" : "✓"} title={historyTab === "upcoming" ? "No upcoming bookings" : `No ${historyTab} bookings`} description={historyTab === "upcoming" ? "Your confirmed parking reservations will appear here." : "Your booking history will show up here."} />
          ) : (
            <div className="booking-history-list">
              {bookings.filter((booking) => booking.status === historyTab).map((booking) => (
                <article className="history-card panel" key={booking.booking_id}>
                  <div className="history-card-top"><div><span className={`status-pill status-${booking.status}`}>{booking.status}</span><p className="booking-created">Booked {formatDateTime(booking.created_at, { dateStyle: "medium", timeStyle: "short" })}</p></div><strong className="history-total">{money(booking.total)}</strong></div>
                  <div className="history-main"><span className="history-icon">P</span><div><h2>{booking.parking_name}</h2><p>{booking.address}</p></div></div>
                  <div className="booking-details">
                    <div><small>PARKING DATE</small><strong>{formatDateTime(booking.start_at, { dateStyle: "medium" })}</strong></div>
                    <div><small>ENTRY TIME</small><strong>{formatDateTime(booking.start_at, { timeStyle: "short" })}</strong></div>
                    <div><small>DURATION</small><strong>{booking.duration} {booking.duration === 1 ? "hour" : "hours"}</strong></div>
                    <div><small>VEHICLE</small><strong>{booking.vehicle_number} · {booking.vehicle_type}</strong></div>
                    <div><small>PAYMENT</small><strong className="payment-status">✓ Demo paid</strong></div>
                    <div><small>BOOKING ID</small><strong className="booking-id">{booking.booking_id}</strong></div>
                  </div>
                  <div className="history-actions">
                    {booking.status === "upcoming" && <button className="button button-primary" onClick={() => setQrBooking(booking)}>▦ Show QR Pass</button>}
                    <button className="button button-secondary" onClick={() => directionsFor(booking)}>↗ Get directions</button>
                    {booking.status === "upcoming" && <button className="button button-danger" onClick={() => cancelBooking(booking)}>Cancel booking</button>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </main>
      ) : (
        <main className="page-wrap discovery-page">
          <section className="discovery-intro">
            <div><p className="section-kicker">PARKING, WITHOUT THE HUNT</p><h1>Find your parking spot</h1><p>Discover owner-listed spaces across Pune and PCMC.</p></div>
            <div className="demo-badge"><span /> Demo listings · Inventory set by space owners</div>
          </section>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {notice && <div className="alert alert-success">{notice}</div>}
          <section className="search-panel panel">
            <form className="search-form" onSubmit={searchLocation}>
              <label className="location-field"><span className="field-icon">⌖</span><span><small>WHERE</small><input list="search-areas" value={locationQuery} onChange={(event) => setLocationQuery(event.target.value)} placeholder="Search an area, landmark or address" /><datalist id="search-areas">{SERVICE_AREAS.map((area) => <option key={area} value={area} />)}</datalist></span></label>
              <label className="date-field"><span className="field-icon">▦</span><span><small>DATE</small><input type="date" min={localDateValue()} value={date} onChange={(event) => { setListingLoading(true); setDate(event.target.value); }} /></span></label>
              <label className="time-field"><span className="field-icon">◷</span><span><small>ENTRY</small><input type="time" value={time} onChange={(event) => { setListingLoading(true); setTime(event.target.value); }} /></span></label>
              <label className="duration-field"><span className="field-icon">⌛</span><span><small>DURATION</small><select value={duration} onChange={(event) => { setListingLoading(true); setDuration(event.target.value); }}>{[1, 2, 3, 4, 6, 8, 12, 24].map((hours) => <option key={hours} value={hours}>{hours} hrs</option>)}</select></span></label>
              <button className="button button-primary search-button" type="submit" disabled={searching}>{searching ? "Searching..." : "Search"}</button>
            </form>
            <button className="location-button" onClick={useMyLocation}><span>◎</span> Use my location</button>
          </section>
          <div className="results-toolbar">
            <div><h2>Parking near <strong>{center.label}</strong></h2><p>{listingLoading ? "Checking owner listings..." : `${visibleListings.length} ${visibleListings.length === 1 ? "space" : "spaces"} found · Results use owner-provided inventory`}</p></div>
            <label className="sort-control">Sort by <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="nearest">Nearest</option><option value="price">Lowest price</option></select></label>
          </div>
          <section className="discovery-grid">
            <aside className="filters-panel panel">
              <div className="filter-heading"><h2>Filters</h2><button onClick={() => { setMaxPrice("150"); setCoveredOnly(false); setAvailableOnly(false); setMaxDistance("25"); }}>Reset</button></div>
              <label className="filter-label">Max hourly price <strong>₹{maxPrice}+</strong><input className="range-input" type="range" min="20" max="300" step="10" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></label>
              <label className="check-row filter-check"><input type="checkbox" checked={coveredOnly} onChange={(event) => setCoveredOnly(event.target.checked)} /><span>Covered parking</span></label>
              <label className="check-row filter-check"><input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)} /><span>Available for my time</span></label>
              <label className="filter-label distance-filter">Distance<select value={maxDistance} onChange={(event) => setMaxDistance(event.target.value)}><option value="5">Within 5 km</option><option value="10">Within 10 km</option><option value="15">Within 15 km</option><option value="25">Within 25 km</option></select></label>
              <div className="filter-footnote">Availability is calculated from confirmed reservations and owner-listed slots. No real-time occupancy data.</div>
              <div className="area-shortcuts"><span>POPULAR AREAS</span>{SERVICE_AREAS.slice(0, 6).map((area) => <button key={area} onClick={() => { setLocationQuery(area); void searchLocation(null, area); }}>{area}</button>)}</div>
            </aside>
            <div className="results-map-column">
              <ParkingMap listings={visibleListings} center={center} selectedId={selectedId} onSelect={(id) => {
                setSelectedId(id);
                document.getElementById(`space-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
              }} userLocation={userLocation} />
              {listingLoading ? <div className="loading-panel"><span className="spinner" /> Loading spaces...</div> : visibleListings.length === 0 ? (
                <EmptyState icon="⌕" title="No parking available nearby" description="Try a different area, expand your distance, or adjust your filters. Listings shown are owner-provided demo inventory." />
              ) : (
                <div className="parking-results">
                  {visibleListings.map((space) => (
                    <article className={`parking-card panel${space.id === selectedId ? " card-selected" : ""}`} id={`space-${space.id}`} key={space.id} onMouseEnter={() => setSelectedId(space.id)}>
                      <div className="parking-card-photo"><span className="parking-photo-icon">P</span><span className={space.demo ? "demo-label" : "owner-label"}>{space.demo ? "DEMO LISTING" : "OWNER LISTING"}</span><span className="covered-label">{space.covered ? "Covered" : "Open air"}</span></div>
                      <div className="parking-card-content">
                        <div className="parking-card-title"><div><h3>{space.name}</h3><p>{space.address}</p></div><button className="map-focus" title="Show on map" onClick={() => setSelectedId(space.id)}>↗</button></div>
                        <div className="parking-meta"><span>⌖ {space.distance.toFixed(1)} km away</span><span className={space.availableSlots > 0 ? "slots-available" : "slots-full"}>{space.availableSlots > 0 ? `${space.availableSlots} slots available` : "No slots for this time"}</span></div>
                        <div className="amenities-row">{(space.amenities || []).slice(0, 3).map((amenity) => <span key={amenity}>{amenity}</span>)}</div>
                        <div className="parking-card-bottom"><div><strong>{money(space.price)}</strong><span>/ hour</span></div><button className="button button-primary" disabled={space.availableSlots < 1} onClick={() => { setBookingSpace(space); setConfirmedBooking(null); setBookingError(""); }}>{space.availableSlots > 0 ? "Book parking" : "Fully booked"}</button></div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
          <p className="demo-disclaimer">Demo inventory is provided for development. Availability is based on saved bookings, not live parking sensors.</p>
        </main>
      )}

      {bookingSpace && isSignedIn && <BookingModal space={bookingSpace} initialDate={date} initialTime={time} busy={bookingBusy} error={bookingError} confirmedBooking={confirmedBooking} onConfirm={confirmBooking} onClose={() => { setBookingSpace(null); setConfirmedBooking(null); }} onShowQr={(booking) => { setBookingSpace(null); setConfirmedBooking(null); setQrBooking({ ...booking, parking_name: bookingSpace.name, listing_id: bookingSpace.id }); }} />}
      {qrBooking && <QrModal booking={qrBooking} onClose={() => setQrBooking(null)} />}
      <footer className="site-footer"><span>ParkShare AI</span><span>Parking made simpler · Pune &amp; PCMC</span></footer>
    </div>
  );
}
