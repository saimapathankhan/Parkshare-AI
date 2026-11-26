
import { useState } from "react";
import { useClerk, useUser } from "@clerk/react";
import "./App.css";

const roles = [
  { id: "driver", title: "Driver", desc: "Find parking" },
  { id: "owner", title: "Space owner", desc: "Share parking" },
  { id: "admin", title: "Admin", desc: "Restricted access" },
];

const initialSpaces = [
  { id: 1, name: "Blue Ridge Tower", area: "Hinjawadi", price: 55 },
  { id: 2, name: "Wakad Parking", area: "Wakad", price: 40 },
  { id: 3, name: "PCMC Parking", area: "Pimpri", price: 35 },
];

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const { isLoaded, isSignedIn, user } = useUser();
  const { openSignIn, openSignUp, signOut } = useClerk();

  const [loginOpen, setLoginOpen] = useState(false);
  const [role, setRole] = useState("driver");
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [price, setPrice] = useState("");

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
      openSignUp({
        afterSignUpUrl: window.location.origin,
      });
    } else {
      openSignIn({
        afterSignInUrl: window.location.origin,
      });
    }
  }

  async function logout() {
    await signOut();
    setRole("driver");
    setLoginOpen(false);
    setSearch("");
  }

  function addSpace(e) {
    e.preventDefault();

    if (!name.trim() || !area.trim() || Number(price) <= 0) return;

    saveSpaces([
      ...spaces,
      {
        id: Date.now(),
        name: name.trim(),
        area: area.trim(),
        price: Number(price),
      },
    ]);

    setName("");
    setArea("");
    setPrice("");
  }

  function bookSpace(space) {
    saveBookings([
      ...bookings,
      {
        id: Date.now(),
        spaceId: space.id,
        name: space.name,
        userId: user.id,
      },
    ]);
  }

  const filteredSpaces = spaces.filter((space) =>
    `${space.name} ${space.area}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  if (!isLoaded) {
    return <p>Loading ParkShare AI...</p>;
  }

  return (
    <>
      <header className="navbar">
        <div className="brand">
          <span className="logo">P</span>
          ParkShare <b>AI</b>
        </div>

        <nav>
          {isSignedIn ? (
            <>
              <span>
                {user.firstName ||
                  user.primaryEmailAddress?.emailAddress}
              </span>

              <button className="nav-cta" onClick={logout}>
                Logout
              </button>
            </>
          ) : (
            <button
              className="nav-cta"
              onClick={() => setLoginOpen(true)}
            >
              Log in
            </button>
          )}
        </nav>
      </header>

      {!isSignedIn && (
        <main className="hero">
          <section>
            <span className="eyebrow">
              PUNE & PCMC • SMART PARKING
            </span>

            <h1>
              Find parking.<br />
              Share space.<br />
              <em>Earn money.</em>
            </h1>

            <p>
              Discover parking spaces across Pune and PCMC
              or list your unused parking space.
            </p>

            <button
              className="primary"
              onClick={() => setLoginOpen(true)}
            >
              Get started →
            </button>
          </section>

          <aside className="hero-card">
            <div className="parking-icon">P</div>
            <h2>Your spot, secured.</h2>
            <p>Find parking or share your space with ParkShare AI.</p>

            <button
              className="primary"
              onClick={() => setLoginOpen(true)}
            >
              Log in to continue
            </button>
          </aside>
        </main>
      )}

      {loginOpen && !isSignedIn && (
        <div
          role="presentation"
          onClick={() => setLoginOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "#0009",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Choose role"
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 520,
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <button
              className="back"
              onClick={() => setLoginOpen(false)}
            >
              ← Back
            </button>

            <h2>Welcome to ParkShare AI</h2>
            <p>Choose how you want to continue.</p>

            <div className="role-grid">
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={r.id === "admin"}
                  className={`role-card ${
                    role === r.id ? "active" : ""
                  }`}
                  onClick={() => setRole(r.id)}
                >
                  <strong>{r.title}</strong>
                  <small>{r.desc}</small>
                </button>
              ))}
            </div>

            <button
              className="primary login-submit"
              onClick={() => openAuth("signin")}
            >
              Log in as {role === "driver" ? "Driver" : "Space owner"}
            </button>

            <button
              className="nav-cta"
              onClick={() => openAuth("signup")}
              style={{ marginTop: 12, width: "100%" }}
            >
              Create new account
            </button>

            <p className="login-demo-note">
              Secure authentication powered by Clerk.
            </p>
          </section>
        </div>
      )}

      {isSignedIn && (
        <>
          <div className="content">
            <button
              className="nav-cta"
              onClick={() =>
                setRole(role === "driver" ? "owner" : "driver")
              }
            >
              Switch to {role === "driver" ? "Space owner" : "Driver"}
            </button>
          </div>

          {role === "driver" && (
            <main className="content">
              <span className="tag">Driver dashboard</span>
              <h1>Find Parking</h1>

              <input
                placeholder="Search by area or parking name"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <div className="cards">
                {filteredSpaces.map((space) => (
                  <article className="card" key={space.id}>
                    <h2>{space.name}</h2>
                    <p>{space.area}</p>
                    <strong>₹{space.price}/hour</strong>

                    <div className="actions">
                      <button
                        className="primary"
                        onClick={() => bookSpace(space)}
                      >
                        Book parking
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {filteredSpaces.length === 0 && <p>No parking found.</p>}

              <h2>My bookings</h2>

              {bookings.filter((b) => b.userId === user.id).length === 0 ? (
                <p>No bookings yet.</p>
              ) : (
                bookings
                  .filter((b) => b.userId === user.id)
                  .map((b) => <p key={b.id}>✓ {b.name}</p>)
              )}
            </main>
          )}

          {role === "owner" && (
            <main className="content">
              <span className="tag">Space owner dashboard</span>
              <h1>List Your Parking</h1>

              <form className="card login-form" onSubmit={addSpace}>
                <label>Parking name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />

                <label>Area</label>
                <input
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  required
                />

                <label>Price per hour (₹)</label>
                <input
                  type="number"
                  min="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                />

                <button className="primary" type="submit">
                  Add parking
                </button>
              </form>
            </main>
          )}
        </>
      )}
    </>
  );
}
