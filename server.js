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
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not get lessons' });
  }
});

// GET /search?q=... -> searches lesson text and numeric fields case-insensitively
app.get('/search', async (req, res) => {
  const searchValue = [req.query.q, req.query.search, req.query.term]
    .find(value => typeof value === 'string' && value.trim());

  if (!searchValue) {
    return res.status(400).json({ error: 'A non-empty search query is required' });
  }

  const escapedTerm = searchValue.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const searchRegex = new RegExp(escapedTerm, 'i');

  try {
    const lessons = await lessonCollection.find({
      $or: [
        { topic: searchRegex },
        { location: searchRegex },
        {
          $expr: {
            $regexMatch: {
              input: { $ifNull: [{ $toString: '$price' }, ''] },
              regex: escapedTerm,
              options: 'i'
            }
          }
        },
        {
          $expr: {
            $regexMatch: {
              input: { $ifNull: [{ $toString: '$space' }, ''] },
              regex: escapedTerm,
              options: 'i'
            }
          }
        }
      ]
    }).toArray();

    res.json(lessons);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not search lessons' });
  }
});

// POST /orders -> saves a new order in the "order" collection
// Body example: { "name": "Aisha Khan", "phone": "07123456789",
//                 "lessonIds": ["<id>", "<id>"], "space": 3 }
app.post('/orders', async (req, res) => {
  const { name, phone, lessonIds, space } = req.body;
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const trimmedPhone = typeof phone === 'string' ? phone.trim() : '';
  const hasValidSpace = typeof space === 'number' && Number.isFinite(space) && space > 0;

  // Basic server-side check (the front-end also validates, but never trust only the front-end)
  if (!trimmedName || !trimmedPhone || !Array.isArray(lessonIds) || lessonIds.length === 0 || !hasValidSpace) {
    return res.status(400).json({ error: 'name, phone, lessonIds and space are required' });
  }

  try {
    const result = await orderCollection.insertOne({
      name: trimmedName,
      phone: trimmedPhone,
      lessonIds,
      space
    });
    res.status(201).json({ message: 'Order saved', orderId: result.insertedId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save order' });
  }
});

// PUT /lessons/:id -> updates ANY attributes of one lesson
// Body example: { "space": 2 }  (sets space to exactly 2, not just +1 / -1)
app.put('/lessons/:id', async (req, res) => {
  const id = req.params.id;

  if (!ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid lesson id' });
  }

  // Never allow the _id itself to be changed
  const changes = { ...req.body };
  delete changes._id;

  if (Object.keys(changes).length === 0) {
    return res.status(400).json({ error: 'Send at least one field to update' });
  }

  try {
    // $set only changes the fields we send and leaves the rest alone
    const result = await lessonCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: changes }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Lesson not found' });
    }
    res.json({ message: 'Lesson updated' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not update lesson' });
  }
});

// ---------- Start the server (only after the database is connected) ----------
connectToDatabase()
  .then(() => {
    app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
  })
  .catch(err => {
    console.error('Could not connect to MongoDB:', err);
  });