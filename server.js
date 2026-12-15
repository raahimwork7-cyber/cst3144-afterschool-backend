// Express server for the After School Classes app.
// Connects to MongoDB Atlas with the NATIVE driver (no Mongoose).
require('dotenv').config();               // loads MONGODB_URI from .env when running locally
const express = require('express');
const cors = require('cors');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');

const app = express();
const PORT = process.env.PORT || 3000;     // Render gives us PORT; 3000 is for local testing

// ---------- Middleware ----------

// CORS: the Vue app (GitHub Pages) is on a different domain from this server,
// so the browser would block its fetch() calls without this.
app.use(cors());

// Lets us read JSON sent in the body of POST and PUT requests (req.body)
app.use(express.json());

// Logger middleware: runs for EVERY request and prints it to the server console.
// next() hands the request on to the next middleware/route, otherwise it would hang.
app.use((req, res, next) => {
  const time = new Date().toISOString();
  console.log(`${time} ${req.method} ${req.url}`);

  // Also log the status code once the response has been sent
  res.on('finish', () => {
    console.log(`${time} -> ${req.method} ${req.url} responded ${res.statusCode}`);
  });

  next();
});

// Static file middleware: serves lesson images from the "images" folder,
// e.g. GET /images/maths.png
app.use('/images', express.static(path.join(__dirname, 'images')));

// If express.static does not find the file, the request falls through to here,
// so we send a clear error instead of a generic page.
app.use('/images', (req, res) => {
  res.status(404).json({ error: 'Image file not found' });
});

// ---------- Database connection ----------
let lessonCollection;
let orderCollection;

async function connectToDatabase() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db('afterschool');
  lessonCollection = db.collection('lesson');
  orderCollection = db.collection('order');
  console.log('Connected to MongoDB Atlas');
}

// ---------- REST API routes ----------

// Simple check that the server is alive
app.get('/', (req, res) => {
  res.send('After School Classes API is running. Try GET /lessons');
});

// GET /lessons -> returns every lesson as JSON
app.get('/lessons', async (req, res) => {
  try {
    const lessons = await lessonCollection.find({}).toArray();
    res.json(lessons);
