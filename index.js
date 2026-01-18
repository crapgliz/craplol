/**
 * HLS Stream Detector Service
 * 
 * Express API server that detects HLS (.m3u8) streams from 111movies.com
 * by monitoring network traffic with Playwright.
 */

const express = require('express');
const { detectStreams } = require('./streamDetector');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse JSON request bodies
app.use(express.json());

// Simple in-memory cache to avoid redundant requests
// Key: url, Value: { result, timestamp }
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

/**
 * Main endpoint to detect HLS streams
 * 
 * Request body:
 * {
 *   "type": "movie" | "tv",
 *   "tmdb_id": "12345",
 *   "season": 1,        // optional, required for TV
 *   "episode": 1        // optional, required for TV
 * }
 */
app.post('/detect', async (req, res) => {
  try {
    const { type, tmdb_id, season, episode } = req.body;

    // Validate required parameters
    if (!type || !tmdb_id) {
      return res.status(400).json({
        found: false,
        error: 'Missing required parameters: type and tmdb_id are required'
      });
    }

    if (type !== 'movie' && type !== 'tv') {
      return res.status(400).json({
        found: false,
        error: 'Invalid type. Must be "movie" or "tv"'
      });
    }

    // Validate TV show parameters
    if (type === 'tv') {
      if (season === undefined || episode === undefined) {
        return res.status(400).json({
          found: false,
          error: 'Missing required parameters: season and episode are required for TV shows'
        });
      }
    }

    // Construct the target URL
    let targetUrl;
    if (type === 'movie') {
      targetUrl = `https://111movies.com/movie/${tmdb_id}`;
    } else {
      targetUrl = `https://111movies.com/tv/${tmdb_id}/season/${season}/episode/${episode}`;
    }

    // Check cache first
    const cached = cache.get(targetUrl);
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
      return res.json(cached.result);
    }

    // Detect streams using Playwright
    const result = await detectStreams(targetUrl);

    // Cache the result
    cache.set(targetUrl, {
      result,
      timestamp: Date.now()
    });

    // Return the result
    res.json(result);

  } catch (error) {
    console.error('Error in /detect endpoint:', error);
    res.status(500).json({
      found: false,
      error: error.message || 'Internal server error'
    });
  }
});

/**
 * Clear the cache endpoint (for testing/debugging)
 */
app.post('/cache/clear', (req, res) => {
  cache.clear();
  res.json({ message: 'Cache cleared', clearedAt: new Date().toISOString() });
});

/**
 * Get cache stats endpoint
 */
app.get('/cache/stats', (req, res) => {
  res.json({
    size: cache.size,
    entries: Array.from(cache.keys())
  });
});

/**
 * GET endpoint for movie streams
 * Usage: GET /movie/:tmdb_id
 */
app.get('/movie/:tmdb_id', async (req, res) => {
  try {
    const { tmdb_id } = req.params;
    const targetUrl = `https://111movies.com/movie/${tmdb_id}`;

    // Check cache first
    const cached = cache.get(targetUrl);
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
      return res.json(cached.result);
    }

    // Detect streams using Playwright
    const result = await detectStreams(targetUrl);

    // Cache the result
    cache.set(targetUrl, {
      result,
      timestamp: Date.now()
    });

    res.json(result);
  } catch (error) {
    console.error('Error in /movie endpoint:', error);
    res.status(500).json({
      found: false,
      error: error.message || 'Internal server error'
    });
  }
});

/**
 * GET endpoint for TV show episode streams
 * Usage: GET /tv/:tmdb_id/:season/:episode
 */
app.get('/tv/:tmdb_id/:season/:episode', async (req, res) => {
  try {
    const { tmdb_id, season, episode } = req.params;
    const targetUrl = `https://111movies.com/tv/${tmdb_id}/season/${season}/episode/${episode}`;

    // Check cache first
    const cached = cache.get(targetUrl);
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
      return res.json(cached.result);
    }

    // Detect streams using Playwright
    const result = await detectStreams(targetUrl);

    // Cache the result
    cache.set(targetUrl, {
      result,
      timestamp: Date.now()
    });

    res.json(result);
  } catch (error) {
    console.error('Error in /tv endpoint:', error);
    res.status(500).json({
      found: false,
      error: error.message || 'Internal server error'
    });
  }
});

// Start the server
app.listen(PORT, () => {
  console.log(`HLS Stream Detector service running on http://localhost:${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Detect endpoint: POST http://localhost:${PORT}/detect`);
});
