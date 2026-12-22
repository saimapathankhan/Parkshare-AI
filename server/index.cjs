const express = require("express");
const pool = require("./db.cjs");

const app = express();
const PORT = Number(process.env.SERVER_PORT || 3001);

// Middleware
app.use(express.json());

// Allow frontend requests from Vite
app.use((req, res, next) => {
  res.setHeader(
    "Access-Control-Allow-Origin",
    "http://localhost:5173"
  );
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// Home API
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "ParkShare AI backend is running",
  });
});

// Database health check
app.get("/api/health", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT DATABASE() AS database_name"
    );

    res.json({
      success: true,
      message: "MySQL connected successfully",
      database: rows[0].database_name,
    });
  } catch (error) {
    console.error("Database connection error:", error.message);

    res.status(500).json({
      success: false,
      message: "MySQL connection failed",
    });
  }
});

// Fetch all active parking spaces
app.get("/api/parking-spaces", async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT
        id,
        parking_name,
        area,
        city,
        address,
        latitude,
        longitude,
        price_per_hour,
        total_slots,
        available_slots
      FROM parking_spaces
      WHERE is_active = 1
      ORDER BY id
    `);

    res.json({
      success: true,
      count: rows.length,
      parkingSpaces: rows,
    });
  } catch (error) {
    console.error("Parking fetch error:", error.message);

    res.status(500).json({
      success: false,
      message: "Parking spaces fetch nahi ho payi",
    });
  }
});

// Start server only after checking MySQL
async function startServer() {
  try {
    const connection = await pool.getConnection();
    console.log("MySQL connected successfully!");
    connection.release();

    app.listen(PORT, () => {
      console.log(`ParkShare AI backend running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Backend startup failed:", error.message);
    process.exit(1);
  }
}

startServer();