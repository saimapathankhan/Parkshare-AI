# ParkShare AI

A React + Vite parking discovery and demo booking app for Pune and PCMC. Clerk remains the frontend authentication provider. The API verifies Clerk session tokens and stores owner listings and bookings in a local SQLite database.

## Setup

1. Install dependencies with `npm install`.
2. Set `VITE_CLERK_PUBLISHABLE_KEY` in `.env.local` for the existing Clerk frontend.
3. Set `CLERK_SECRET_KEY` in `.env.local` using the matching Clerk development instance secret key. This key is read only by the API; do not prefix it with `VITE_`.
4. Start the API in one terminal: `npm run server`.
5. Start Vite in another terminal: `npm run dev`.
6. Open the Vite URL and sign in through Clerk. The Vite development server proxies `/api` requests to `http://localhost:3001`.

The API also accepts `API_PORT` (defaults to `3001`). `server/data/parkshare.sqlite` is created automatically and is excluded from source control. The `server/data` folder must be writable by the API process.

`.env.example` shows the required variable names. Copy its placeholders into `.env.local` and replace them with keys from your Clerk instance.

## Booking flow

1. Sign in, search for a Pune or PCMC area, and choose date, entry time, and duration.
2. Choose a listing and select **Book parking**. Enter vehicle details and review the parking/platform fee breakdown.
3. **Demo Pay & Confirm** records a demo-paid reservation and displays a unique booking ID and QR pass. It does not collect money.
4. Open **My Bookings** to see upcoming, completed, or cancelled reservations, directions, and QR passes. Cancelling an upcoming reservation releases its slot.
5. Switch to **List a space** to geocode and publish an owner listing. It will appear in driver search.

The seeded parking spaces are explicitly marked as demo listings. Slot counts are owner-provided inventory reduced by overlapping confirmed bookings; they are not real-time occupancy measurements. Availability is checked again by the API when a booking is saved.

Location search and listing geocoding use OpenStreetMap's Nominatim service; map tiles use OpenStreetMap. Browser location is requested only after selecting **Use my location**.

## Validation

- `npm run build` — build the React application.
- `npm run lint` — run Oxlint.
- `npm run server` — start the API and SQLite store.
