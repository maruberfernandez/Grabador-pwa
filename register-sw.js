// Simple service worker registration (no advanced caching)
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(()=>{/* ignore */});
}
