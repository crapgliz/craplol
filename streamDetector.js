/**
 * Stream Detector Module
 * 
 * Uses Playwright to navigate to a page and detect HLS (.m3u8) streams
 * by monitoring network traffic. Optimized for fast response times.
 */

const { chromium } = require('playwright');

// Timeout for stream detection (10 seconds max)
const DETECTION_TIMEOUT = 10000;

/**
 * Detects HLS (.m3u8) streams from a given URL
 * Monitors network traffic for up to 10 seconds to find streams
 * 
 * @param {string} url - The URL to navigate to
 * @returns {Promise<Object>} Result object with found flag and streams array
 */
async function detectStreams(url) {
  let browser = null;
  let context = null;
  let page = null;

  // Array to store detected streams
  const detectedStreams = [];
  
  // Set to track unique stream URLs (avoid duplicates)
  const seenUrls = new Set();

  // Promise resolvers for immediate return when stream is found
  let streamFoundResolver = null;
  let timeoutResolver = null;
  const streamFoundPromise = new Promise((resolve) => {
    streamFoundResolver = resolve;
  });
  const timeoutPromise = new Promise((resolve) => {
    timeoutResolver = resolve;
  });

  // Set up timeout to resolve after 10 seconds max
  const timeoutId = setTimeout(() => {
    timeoutResolver('timeout');
  }, DETECTION_TIMEOUT);

  try {
    // Launch Chromium browser with realistic settings
    browser = await chromium.launch({
      headless: true, // Run in headless mode
    });

    // Create a new browser context with realistic user agent
    context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    });

    // Create a new page
    page = await context.newPage();

    // Block images, fonts, and stylesheets to speed up loading
    // But allow everything else including scripts and XHR/fetch requests
    await page.route('**/*', (route) => {
      const resourceType = route.request().resourceType();
      // Block images, fonts, and stylesheets to speed up page load
      if (['image', 'font', 'stylesheet'].includes(resourceType)) {
        route.abort();
      } else {
        route.continue();
      }
    });

    /**
     * Helper function to process a detected .m3u8 stream
     * Resolves immediately when first stream is found
     */
    const processStream = (streamUrl, headers) => {
      // Only process if we haven't seen this URL before
      if (!seenUrls.has(streamUrl)) {
        seenUrls.add(streamUrl);
        
        detectedStreams.push({
          url: streamUrl,
          headers: {
            'referer': headers['referer'] || url,
            'origin': headers['origin'] || new URL(url).origin,
            'user-agent': headers['user-agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          }
        });

        // If this is the first stream found, resolve immediately for fast return
        if (detectedStreams.length === 1 && streamFoundResolver) {
          streamFoundResolver('stream_found');
        }
      }
    };

    // Set up network request listener BEFORE navigation
    // This ensures we catch all network traffic from the start
    page.on('request', (request) => {
      const requestUrl = request.url();
      
      // Check if the request URL contains .m3u8
      if (requestUrl.includes('.m3u8')) {
        const headers = request.headers();
        processStream(requestUrl, headers);
      }
    });

    // Set up network response listener - check both URL and response body
    page.on('response', async (response) => {
      const responseUrl = response.url();
      
      // Check if the response URL contains .m3u8
      if (responseUrl.includes('.m3u8')) {
        try {
          // Get request object from response to extract headers
          const request = response.request();
          const headers = request.headers();
          processStream(responseUrl, headers);
        } catch (err) {
          // Ignore errors processing response
        }
      }

      // Also check response body for embedded m3u8 URLs (common in JSON responses)
      try {
        const contentType = response.headers()['content-type'] || '';
        if (contentType.includes('application/json') || contentType.includes('text/')) {
          const responseBody = await response.text().catch(() => '');
          // Look for m3u8 URLs in the response body
          const m3u8Matches = responseBody.match(/https?:\/\/[^\s"']+\.m3u8[^\s"']*/gi);
          if (m3u8Matches) {
            const request = response.request();
            const headers = request.headers();
            m3u8Matches.forEach(match => {
              const cleanUrl = match.trim();
              if (!seenUrls.has(cleanUrl)) {
                processStream(cleanUrl, headers);
              }
            });
          }
        }
      } catch (err) {
        // Ignore errors reading response body
      }
    });

    // Navigate to the target URL
    // Use 'load' to wait for page load including scripts, but don't wait for networkidle
    // This gives JavaScript time to execute and make requests
    const navigationPromise = page.goto(url, {
      waitUntil: 'load',
      timeout: DETECTION_TIMEOUT
    }).catch(() => {
      // Navigation timeout/error is okay - continue monitoring network traffic
    });

    // Race between: stream found (immediate return), timeout (10 sec max), or navigation completion
    await Promise.race([
      navigationPromise,
      streamFoundPromise, // Resolves immediately when first stream is detected
      timeoutPromise      // Resolves after 10 seconds if no stream found
    ]);

    // Clear the timeout since we've resolved
    clearTimeout(timeoutId);

    // Clean up browser resources
    if (page) {
      await page.close().catch(err => console.error('Error closing page:', err));
    }
    if (context) {
      await context.close().catch(err => console.error('Error closing context:', err));
    }
    if (browser) {
      await browser.close().catch(err => console.error('Error closing browser:', err));
    }

    // Return the result (API response format unchanged)
    if (detectedStreams.length > 0) {
      return {
        found: true,
        streams: detectedStreams,
        detectedAt: new Date().toISOString()
      };
    } else {
      return {
        found: false,
        streams: [],
        message: 'No HLS streams detected within the timeout period',
        detectedAt: new Date().toISOString()
      };
    }

  } catch (error) {
    // Clear timeout on error
    clearTimeout(timeoutId);

    // Ensure cleanup even if there's an error
    try {
      if (page) await page.close();
      if (context) await context.close();
      if (browser) await browser.close();
    } catch (cleanupError) {
      console.error('Error during cleanup:', cleanupError);
    }

    // Re-throw the error with context
    throw new Error(`Stream detection failed: ${error.message}`);
  }
}

module.exports = {
  detectStreams
};
