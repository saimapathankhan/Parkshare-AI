import dotenv from "dotenv";
import express from "express";
import initSqlJs from "sql.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { verifyToken } from "@clerk/backend";

dotenv.config({ path: ".env.local" });
dotenv.config();

const app = express();
const port = Number(process.env.API_PORT || 3001);
const dataDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), "data");
const databasePath = path.join(dataDirectory, "parkshare.sqlite");

app.use(express.json({ limit: "32kb" }));

const SQL = await initSqlJs({
  locateFile: (file) =>
    fileURLToPath(new URL(`../node_modules/sql.js/dist/${file}`, import.meta.url)),
});

mkdirSync(dataDirectory, { recursive: true });
const db = existsSync(databasePath)
  ? new SQL.Database(new Uint8Array(readFileSync(databasePath)))
  : new SQL.Database();

function execute(sql, values = []) {
  db.run(sql, values);
}

function rows(sql, values = []) {
  const statement = db.prepare(sql);
  statement.bind(values);
  const result = [];
  while (statement.step()) result.push(statement.getAsObject());
  statement.free();
  return result;
}

function persist() {
  writeFileSync(databasePath, Buffer.from(db.export()));
}

execute(`CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  area TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  price REAL NOT NULL,
  slots INTEGER NOT NULL,
  covered INTEGER NOT NULL,
  amenities TEXT NOT NULL,
  demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
)`);
execute(`CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  listing_id TEXT NOT NULL REFERENCES listings(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  duration INTEGER NOT NULL,
  vehicle_number TEXT NOT NULL,
  vehicle_type TEXT NOT NULL,
  parking_fee REAL NOT NULL,
  platform_fee REAL NOT NULL,
  total REAL NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'demo_paid',
  status TEXT NOT NULL DEFAULT 'upcoming',
  created_at TEXT NOT NULL
)`);
if (!rows("PRAGMA table_info(bookings)").some((column) => column.name === "payment_status")) {
  execute("ALTER TABLE bookings ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'demo_paid'");
}
execute("PRAGMA foreign_keys = ON");
execute("CREATE INDEX IF NOT EXISTS bookings_listing_time ON bookings(listing_id, start_at, end_at, status)");
execute("CREATE INDEX IF NOT EXISTS bookings_user ON bookings(user_id, created_at)");

const seedSpaces = [
  ["demo-hinjawadi", "Blue Ridge Parking", "Blue Ridge Township, Hinjawadi Phase 1, Pune", "Hinjawadi", 18.5913, 73.7389, 55, 8, 1, ["CCTV", "24/7 access", "EV charging"]],
  ["demo-wakad", "Wakad Central Parking", "Datta Mandir Road, Wakad, Pune", "Wakad", 18.5996, 73.7625, 40, 6, 0, ["CCTV", "Security"]],
  ["demo-baner", "Baner Business Hub", "Baner Road, Baner, Pune", "Baner", 18.559, 73.7868, 65, 5, 1, ["CCTV", "Security", "Well lit"]],
  ["demo-pimpri", "Pimpri Market Parking", "Shagun Chowk, Pimpri, Pimpri-Chinchwad", "Pimpri", 18.6298, 73.7997, 35, 10, 0, ["Security", "Well lit"]],
  ["demo-chinchwad", "Chinchwad Station Parking", "Station Road, Chinchwad, Pimpri-Chinchwad", "Chinchwad", 18.6478, 73.7997, 30, 7, 0, ["CCTV", "24/7 access"]],
  ["demo-akurdi", "Akurdi Tech Park", "Akurdi Railway Station Road, Akurdi", "Akurdi", 18.6513, 73.7669, 45, 4, 1, ["CCTV", "Security"]],
  ["demo-aundh", "Aundh Neighbourhood Spot", "ITI Road, Aundh, Pune", "Aundh", 18.5612, 73.8077, 50, 5, 1, ["Well lit", "Security"]],
];

