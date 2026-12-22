# ParkShare AI

A smart parking space sharing marketplace for Pune and PCMC, where drivers can discover parking and owners can offer their spaces.

**Live demo (frontend only):** https://parkshare-ai-livid.vercel.app

## Project Status

| Part | Status |
|---|---|
| React frontend | Deployed on Vercel |
| Clerk authentication (frontend) | Integrated |
| Parking listings API (MySQL) | Works locally |
| Booking and owner APIs on MySQL | In progress |
| Backend and database hosting | Planned |

Features that depend on the backend do not work on the live demo yet.

## Tech Stack

- **Frontend:** React, Vite, JavaScript, CSS
- **Backend:** Node.js, Express.js
- **Database:** MySQL (`mysql2`)
- **Authentication:** Clerk
- **Deployment:** Vercel (frontend)

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Checks that the server is running |
| GET | `/api/health` | Checks the MySQL connection |
| GET | `/api/parking-spaces` | Returns active parking spaces |

## Getting Started

### Prerequisites

- Node.js and npm
- MySQL Server
- A Clerk account

### Installation

```bash
git clone -b feature/parking-updates https://github.com/saimapathankhan/Parkshare-AI.git
cd Parkshare-AI
npm install
```

### Environment Variables

Create a `.env.local` file in the project root:

```env
VITE_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=your_mysql_user
DB_PASSWORD=your_mysql_password
DB_NAME=parkshare_ai

SERVER_PORT=3001
```

Never commit `.env.local`.

### Database

Create a `parkshare_ai` database with a `parking_spaces` table containing these columns:

`id`, `parking_name`, `area`, `city`, `address`, `latitude`, `longitude`, `price_per_hour`, `total_slots`, `available_slots`, `is_active`

### Run Locally

Start the backend:

```bash
node server/index.cjs
```

In a second terminal, start the frontend:

```bash
npm run dev
```

Open the URL shown by Vite. Requests to `/api` are proxied to `http://localhost:3001`.

### Build

```bash
npm run build
```

## Booking Flow

> This flow was built on an earlier SQLite backend. It is not yet connected to the current MySQL backend.

1. Sign in, search for a Pune or PCMC area, and choose date, entry time and duration.
2. Choose a listing, select **Book parking**, enter vehicle details and review the fee breakdown.
3. **Demo Pay & Confirm** records a demo-paid reservation with a booking ID and QR pass. No money is collected.
4. **My Bookings** shows upcoming, completed and cancelled reservations, directions and QR passes.
5. **List a space** lets owners geocode and publish a listing.

## Maps and Location

Location search and geocoding use OpenStreetMap's Nominatim service, and map tiles come from OpenStreetMap. Browser location is requested only after selecting **Use my location**.

## Validation

```bash
npm run build   # build the React app
npm run lint    # run Oxlint
```

## Roadmap

- Booking creation, history and cancellation APIs
- Owner listing management APIs
- Server-side Clerk token verification
- Cloud database and backend deployment

## Author

**Saima Pathan** ([@saimapathankhan](https://github.com/saimapathankhan))