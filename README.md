# HLS Stream Detector Service

A clean, Node.js service that loads video pages and detects openly accessible HLS (.m3u8) streams by monitoring network traffic with Playwright.

## Features

- Detects HLS streams by monitoring network requests/responses
- Supports both movies and TV shows from 111movies.com
- Returns stream URLs with necessary headers (referer, origin, user-agent)
- In-memory caching to avoid redundant requests
- Clean, readable, well-commented code
- No obfuscated logic or shady dependencies

## Prerequisites

- Node.js LTS (v18 or higher)
- npm or yarn

## Installation

1. Clone or download this repository

2. Install dependencies:
```bash
npm install
```

3. Install Playwright browsers (if not already installed):
```bash
npx playwright install chromium
```

## Usage

### Start the Service

```bash
npm start
```

For development with auto-restart:
```bash
npm run dev
```

The service will start on `http://localhost:3000` by default.

### API Endpoints

#### Detect Streams

**POST** `/detect`

Detects HLS streams from a given movie or TV show.

**Request Body:**
```json
{
  "type": "movie",
  "tmdb_id": "12345"
}
```

For TV shows:
```json
{
  "type": "tv",
  "tmdb_id": "12345",
  "season": 1,
  "episode": 1
}
```

**Response (Success):**
```json
{
  "found": true,
  "streams": [
    {
      "url": "https://example.com/stream.m3u8",
      "headers": {
        "referer": "https://111movies.com/movie/12345",
        "origin": "https://111movies.com",
        "user-agent": "Mozilla/5.0..."
      }
    }
  ],
  "detectedAt": "2024-01-01T12:00:00.000Z"
}
```

**Response (No Streams Found):**
```json
{
  "found": false,
  "streams": [],
  "message": "No HLS streams detected within the timeout period",
  "detectedAt": "2024-01-01T12:00:00.000Z"
}
```

**Response (Error):**
```json
{
  "found": false,
  "error": "Error message here"
}
```

#### Health Check

**GET** `/health`

Returns service status.

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T12:00:00.000Z"
}
```

#### Cache Management

**POST** `/cache/clear`

Clears the in-memory cache.

**GET** `/cache/stats`

Returns cache statistics.

### Example Requests

Using `curl`:

```bash
# Detect streams for a movie
curl -X POST http://localhost:3000/detect \
  -H "Content-Type: application/json" \
  -d '{"type":"movie","tmdb_id":"550"}'

# Detect streams for a TV show episode
curl -X POST http://localhost:3000/detect \
  -H "Content-Type: application/json" \
  -d '{"type":"tv","tmdb_id":"1396","season":1,"episode":1}'
```

Using JavaScript (fetch):

```javascript
const response = await fetch('http://localhost:3000/detect', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    type: 'movie',
    tmdb_id: '550'
  })
});

const result = await response.json();
console.log(result);
```

## Project Structure

```
.
├── src/
│   ├── index.js          # Express server and API endpoints
│   └── streamDetector.js # Playwright-based stream detection logic
├── package.json          # Dependencies and scripts
├── README.md             # This file
└── .gitignore           # Git ignore rules
```

## How It Works

1. **Request Reception**: The Express server receives a POST request with type and tmdb_id (and season/episode for TV shows)

2. **URL Construction**: Builds the target URL based on the type:
   - Movies: `https://111movies.com/movie/{tmdb_id}`
   - TV Shows: `https://111movies.com/tv/{tmdb_id}/season/{season}/episode/{episode}`

3. **Cache Check**: Checks in-memory cache to avoid redundant requests (5-minute TTL)

4. **Playwright Navigation**: 
   - Launches Chromium with realistic user agent
   - Sets up network listeners for requests and responses
   - Navigates to the target URL

5. **Stream Detection**: 
   - Monitors all network traffic for URLs containing `.m3u8`
   - Captures stream URLs and necessary headers (referer, origin, user-agent)
   - Waits up to 10 seconds for streams to appear

6. **Response**: Returns JSON with found streams or a "not found" message

## Configuration

- **Port**: Set `PORT` environment variable to change the server port (default: 3000)
- **Detection Timeout**: Modify `DETECTION_TIMEOUT` in `src/streamDetector.js` (default: 10 seconds)
- **Cache TTL**: Modify `CACHE_TTL` in `src/index.js` (default: 5 minutes)

## Error Handling

The service includes comprehensive error handling:
- Input validation for required parameters
- Try-catch blocks around all async operations
- Graceful cleanup of browser resources
- Clear error messages in responses

## Notes

- The service runs Playwright in headless mode
- Stream detection waits up to 10 seconds after page load for streams to appear
- Results are cached in memory for 5 minutes to improve performance
- No database is used - all caching is in-memory only
- All code is clean, readable, and well-commented for easy auditing

## License

ISC