if (rows("SELECT id FROM listings LIMIT 1").length === 0) {
  const addSeed = db.prepare(`INSERT INTO listings
    (id, owner_id, name, address, area, latitude, longitude, price, slots, covered, amenities, demo, created_at)
    VALUES (?, 'parkshare-demo', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
  const timestamp = new Date().toISOString();
  for (const [id, name, address, area, latitude, longitude, price, slots, covered, amenities] of seedSpaces) {
    addSeed.run([id, name, address, area, latitude, longitude, price, slots, covered, JSON.stringify(amenities), timestamp]);
  }
  addSeed.free();
  persist();
}

async function authenticate(req, res, next) {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!process.env.CLERK_SECRET_KEY) {
    return res.status(503).json({ error: "Set CLERK_SECRET_KEY in .env.local to enable authenticated booking actions." });
  }
  if (!token) return res.status(401).json({ error: "Sign in to continue." });
  try {
    const claims = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY });
    if (!claims.sub) return res.status(401).json({ error: "Your session is not valid. Please sign in again." });
    req.userId = claims.sub;
    next();
  } catch {
    return res.status(401).json({ error: "Your session could not be verified. Please sign in again." });
  }
}

function listingWithAvailability(listing, startAt, duration) {
  const start = startAt || new Date().toISOString();
  const startDate = new Date(start);
  const endDate = new Date(startDate.getTime() + (Number(duration) || 60) * 60_000).toISOString();
  const active = rows(
    `SELECT COUNT(*) AS count FROM bookings
     WHERE listing_id = ? AND status = 'upcoming' AND start_at < ? AND end_at > ?`,
    [listing.id, endDate, start],
  )[0]?.count || 0;
  return {
    ...listing,
    price: Number(listing.price),
    slots: Number(listing.slots),
    covered: Boolean(listing.covered),
    demo: Boolean(listing.demo),
    amenities: JSON.parse(listing.amenities),
    availableSlots: Math.max(0, Number(listing.slots) - Number(active)),
  };
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/listings", (req, res) => {
  const startAt = typeof req.query.startAt === "string" ? req.query.startAt : undefined;
  const duration = Number(req.query.duration) || 60;
  if (startAt && Number.isNaN(Date.parse(startAt))) {
    return res.status(400).json({ error: "Invalid booking date or time." });
  }
  const listings = rows("SELECT * FROM listings ORDER BY created_at DESC")
    .map((listing) => listingWithAvailability(listing, startAt, duration));
  res.json({ listings });
});

app.post("/api/listings", authenticate, (req, res) => {
  const { name, address, area, latitude, longitude, price, slots, covered, amenities } = req.body || {};
  if (!name?.trim() || !address?.trim() || !area?.trim()) {
    return res.status(400).json({ error: "Parking name, address, and area are required." });
  }
  if (!Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude)) ||
      Number(latitude) < 18.2 || Number(latitude) > 19.1 ||
      Number(longitude) < 73.4 || Number(longitude) > 74.2) {
    return res.status(400).json({ error: "Select a location in the Pune or PCMC area." });
  }
  if (!Number.isFinite(Number(price)) || Number(price) <= 0 ||
      !Number.isInteger(Number(slots)) || Number(slots) < 1 || Number(slots) > 100) {
    return res.status(400).json({ error: "Enter a valid hourly price and 1–100 available slots." });
  }
  const id = randomUUID();
  execute(
    `INSERT INTO listings
     (id, owner_id, name, address, area, latitude, longitude, price, slots, covered, amenities, demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [id, req.userId, name.trim(), address.trim(), area.trim(), Number(latitude), Number(longitude),
      Number(price), Number(slots), covered ? 1 : 0, JSON.stringify(Array.isArray(amenities) ? amenities : []), new Date().toISOString()],
  );
  persist();
  res.status(201).json({ listing: listingWithAvailability(rows("SELECT * FROM listings WHERE id = ?", [id])[0]) });
});

app.get("/api/bookings", authenticate, (req, res) => {
  const bookings = rows(
    `SELECT b.*, l.name AS parking_name, l.address, l.area, l.latitude, l.longitude
     FROM bookings b JOIN listings l ON l.id = b.listing_id
     WHERE b.user_id = ? ORDER BY b.start_at DESC`,
    [req.userId],
  ).map((booking) => ({
    ...booking,
    duration: Number(booking.duration),
    parking_fee: Number(booking.parking_fee),
    platform_fee: Number(booking.platform_fee),
    total: Number(booking.total),
    status: booking.status === "upcoming" && Date.parse(booking.end_at) <= Date.now() ? "completed" : booking.status,
  }));
  res.json({ bookings });
});

app.post("/api/bookings", authenticate, (req, res) => {
  const { listingId, startAt, duration, vehicleNumber, vehicleType } = req.body || {};
  const startMs = Date.parse(startAt);
  const hours = Number(duration);
  const vehicle = String(vehicleNumber || "").trim().toUpperCase();
  if (!listingId || !Number.isFinite(startMs) || startMs <= Date.now()) {
    return res.status(400).json({ error: "Choose a future parking date and start time." });
  }
  if (!Number.isInteger(hours) || hours < 1 || hours > 24) {
    return res.status(400).json({ error: "Duration must be between 1 and 24 hours." });
  }
  if (!/^[A-Z0-9 -]{4,15}$/.test(vehicle)) {
    return res.status(400).json({ error: "Enter a valid vehicle registration number." });
  }
  if (!["Car", "SUV", "Motorcycle", "Scooter"].includes(vehicleType)) {
    return res.status(400).json({ error: "Choose a valid vehicle type." });
  }

  const listing = rows("SELECT * FROM listings WHERE id = ?", [listingId])[0];
  if (!listing) return res.status(404).json({ error: "This parking space is no longer available." });

  const endAt = new Date(startMs + hours * 60 * 60_000).toISOString();
  const available = listingWithAvailability(listing, new Date(startMs).toISOString(), hours * 60).availableSlots;
  if (available < 1) return res.status(409).json({ error: "No parking slots are available for this time. Please choose another space or time." });

  const id = randomUUID();
  const bookingId = `PS-${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
  const parkingFee = Number(listing.price) * hours;
  const platformFee = Math.round(parkingFee * 0.05 * 100) / 100;
  const createdAt = new Date().toISOString();
  execute(
    `INSERT INTO bookings
     (id, booking_id, user_id, listing_id, start_at, end_at, duration, vehicle_number, vehicle_type, parking_fee, platform_fee, total, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'upcoming', ?)`,
    [id, bookingId, req.userId, listingId, new Date(startMs).toISOString(), endAt, hours, vehicle,
      vehicleType, parkingFee, platformFee, parkingFee + platformFee, createdAt],
  );
  persist();
  res.status(201).json({ booking: rows("SELECT * FROM bookings WHERE id = ?", [id])[0] });
});

app.patch("/api/bookings/:id/cancel", authenticate, (req, res) => {
  const booking = rows("SELECT * FROM bookings WHERE booking_id = ? AND user_id = ?", [req.params.id, req.userId])[0];
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  if (booking.status !== "upcoming" || Date.parse(booking.start_at) <= Date.now()) {
    return res.status(409).json({ error: "This booking can no longer be cancelled." });
  }
  execute("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'upcoming'", [booking.id]);
  persist();
  res.json({ ok: true });
});

app.use((error, _req, res, _next) => {
  console.error("API error:", error);
  res.status(500).json({ error: "The request could not be completed. Please try again." });
});

app.listen(port, () => {
  console.log(`ParkShare API listening on http://localhost:${port}`);
});
