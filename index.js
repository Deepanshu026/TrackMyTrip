import express from "express";
import bodyParser from "body-parser";
import pg from "pg";
import dotenv from "dotenv";
dotenv.config();

const app = express();
const PORT = 3000;

app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));

let activeUserId = 1;
let userList = [];

// Initialize PostgreSQL client
const db = new pg. Client({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
});

db.connect().catch((err) => console.error("Database connection error:", err));

// Fetch visited countries for the current user
async function getVisitedCountries(userId) {
  const result = await db.query(
    `SELECT country_code FROM visited_countries WHERE user_id = $1`,
    [userId]
  );
  return result.rows.map(row => row.country_code);
}

// Retrieve the current active user
async function fetchActiveUser() {
  const result = await db.query("SELECT * FROM users");
  userList = result.rows;
  return userList.find(user => user.id === activeUserId);
}

app.get("/", async (req, res) => {
  try {
    const visited = await getVisitedCountries(activeUserId);
    const user = await fetchActiveUser();
    res.render("index.ejs", {
      countries: visited,
      total: visited.length,
      users: userList,
      color: user.color,
    });
  } catch (err) {
    console.error("Error loading homepage:", err);
    res.status(500).send("Server error");
  }
});

app.post("/add", async (req, res) => {
  const countryInput = req.body["country"]?.trim();

  if (!countryInput) {
    return res.status(400).send("Country name cannot be empty");
  }

  try {
    const result = await db.query(
      `SELECT country_code 
       FROM countries 
       WHERE LOWER(country_name) LIKE '%' || $1 || '%'`,
      [countryInput.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return res.status(404).send("Country not found");
    }

    const { country_code } = result.rows[0];

    //  Check for duplicates
    const existing = await db.query(
      `SELECT 1 
       FROM visited_countries 
       WHERE country_code = $1 AND user_id = $2`,
      [country_code, activeUserId]
    );

    if (existing.rows.length > 0) {
      return res.status(409).send("Country already added to your visited list");
    }

    //Insert only if not duplicate
    await db.query(
      `INSERT INTO visited_countries (country_code, user_id) VALUES ($1, $2)`,
      [country_code, activeUserId]
    );

    res.redirect("/");
  } catch (error) {
    console.error("Error adding country:", error);
    res.status(500).send("Failed to add country");
  }
});

app.post("/user", async (req, res) => {
  if (req.body.add === "new") {
    res.render("new.ejs");
  } else {
    activeUserId = parseInt(req.body.user);
    res.redirect("/");
  }
});

app.post("/new", async (req, res) => {
  const { name, color } = req.body;

  try {
    const result = await db.query(
      `INSERT INTO users (name, color) VALUES ($1, $2) RETURNING id`,
      [name, color]
    );

    activeUserId = result.rows[0].id;
    res.redirect("/");
  } catch (error) {
    console.error("Error creating new user:", error);
    res.status(500).send("Failed to create user");
  }
});

app.listen(PORT, () => {
  console.log(`Server is live at http://localhost:${PORT}`);
});
