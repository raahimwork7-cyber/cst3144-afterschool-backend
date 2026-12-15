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
