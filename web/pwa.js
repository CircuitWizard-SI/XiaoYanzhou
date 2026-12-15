/* Runs only on the web; bundled Android files never depend on a web cache. */
if (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', {scope:'./',updateViaCache:'none'}).catch(error => {
      console.warn('站点暂不允许预缓存；在线阅读仍可用。',error);
    });
  }
}

